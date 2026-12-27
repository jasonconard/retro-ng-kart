"""
Le petit train de minerai de la Vallée des forges (src/app/engine/hub/forges/train.ts) : sa
boucle, la hauteur de ses rails, où elle devient viaduc, les piles qui la portent. Lancé par
forge_city.py, qui écarte les décors ; le sol de l'île, lui, ne bouge pas.
"""

import math
import os

import numpy as np
from scipy import ndimage

import forge_streets as city

DATA = os.path.join(os.path.dirname(__file__), "..", "..", "src", "app", "engine",
                    "hub", "forges", "train.data.ts")
#: La boucle, dans le sens de la marche, depuis la gare (x, y)
LINE = [(25250, 7650), (25150, 7650), (25050, 7650), (24960, 7638), (24870, 7598),
        (24812, 7520), (24800, 7420), (24818, 7320), (24868, 7230), (24930, 7145),
        (24978, 7050), (25040, 6972), (25120, 6928), (25195, 6926), (25258, 6962),
        (25282, 7030), (25262, 7100), (25210, 7170), (25172, 7240), (25166, 7330),
        (25196, 7415), (25272, 7466), (25348, 7510), (25390, 7580), (25346, 7644)]
#: Le pas des points (px), la moitié de la voie
STEP, HALF = 8, 12
#: Les rails sur le viaduc (hauteur), d'où à où (la part des points de LINE)
HIGH = 87.0
VIADUCT = (9, 16)
#: La plus forte pente
SLOPE = .1
#: Au-dessus de ça, la voie est un pont : on roule dessus, des piles la portent
RAISED = 1.6
#: L'écart des piles ; aucune dans la lave ni sur le chemin des passages
PIER = 44
#: Les machines et la gare (train-layout.ts, machines.ts) : x, y, le rayon dégagé
SITES = {"hammer": (25425, 7470, 46), "wheel": (25006, 7136, 56), "crane": (25325, 7030, 34),
         "mould": (25366, 6994, 20), "station": (25150, 7600, 105)}


def loop():
    """Un point tous les STEP px, la part de LINE de chacun"""
    p = np.array(LINE, float)
    n = len(p)
    out, share = [], []
    for k in range(n):
        a, b, c, d = (p[(k + i) % n] for i in (-1, 0, 1, 2))
        t = np.arange(40)[:, None] / 40
        out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 +
                         (3 * b - a - 3 * c + d) * t ** 3))
        share.append(k + t[:, 0])
    xy, share = np.vstack(out), np.concatenate(share)
    # (adouci : les virages d'un train)
    for n in (0, 1):
        xy[:, n] = ndimage.gaussian_filter1d(xy[:, n], 22, mode="wrap")
    ring = np.vstack([xy, xy[:1]])
    along = np.concatenate([[0], np.hypot(*np.diff(ring, axis=0).T).cumsum()])
    count = int(round(along[-1] / STEP))
    at = np.arange(count) * along[-1] / count
    return (np.column_stack([np.interp(at, along, ring[:, n]) for n in (0, 1)]),
            np.interp(at, along, np.append(share, len(LINE))), along[-1] / count)


def profile(xy, share, step, height):
    """La hauteur des rails : au ras du sol, en pente douce jusqu'au viaduc"""
    ahead = np.roll(xy, -1, 0) - np.roll(xy, 1, 0)
    way = ahead / np.hypot(*ahead.T)[:, None]
    side = np.column_stack([-way[:, 1], way[:, 0]])
    ground = np.array([max(height(*(p + s * o)) for o in (-HALF, -6, 0, 6, HALF))
                       for p, s in zip(xy, side)])
    base = np.array([height(*p) for p in xy])
    z = ndimage.maximum_filter1d(ground, 3, mode="wrap") + 1.1
    z = np.where((share > VIADUCT[0]) & (share < VIADUCT[1]), np.maximum(z, HIGH), z)
    # (les pentes : la plus petite courbe au-dessus de tout, jamais plus raide)
    for _ in range(3):
        for k in range(1, 60):
            z = np.maximum(z, np.maximum(np.roll(z, k), np.roll(z, -k)) - k * step * SLOPE)
    soft = ndimage.gaussian_filter1d(z, 3, mode="wrap")
    return np.maximum(soft, ground + 1), base


def near(x, y, more=0.0):
    """Un décor gêne-t-il la voie, la gare ou une machine ?"""
    xy, _, _ = loop()
    return np.hypot(xy[:, 0] - x, xy[:, 1] - y).min() < 24 + more or any(
        math.hypot(x - a, y - b) < r for a, b, r in SITES.values())


def survey(height, cold):
    """`cold(x, y)` : la distance à la lave"""
    xy, share, step = loop()
    z, base = profile(xy, share, step, height)
    raised = z - base > RAISED
    piers, last = [], -99
    for k, (x, y) in enumerate(xy):
        if z[k] - base[k] < 5 or (k - last) * step < PIER:
            continue
        clear = min(math.hypot(x - a, y - b) for a, b in city.KEEP)
        if cold(x, y) > 8 and clear > 22:
            piers.append(k)
            last = k
    return xy, z, base, raised, piers, step


def write_data(found, height, path=DATA):
    xy, z, base, raised, piers, step = found
    rows = ["/* eslint-disable */",
            "// Écrit par tools/hub/forge_city.py (la voie : tools/hub/forge_train.py)",
            "/** L'écart de deux points de la voie (px) */",
            "export const RAIL_STEP = %.4f;" % step,
            "/** La boucle, dans le sens de la marche : x, y, le dessus des rails, le sol */",
            "export const RAILS: readonly (readonly [x: number, y: number, z: number, ground: number])[] = ["]
    rows += ["  [%.1f, %.1f, %.2f, %.1f]," % (*p, h, g) for p, h, g in zip(xy, z, base)]
    rows += ["];", "/** Les points où une pile porte le viaduc */",
             "export const PIERS: readonly number[] = %s;" % piers,
             "/** Les machines et la gare : x, y, leur sol */", "export const SITES = {"]
    # (la roue à godets trempe dans la lave : son sol est celui de la berge)
    rows += ["  %s: [%d, %d, %.1f]," % (
        name, x, y, height(x + 20, y + 23) if name == "wheel" else height(x, y))
             for name, (x, y, _) in SITES.items()]
    rows += ["} as const;", ""]
    open(path, "w").write("\n".join(rows))
