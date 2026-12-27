"""
Le contrôle des trottoirs en relief de l'île exportée (streets.json,
city_sidewalks.py), lu par check_island.py : leur hauteur (1 à 2 px, une marche que le
kart monte), aucun en travers d'une route ni de la ligne d'une course, aucun dans
l'eau, aucun mobilier à cheval sur une bordure (posé à la hauteur de son pied :
Island.heightAt), les bateaux et les lignes à leur place.

    python tools/hub/check_sidewalks.py [src/assets/hub/island1]
"""

import json
import os
import sys

import numpy as np

import street_kit as kit
from city_sidewalks import FURNITURE, raster

#: px : le trottoir au-dessus de la chaussée ; la grille du contrôle
HEIGHT = (1.0, 2.0)
STEP = 2.0
#: px : une route, une course, libre de trottoir de part et d'autre de son axe (sa
#: demi-largeur moins ce jeu)
ROAD_SLACK = 5.0
#: px : de part et d'autre de la ligne d'une course
RACE_HALF = 12.0
#: px : le mobilier (FURNITURE), au moins si loin d'une bordure
EDGE = 1.0


def check(base, load):
    """(le rapport, les problèmes) ; `load` : check_island.load"""
    path = os.path.join(base, "streets.json")
    if not os.path.exists(path):
        return {}, ["streets.json missing (city_sidewalks.py)"]
    data = json.load(open(path))
    info, heights, attrs, _, props = load(base)
    cell = info["cell"]
    streets = kit.Streets(data)
    problems = []
    if not HEIGHT[0] <= data["height"] <= HEIGHT[1] or data["low"] >= data["height"]:
        problems.append("sidewalks %.1f px high" % data["height"])
    x0, y0 = streets.lo.min(0) - 32
    x1, y1 = streets.hi.max(0) + 32
    nx, ny = int((x1 - x0) / STEP) + 1, int((y1 - y0) / STEP) + 1
    solid = raster([rings for _, _, rings in streets.blocks], x0, y0, STEP, nx, ny)

    def on(x, y):
        i = np.round((np.asarray(x) - x0) / STEP).astype(int)
        j = np.round((np.asarray(y) - y0) / STEP).astype(int)
        ok = (i >= 0) & (j >= 0) & (i < nx) & (j < ny)
        out = np.zeros(i.shape, bool)
        out[ok] = solid[j[ok], i[ok]]
        return out

    def across(pts, half):
        """Les points d'une ligne (px) dont la largeur touche un trottoir"""
        p = np.asarray(pts, float)[:, :2]
        d = np.diff(p, axis=0)
        n = np.maximum(1, (np.hypot(*d.T) / 8).astype(int))
        dense = np.vstack([p[k] + np.linspace(0, 1, n[k], endpoint=False)[:, None] * d[k]
                           for k in range(len(d))] + [p[-1:]])
        way = np.gradient(dense, axis=0)
        way /= np.maximum(np.hypot(*way.T), 1e-6)[:, None]
        hit = np.zeros(len(dense), bool)
        for s in np.linspace(-1, 1, 5) * max(0.0, half - ROAD_SLACK):
            hit |= on(dense[:, 0] - way[:, 1] * s, dense[:, 1] + way[:, 0] * s)
        return dense[hit]

    blocked = []
    for n, (pts, half) in enumerate(zip(info["roads"], info["roadHalves"])):
        found = across(pts, half)
        if len(found):
            blocked.append(("road %d" % n, *found[0].round()))
    races = json.load(open(os.path.join(base, "races.json")))
    for race in races["circuits"]:
        line = np.reshape(race["line"], (-1, 2))
        # (une piste en viaduc : la ville dessous garde ses trottoirs)
        if race.get("heights") and heights is not None:
            j, i = (np.round(line[:, c] / cell).astype(int) for c in (1, 0))
            low = np.asarray(race["heights"]) - heights[j, i] < 14
            cuts = np.nonzero(np.diff(low.astype(int)))[0] + 1
            parts = [p for p, k in zip(np.split(line, cuts), np.split(low, cuts))
                     if k[0] and len(p) > 1]
        else:
            parts = [line]
        found = [f for p in parts for f in across(p, RACE_HALF + ROAD_SLACK)]
        if len(found):
            blocked.append(("race %s" % race["id"], *found[0].round()))
    if blocked:
        problems.append("%d roads or races crossed by a sidewalk, first: %s" % (
            len(blocked), blocked[:4]))
    j, i = np.nonzero(solid)
    word = attrs[np.round((y0 + j * STEP) / cell).astype(int),
                 np.round((x0 + i * STEP) / cell).astype(int)]
    wet = int((((word & 0x10) > 0) & ((word & 0x40) == 0)).sum())
    if wet:
        problems.append("%d px² of sidewalk in the water" % (wet * STEP * STEP))
    kinds = {k for k, name in enumerate(info["propTypes"]) if name in FURNITURE}
    # (le bord d'un trottoir le plus proche de chaque pied ; à cheval : son ombre et
    # ses pieds l'un dessus, l'autre dessous)
    astride, count = [], 0
    for p in props:
        if p[0] in kinds and x0 < p[1] < x1 and y0 < p[2] < y1:
            count += 1
            if streets.edge(p[1], p[2]) < EDGE:
                astride.append((info["propTypes"][p[0]], int(p[1]), int(p[2])))
    if astride:
        problems.append("%d street furniture astride a kerb, first: %s" % (
            len(astride), astride[:6]))
    lost = [d[:2] for d in data["drops"]
            if streets.block_at(d[0] + d[2] * 7, d[1] + d[3] * 7) < 0]
    painted = [m[:2] for m in data["marks"] if on([m[0]], [m[1]])[0]]
    if lost or painted:
        problems.append("%d dropped kerbs off a sidewalk, %d lines on one, first: %s" % (
            len(lost), len(painted), (lost + painted)[:4]))
    report = {"sidewalks": "%d blocks, %.1f M px², %.1f px high, %d dropped kerbs, %d "
                           "lines, %d pieces of furniture" % (
                               len(data["blocks"]), solid.sum() * STEP ** 2 / 1e6,
                               data["height"], len(data["drops"]), len(data["marks"]),
                               count)}
    return report, problems


if __name__ == "__main__":
    from check_island import load as load_island
    root = sys.argv[1] if len(sys.argv) > 1 else os.path.join(
        os.path.dirname(os.path.abspath(__file__)), "..", "..", "src", "assets", "hub",
        "island1")
    found, wrong = check(root, load_island)
    for key, value in found.items():
        print("%s: %s" % (key, value))
    for problem in wrong:
        print("FAILED: " + problem)
    sys.exit(1 if wrong else 0)
