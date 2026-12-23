"""
Les pentes nues autour des sommets, habillées par petites touches : sur la roche et la
toundra, là où rien n'est posé, un groupe tous les SPACING px environ, choisi selon la
pente et l'altitude :

- un éboulis au pied d'une pente raide : galets et pierres en éventail vers le bas, les
  plus grosses au bout (elles roulent plus loin) ;
- un névé en altitude : une à trois langues de neige (la congère de frost_pass.py,
  `frostprop`) couchées en travers de la pente ;
- des herbes rases dans les creux et les replats : touffes serrées.

Rien sur l'eau, la lave, les ponts, les routes, les circuits, les parcours des défis,
près des lieux ni des autres objets. Ses propres nombres au hasard, tirés selon la position
(local_random.py) : rien d'autre ne bouge. island1_map.py l'appelle après les animaux.
"""

import math
import os
import re

import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

from local_random import local_rng, local_uniform

#: Les milieux habillés ; px entre deux groupes (à peu près), la part gardée
BIOMES = ("rock", "tundra")
SPACING = 215
KEEP = 0.9
#: Pente (px par px) d'un éboulis (au moins, au plus), des herbes (au plus) ; altitude
#: (px) d'un névé
SCREE_SLOPE = (0.2, 0.9)
GRASS_SLOPE = 0.3
SNOW_LEVEL = 240.0
#: px : au large des routes (leur milieu), des lieux, des objets posés
ROAD_CLEAR = 60
SITE_CLEAR = 170
PROP_CLEAR = 26
#: px : au large du parcours d'un défi (ses portes, 60 px de demi-largeur, le chemin de
#: l'une à l'autre) ; deux points de suite plus loin que ça : deux parcours
COURSE_CLEAR = 85
COURSE_STEP = 1000.0
COURSES = ("challenge-courses.data.ts", "challenge-overrides.data.ts",
           "theme-courses.data.ts")
#: Un éboulis : ses pierres, sa longueur (px), son demi-angle ; un névé : ses langues ;
#: les herbes : leurs touffes, leur rayon (px)
SCREE = (10, 18)
SCREE_LENGTH = 170.0
SCREE_SPREAD = 0.32
DRIFTS = (1, 4)
TUFTS = (8, 15)
TUFT_REACH = 62.0
#: La variante de la congère (hub-props.ts frostprop)
DRIFT = 1


def _slopes(h, cell):
    """La pente adoucie et sa direction vers le bas (par point de la grille)"""
    smooth = ndimage.gaussian_filter(h.astype(float), 2)
    gy, gx = np.gradient(smooth, cell)
    return np.hypot(gx, gy), -gx, -gy


def course_points():
    """Les parcours des défis (src/app/engine/hub/challenges/*.data.ts), un point tous
    les 30 px : les points lus dans l'ordre du fichier, reliés quand ils se suivent"""
    base = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "src",
                        "app", "engine", "hub", "challenges")
    num = r"(-?\d+(?:\.\d+)?)"
    pair = re.compile(r'(?:\[|"?x"?:\s*)%s,\s*(?:"?y"?:\s*)?%s' % (num, num))
    out = []
    for name in COURSES:
        with open(os.path.join(base, name), encoding="utf-8") as f:
            points = np.array(pair.findall(f.read()), float).reshape(-1, 2)
        for a, b in zip(points[:-1], points[1:]):
            far = np.hypot(*(b - a))
            n = int(far // 30) + 1 if far < COURSE_STEP else 1
            out.append(a + (b - a) * np.linspace(0, 1, n, endpoint=False)[:, None])
        out.append(points[-1:])
    return np.vstack(out)


def place(fin, names, props, prop_types, cell, sites, seed):
    """Les pièces à ajouter : [type, x, y, échelle, rotation(, variante)]"""
    H, W = fin["biome"].shape
    blocked = ndimage.binary_dilation(fin["water"] | fin["lava"] | fin["bridge"],
                                      iterations=2)
    blocked |= fin["road_dist"] * cell < ROAD_CLEAR
    blocked |= ndimage.binary_dilation(fin["circuit"], iterations=3)
    ground = np.isin(fin["biome"], [names.index(b) for b in BIOMES if b in names])
    ground &= ~blocked
    slope, down_x, down_y = _slopes(fin["h"], cell)
    tree = cKDTree(np.array([[p[1], p[2]] for p in props], float))
    spots = np.asarray([(s["x"], s["y"]) for s in sites], float).reshape(-1, 2)
    courses = cKDTree(course_points())
    kinds = {k: prop_types.index(k) for k in ("pebbles", "rock", "boulder", "grass",
                                              "frostprop")}
    out, counts = [], {"éboulis": 0, "névés": 0, "herbes": 0}

    def free(x, y):
        i, j = int(round(x / cell)), int(round(y / cell))
        return 0 <= i < W and 0 <= j < H and ground[j, i] and \
            tree.query((x, y))[0] > PROP_CLEAR and \
            courses.query((x, y))[0] > COURSE_CLEAR

    def put(kind, x, y, scale, rot, *hue):
        if free(x, y):
            out.append([kinds[kind], int(round(x)), int(round(y)), int(round(scale)),
                        int(round(rot)) % 360, *hue])
            return True
        return False

    cols, rows = int(W * cell / SPACING), int(H * cell / SPACING)
    gi, gj = np.meshgrid(np.arange(cols), np.arange(rows))
    u = local_uniform(seed, gi, gj, n=4)
    for j, i in np.argwhere(u[..., 0] < KEEP):
        x, y = (i + u[j, i, 1]) * SPACING, (j + u[j, i, 2]) * SPACING
        ci, cj = int(round(x / cell)), int(round(y / cell))
        if not (0 <= ci < W and 0 <= cj < H) or not ground[cj, ci]:
            continue
        if len(spots) and np.hypot(*(spots - (x, y)).T).min() < SITE_CLEAR:
            continue
        rng = local_rng(seed + 1, i, j)
        steep, high = slope[cj, ci], fin["h"][cj, ci]
        angle = math.atan2(down_y[cj, ci], down_x[cj, ci])
        pick = u[j, i, 3]
        if high > SNOW_LEVEL and pick < 0.4 and steep < 0.6:
            # (les langues en travers de la pente, l'une sous l'autre)
            laid = 0
            for k in range(rng.integers(*DRIFTS)):
                off = rng.uniform(-40, 40)
                dx = math.cos(angle) * k * 34 - math.sin(angle) * off
                dy = math.sin(angle) * k * 34 + math.cos(angle) * off
                laid += put("frostprop", x + dx, y + dy, rng.integers(110, 200),
                            -math.degrees(angle) + 90 + rng.uniform(-14, 14), DRIFT)
            counts["névés"] += laid > 0
        elif SCREE_SLOPE[0] < steep < SCREE_SLOPE[1] and pick < 0.8:
            laid = 0
            for _ in range(rng.integers(*SCREE)):
                t = rng.uniform(0, 1) ** 0.8
                a = angle + rng.normal(0, SCREE_SPREAD / 2)
                size = t * rng.uniform(0.5, 1.2)
                kind = "boulder" if size > 0.85 else "rock" if size > 0.4 else "pebbles"
                scale = {"boulder": rng.integers(35, 75), "rock": rng.integers(35, 80),
                         "pebbles": rng.integers(110, 200)}[kind]
                hue = (int(rng.choice((0, 2))),) if kind == "pebbles" else ()
                laid += put(kind, x + math.cos(a) * t * SCREE_LENGTH,
                            y + math.sin(a) * t * SCREE_LENGTH, scale,
                            rng.integers(0, 360), *hue)
            counts["éboulis"] += laid > 0
        elif steep < GRASS_SLOPE:
            laid = 0
            for _ in range(rng.integers(*TUFTS)):
                a, r = rng.uniform(0, 2 * math.pi), TUFT_REACH * math.sqrt(rng.uniform())
                laid += put("grass", x + math.cos(a) * r,
                            y + math.sin(a) * r * 0.7,
                            rng.integers(60, 105),
                            rng.integers(0, 360))
            counts["herbes"] += laid > 0
    print("pentes nues : %d pièces (%s)" % (len(out), ", ".join(
        "%s %d" % kv for kv in counts.items())))
    return out


def off_roads(props, stones, roads, halves):
    """`props` sans celles des pièces posées ici (`stones`) qu'un chemin ou une route
    tracés depuis touchent"""
    centres, reach = [], []
    for points, half in zip(roads, halves):
        p = np.asarray(points, float)[:, :2]
        for a, b in zip(p[:-1], p[1:]):
            n = max(1, int(np.hypot(*(b - a)) // 12))
            centres += [a + (b - a) * k / n for k in range(n + 1)]
            reach += [half] * (n + 1)
    tree, reach = cKDTree(np.array(centres)), np.array(reach)
    own = {tuple(s) for s in stones}

    def crossed(prop):
        near = tree.query_ball_point(prop[1:3], reach.max() + PROP_CLEAR)
        return any(np.hypot(*(tree.data[k] - prop[1:3])) < reach[k] + PROP_CLEAR
                   for k in near)

    return [p for p in props if tuple(p) not in own or not crossed(p)]
