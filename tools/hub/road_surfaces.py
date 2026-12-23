"""
Le revêtement des routes de l'île selon le milieu qu'elles traversent (island.json
`roadSurfaces`), et leur relief creusé dans la nature.

Le revêtement est un nombre le long de chaque route, lu entre deux repères :
  1    la terre : ornières, bande d'herbe (de sable, de neige) au milieu, bords
       irréguliers ; sa teinte suit le biome (chunks.ts EARTH) ;
  1.5  l'empierrée : des pierres prises dans la terre (la campagne) ;
  2    la pierre : les pavés d'un village ;
  3    l'asphalte : la bordure, les lignes de rive, l'axe en tirets (street_kit.py).
Entre deux, le passage est progressif (les pierres se font rares, l'asphalte se perd en
gravier). `null` : une piste de course ou un tablier, dessinée comme avant.

- `build` : les repères [[px le long de la route, revêtement]...] de chaque route ;
- `carve` : le sol abaissé de DEPTH px sous les routes de terre, un léger bourrelet au
  bord : une cuvette large et douce, que le kart suit sans à-coup (il roule sur les
  mêmes facettes) ; rien près de l'eau, des ponts, des tunnels, des circuits, ni sous
  l'asphalte et la pierre.

Aucun tirage : tout vient du tracé, des biomes et des maisons.
"""

import math

import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

from house_paths import homes
from road_surface import frozen_points, ribbon_creases

EARTH, GRAVEL, STONE, ASPHALT = 1.0, 1.5, 2.0, 3.0
#: Au plus large (px), une route de l'île ; au-delà, une piste de course
ROAD_MAX = 26
#: px entre deux relevés le long d'une route
STEP = 24.0
#: px : l'asphalte autour de la ville, et autour des lieux urbains (x, y, rayon) : le
#: port, l'usine de robots, le champ de tir et la base de Mars, la station
CITY_REACH = 420.0
URBAN = [
    (2649, 9142, 900), (6760, 15710, 700), (5250, 16820, 700), (5900, 17330, 500),
    (2900, 22900, 900), (11016, 17980, 420), (4777, 10400, 700),
]
#: La campagne (l'empierrée) ; tout le reste est de la nature
COUNTRY = ("meadow", "gorge", "sandstone")
#: Un village : ces maisons au moins à moins de VILLAGE_REACH px de la route
VILLAGE_HOMES, VILLAGE_REACH = 4, 330.0
#: px : un changement plus court est effacé ; un passage s'étale sur
SHORT = 420.0
BLEND = 110.0
#: Le creux d'une route, d'un sentier (px) ; plein jusqu'à la demi-largeur moins INNER,
#: nul à la demi-largeur plus OUTER ; le bourrelet au-delà
DEPTH, TRAIL_DEPTH = 1.8, 1.1
INNER, OUTER = 4.0, 18.0
BANK, BANK_WIDTH = 0.7, 26.0
#: Les cases gardées autour de l'eau, des ponts, des tunnels, des circuits
CLEAR = 4
#: Un pli du ruban (degrés) que le creux ne doit pas faire (check_island.py ROAD_KINK)
KINK = 22.0


def _walk(road, step=STEP):
    pts = np.asarray(road, float)
    seg = np.hypot(*np.diff(pts, axis=0).T)
    s = np.concatenate([[0], np.cumsum(seg)])
    at = np.linspace(0, s[-1], max(2, int(round(s[-1] / step)) + 1))
    return at, np.interp(at, s, pts[:, 0]), np.interp(at, s, pts[:, 1])


def _clean(kind, step):
    """Les suites trop courtes prises par leur voisine la plus longue"""
    kind = kind.copy()
    while True:
        cuts = np.flatnonzero(np.diff(kind)) + 1
        starts = np.concatenate([[0], cuts])
        ends = np.concatenate([cuts, [len(kind)]])
        length = ends - starts
        if len(starts) < 2 or length.min() * step >= SHORT:
            return kind
        k = int(length.argmin())
        left = length[k - 1] if k else -1
        right = length[k + 1] if k + 1 < len(length) else -1
        kind[starts[k]:ends[k]] = kind[starts[k] - 1] if left >= right else kind[ends[k]]


def _marks(at, look):
    """Les repères : un par palier et par bout de passage"""
    out = [[0, round(float(look[0]), 2)]]
    for k in range(1, len(at) - 1):
        a, b, c = look[k - 1], look[k], look[k + 1]
        if abs((b - a) - (c - b)) > 0.02:
            out.append([int(round(at[k])), round(float(b), 2)])
    out.append([int(math.ceil(at[-1])), round(float(look[-1]), 2)])
    return out


def build(roads, halves, styles, biomes, names, cell, props, prop_types, own=None):
    """Les repères de chaque route. `own` : {indice: revêtement} des chemins qui ont
    déjà le leur (house_paths.py : "stone", "earth")"""
    doors = np.array([door for *_, door, _ in homes(props, prop_types)] or [(-1e6, -1e6)])
    tree = cKDTree(doors)
    city = biomes == names.index("city")
    # (la ville : sa distance, sur une grille grossière)
    far = ndimage.distance_transform_edt(~city) * cell
    country = np.isin(biomes, [names.index(n) for n in COUNTRY if n in names])
    own = own or {}
    out = []
    for k, (road, half, style) in enumerate(zip(roads, halves, styles)):
        if half > ROAD_MAX or len(road) < 2:
            out.append(None)
            continue
        at, x, y = _walk(road)
        step = at[1] - at[0] if len(at) > 1 else STEP
        if k in own:
            look = np.full(len(at), STONE if own[k] == "stone" else EARTH)
            out.append(_marks(at, look))
            continue
        j = np.clip(np.round(y / cell).astype(int), 0, biomes.shape[0] - 1)
        i = np.clip(np.round(x / cell).astype(int), 0, biomes.shape[1] - 1)
        kind = np.where(country[j, i], GRAVEL, EARTH)
        if style != "trail":
            near = np.array([len(v) for v in tree.query_ball_point(
                np.c_[x, y], VILLAGE_REACH)])
            kind = np.where(near >= VILLAGE_HOMES, STONE, kind)
            urban = far[j, i] < CITY_REACH
            for ux, uy, r in URBAN:
                urban |= np.hypot(x - ux, y - uy) < r
            kind = np.where(urban, ASPHALT, kind)
        else:
            kind = np.full(len(at), EARTH)
        kind = _clean(kind, step)
        # (un passage : une rampe d'un palier à l'autre)
        width = max(1, int(round(2 * BLEND / step)))
        look = ndimage.uniform_filter1d(kind, width, mode="nearest") if width > 1 else kind
        out.append(_marks(at, look))
    return out


def look_at(marks, at):
    """Le revêtement à ces distances (px) le long d'une route"""
    m = np.asarray(marks, float)
    return np.interp(at, m[:, 0], m[:, 1])


def flat_floors(props, prop_types, footprints, arenas, scale):
    """Les sols à garder : sous chaque grand bâtiment, dans chaque arène de boss"""
    out = [(a["x"], a["y"], a["radius"] + 40) for a in arenas]
    for p in props:
        size = footprints.get(prop_types[p[0]])
        if size:
            out.append((p[1], p[2], math.hypot(*size) * p[3] / 100 * scale + 8))
    return out


def lengths(roads, surfaces):
    """Les km de chaque revêtement (un texte)"""
    total = dict.fromkeys(("terre", "empierrée", "pavés", "asphalte"), 0.0)
    for road, marks in zip(roads, surfaces):
        if marks is None:
            continue
        at, _, _ = _walk(road)
        look = look_at(marks, at)
        for name, lo, hi in (("terre", 0, 1.25), ("empierrée", 1.25, 1.75),
                             ("pavés", 1.75, 2.5), ("asphalte", 2.5, 9)):
            total[name] += ((look >= lo) & (look < hi)).mean() * at[-1] / 3500
    return ", ".join("%s %.1f km" % kv for kv in total.items())


def earthy(look):
    """La part de terre (le creux) d'un revêtement : 1 la terre, 0 la pierre"""
    return np.clip((1.75 - np.asarray(look, float)) / 0.75, 0, 1)


def carve(hq, unit, attrs, circuit, roads, halves, styles, surfaces, cell,
          floors=()):
    """Le sol creusé sous les routes de terre (`floors` : [(x, y, rayon px)] des sols
    aplanis à garder, arènes et bâtiments) ; rend les hauteurs nouvelles et le plus
    grand creux (px)"""
    rows, cols = hq.shape
    best = np.full(hq.shape, np.inf)  # la distance au bord de la route la plus proche
    depth = np.zeros(hq.shape)
    paved = np.zeros(hq.shape, bool)
    for road, half, marks in zip(roads, halves, surfaces):
        if half < 11 or len(road) < 2:
            continue
        at, x, y = _walk(road, 8.0)
        deep = np.zeros(len(at)) if marks is None else \
            earthy(look_at(marks, at)) * (DEPTH if half > 20 else TRAIL_DEPTH)
        reach = half + OUTER + BANK_WIDTH
        for a in range(0, len(at), 24):
            px, py, pd = x[a:a + 25], y[a:a + 25], deep[a:a + 25]
            i0, i1 = int((px.min() - reach) // cell), int((px.max() + reach) // cell) + 2
            j0, j1 = int((py.min() - reach) // cell), int((py.max() + reach) // cell) + 2
            i0, j0, i1, j1 = max(0, i0), max(0, j0), min(cols, i1), min(rows, j1)
            if i0 >= i1 or j0 >= j1:
                continue
            jj, ii = np.mgrid[j0:j1, i0:i1]
            d, n = cKDTree(np.c_[px, py]).query(
                np.c_[ii.ravel() * cell, jj.ravel() * cell])
            d, n = d.reshape(ii.shape) - half, n.reshape(ii.shape)
            sl = np.s_[j0:j1, i0:i1]
            near = d < best[sl]
            best[sl] = np.where(near, d, best[sl])
            depth[sl] = np.where(near, pd[n], depth[sl])
            if marks is None or not pd.any():
                paved[sl] |= d < cell
    # (la cuvette, puis le bourrelet)
    t = np.clip((best + INNER) / (INNER + OUTER), 0, 1)
    hollow = 1 - t * t * (3 - 2 * t)
    b = np.clip((best - OUTER * 0.4) / BANK_WIDTH, 0, 1)
    bank = BANK * np.sin(np.pi * b) ** 2
    near = np.isfinite(best)
    moved = np.where(near, (bank - hollow) * depth, 0)
    # (rien près de l'eau, des ponts, des tunnels, des circuits, des routes pavées ;
    # l'effet s'éteint en douceur)
    stop = frozen_points(attrs, cell) | circuit | paved
    for fx, fy, r in floors:
        i0, i1 = max(0, int((fx - r) // cell)), int((fx + r) // cell) + 2
        j0, j1 = max(0, int((fy - r) // cell)), int((fy + r) // cell) + 2
        jj, ii = np.mgrid[j0:min(rows, j1), i0:min(cols, i1)]
        stop[jj, ii] |= np.hypot(ii * cell - fx, jj * cell - fy) <= r
    away = ndimage.distance_transform_edt(~stop)
    moved *= np.clip((away - 1) / CLEAR, 0, 1)
    # (là où la cuvette plierait un ruban : retirée autour)
    old = [c > KINK for *_, c in ribbon_creases(hq * unit, cell, roads, halves, styles)]
    for _ in range(4):
        out = np.round((hq * unit + moved) / unit).astype(hq.dtype)
        bad = np.array([(px, py) for (x, y, c), was in zip(
            ribbon_creases(out * unit, cell, roads, halves, styles), old)
            for px, py in zip(x[(c > KINK) & ~was], y[(c > KINK) & ~was])])
        if not len(bad):
            break
        jj, ii = np.nonzero(moved)
        d, _ = cKDTree(bad).query(np.c_[ii * cell, jj * cell])
        moved[jj, ii] *= np.clip((d - 60) / 90, 0, 1)
    return out, float(-moved.min())
