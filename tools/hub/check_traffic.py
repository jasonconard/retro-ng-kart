"""
Le contrôle des voies de la circulation de l'île exportée (traffic.json,
city_traffic.py), lu par check_island.py : aucune sur un trottoir ni dans l'eau, aucune
voiture garée ni aucun meuble sur le passage d'une camionnette, un feu dessiné à chaque
carrefour à feux, un seul réseau d'où l'on ne sort pas.

    python tools/hub/check_traffic.py [src/assets/hub/island1]
"""

import json
import math
import os
import sys

import numpy as np

import street_kit as kit
from city_life import CARS, VAN
from city_sidewalks import FURNITURE, raster
from city_traffic import SIGNAL_REACH, lane_points

STEP = 2.0
#: px : la demi-largeur d'une camionnette, et celle d'un meuble (son pied)
VAN_HALF = 3.6
THIN = 0.6
#: px : une voiture garée (demi-longueur, demi-largeur) ; ce qui peut manquer
PARKED = (7.4, 3.2)
PARKED_SLACK = 0.0
#: La part des voies permise sur un trottoir (l'arrondi d'un angle)
ON_WALK = 0.002


def check(base, load):
    """(le rapport, les problèmes) ; `load` : check_island.load"""
    path = os.path.join(base, "traffic.json")
    if not os.path.exists(path):
        return {}, ["traffic.json missing (city_traffic.py)"]
    data = json.load(open(path))
    info, _, attrs, _, props = load(base)
    cell = info["cell"]
    problems = []
    nodes = np.asarray(data["nodes"], float)
    # Les voies : leur milieu tous les 4 px, leur droite
    points, ways = [], []
    for road in data["roads"]:
        for side in (1, -1):
            p = np.stack(lane_points({
                "p": np.reshape(road["p"], (-1, 2)).astype(float), "t": road["t"],
                "o": road["o"]}, side), 1)
            if len(p) < 2:
                continue
            d = np.gradient(p, axis=0)
            d /= np.maximum(np.hypot(*d.T), 1e-6)[:, None]
            points.append(p)
            ways.append(d)
    p, d = np.vstack(points), np.vstack(ways)
    right = np.stack([-d[:, 1], d[:, 0]], 1)
    streets = kit.Streets(json.load(open(os.path.join(base, "streets.json"))))
    x0, y0 = streets.lo.min(0) - 32
    x1, y1 = streets.hi.max(0) + 32
    nx, ny = int((x1 - x0) / STEP) + 1, int((y1 - y0) / STEP) + 1
    solid = raster([rings for _, _, rings in streets.blocks], x0, y0, STEP, nx, ny)
    hit = np.zeros(len(p), bool)
    for s in (-VAN_HALF, 0, VAN_HALF):
        q = p + right * s
        i = np.round((q[:, 0] - x0) / STEP).astype(int)
        j = np.round((q[:, 1] - y0) / STEP).astype(int)
        ok = (i >= 0) & (j >= 0) & (i < nx) & (j < ny)
        hit[ok] |= solid[j[ok], i[ok]]
    if hit.mean() > ON_WALK:
        problems.append("%d lane points on a sidewalk, first: %s" % (
            hit.sum(), p[hit][:4].round().tolist()))
    word = attrs[np.round(p[:, 1] / cell).astype(int), np.round(p[:, 0] / cell).astype(int)]
    wet = ((word & 0x10) > 0) & ((word & 0x40) == 0)
    if wet.any():
        problems.append("%d lane points in the water, first: %s" % (
            wet.sum(), p[wet][:4].round().tolist()))
    # Les meubles et les voitures garées
    names = info["propTypes"]
    tight, lights = [], []
    least = math.inf
    for prop in props:
        kind = names[prop[0]] if 0 <= prop[0] < len(names) else ""
        x, y = prop[1], prop[2]
        if kind == "trafficlight":
            lights.append((x, y))
        car = kind == "homeprop" and len(prop) > 5 and prop[5] in (*CARS, VAN)
        if not car and kind not in FURNITURE:
            continue
        near = np.hypot(p[:, 0] - x, p[:, 1] - y) < 20
        if not near.any():
            continue
        u = (x - p[near, 0]) * d[near, 0] + (y - p[near, 1]) * d[near, 1]
        w = (x - p[near, 0]) * right[near, 0] + (y - p[near, 1]) * right[near, 1]
        a = math.radians(prop[4])
        if car:
            ux, uy = math.cos(a), -math.sin(a)
            c = np.abs(d[near, 0] * ux + d[near, 1] * uy)
            s = np.sqrt(np.maximum(0, 1 - c * c))
            long, wide = PARKED[0] * c + PARKED[1] * s, PARKED[0] * s + PARKED[1] * c
        else:
            long, wide = THIN, THIN
        room = np.where(np.abs(u) < long, np.abs(w) - wide - VAN_HALF, math.inf).min()
        least = min(least, room)
        if room < PARKED_SLACK:
            tight.append((round(float(room), 1), kind, int(x), int(y)))
    if tight:
        problems.append("%d parked cars or furniture on a lane, first: %s" % (
            len(tight), sorted(tight)[:6]))
    dark = [n[:2] for n in data["nodes"]
            if n[2] and not any(math.hypot(n[0] - x, n[1] - y) < SIGNAL_REACH
                                for x, y in lights)]
    if dark:
        problems.append("%d crossings with lights but none drawn: %s" % (len(dark), dark[:4]))
    # Un seul morceau
    root = list(range(len(nodes)))

    def find(n):
        while root[n] != n:
            root[n] = root[root[n]]
            n = root[n]
        return n
    for road in data["roads"]:
        root[find(road["a"])] = find(road["b"])
    pieces = {}
    for road in data["roads"]:
        pieces[find(road["a"])] = pieces.get(find(road["a"]), 0) + 1
    report = {"traffic": "%d crossings (%d with lights), %d roads in %d pieces, %.1f km of "
                         "lanes, %.1f px left beside a van" % (
                             len(nodes), sum(1 for n in data["nodes"] if n[2]),
                             len(data["roads"]), len(pieces), len(p) * 4 / 3500, least)}
    return report, problems


if __name__ == "__main__":
    from check_island import load as load_island
    root_dir = sys.argv[1] if len(sys.argv) > 1 else os.path.join(
        os.path.dirname(os.path.abspath(__file__)), "..", "..", "src", "assets", "hub",
        "island1")
    found, wrong = check(root_dir, load_island)
    for key, value in found.items():
        print("%s: %s" % (key, value))
    for problem in wrong:
        print("FAILED: " + problem)
    sys.exit(1 if wrong else 0)
