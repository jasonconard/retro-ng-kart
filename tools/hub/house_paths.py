"""
Les chemins des maisons : chaque maison habitée hors de la ville (HOMES) a le sien, de
sa porte à la rue du village, au sentier d'un voisin ou à la route.

Un réseau, pas un trait par maison :
- d'abord les rues des lieux qui en ont une (STREETS : les deux rues rondes du village,
  devant les portes de ses deux rangs de maisons) ;
- puis les maisons une à une, la plus proche du réseau d'abord : le plus court chemin
  (Dijkstra sur une grille de GRID px) de sa porte au réseau déjà là. Les suivantes
  rejoignent donc les chemins des premières, comme des pas les auraient tracés ;
- la largeur vient du passage : un sentier de pas (FOOT_HALF) pour une ou deux portes,
  une ruelle (LANE_HALF) à partir de LANE_DOORS, une piste (TRACK_HALF) pour rejoindre un
  hameau à l'écart (les pêcheurs, les chalets, les phares).

Le chemin contourne les bâtiments, les jardins, les cultures, l'eau, les circuits ; une
clôture ou une haie se traverse à un prix (FENCE_COST) : ses sections sur le chemin sont
ôtées, c'est le portail. Les plantes et les petites choses du chemin sont ôtées. Le sol
est à peine lissé dessous (EASE_MAX px).

En dernier dans l'export (island1_map.py), rien d'autre ne bouge ; aucun tirage à la
suite : les détours viennent d'un bruit par position (local_random.py). Les chemins sont
des routes de plus (style "trail"), leur revêtement est dans `roadSurfaces`
(road_surfaces.py). `check` (check_island.py) : aucune maison habitée sans chemin.
"""

import math

import numpy as np
from scipy import ndimage
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra

import world_scale
from local_random import local_uniform
from road_surface import even_roads
from trails import OBSTACLES, OBSTACLE_DEFAULT, SOFT

PROP_SCALE = 1.5
A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 16, 32, 64, 128

#: Les maisons habitées : leur porte dans le modèle (x, y ; la façade est +y), par
#: variante s'il en faut (hub-props.ts) ; `out` : où le chemin commence si ce n'est
#: pas droit devant la façade (le moulin à eau a sa porte sur le côté)
HOMES = {
    "house": (0, 12), "house2": (0, 12), "cottage": (1, 10), "barn": (0, 13),
    "chalet": (5, 9), "fishhut": (0, 9.5), "lighthouse": (0, 9), "hut": (0, 13),
    "caravanserai": (0, 30), "tent": (0, 8),
    "watermill": (-12, 2),
    "gorgehouse": {1: (-2, 5.5), 2: (1.6, 5)},
    "vikingvillage": {1: (0, 18.7), 2: (0, 29.7)},
}
#: La façade de la porte dans le modèle, si ce n'est pas +y
DOOR_SIDE = {"watermill": (-1, 0)}
#: Les maisons laissées sans chemin, justifiées (check) : [(x, y, rayon px, pourquoi)]
EXCEPTIONS = [
    (26618, 5210, 150, "les cabanes de pêche de la Côte noire, sur le sable au bord du sentier"),
    (20560, 10630, 110, "les tentes des archéologues d'Ixcalune, sur l'herbe de leur camp"),
    (24521, 8850, 320, "les huttes du circuit de la jungle, au bord de sa piste"),
    (16500, 6150, 900, "les chalets du circuit Frost Peak, au bord de sa piste"),
    (19050, 6500, 400, "le cottage dans l'arène de la Patinoire Glacier"),
    (18056, 17088, 40, "une tourelle de Gorge rouage perchée sur sa terrasse"),
    (18152, 17254, 40, "une tourelle de Gorge rouage perchée sur sa terrasse"),
    (8090, 18330, 40, "une cabane isolée du marais de Brumevase : on y vient en barque"),
    (7452, 18672, 40, "la cabane du cimetière des barques, sur la plage de Brumevase"),
    (9070, 18742, 40, "une cabane isolée du marais de Brumevase : on y vient en barque"),
    (8540, 19040, 40, "une cabane isolée de la côte de Brumevase : on y vient en barque"),
]

#: Les rues tracées d'abord : (centre x, y, rayon px, angle de départ, d'arrivée (degrés,
#: 0 à l'est, 90 au sud), demi-largeur)
STREETS = [
    (10895, 11469, 408, 4, 141, 11), (10895, 11469, 408, 226, 292, 11),
    (10895, 11469, 408, 312, 346, 11),
    (10895, 11469, 607, 4, 141, 9), (10895, 11469, 607, 243, 296, 9),
    (10895, 11469, 607, 312, 346, 9),
]
STREET_STEP = 10.0  # degrés entre deux points d'une rue ronde

GRID = 8  # px
#: px : demi-largeurs ; portes pour une ruelle ; au-delà de TRACK_FROM px : une piste
FOOT_HALF = 5
LANE_HALF = 9
TRACK_HALF = 11
LANE_DOORS = 3
TRACK_FROM = 420
#: Le prix d'un chemin par px : la pente, le dévers, un arbre, une culture ou une cour,
#: le bord de l'eau, le bruit ; une clôture à ouvrir (px)
GRADE_COST = 4.0
SIDE_COST = 6.0
SIDE_FREE = 0.15
TREE_COST = 1.5
FIELD_COST = 5.0
WET_COST = 2.0
#: ...au pied ou au bord d'une falaise (une pente de plus de CLIFF)
CLIFF = 0.42
FOOT_COST = 2.5
WANDER = 0.5
CIRCUIT_COST = 4.0
#: px : du bord d'une piste de course à un chemin
TRACK_CLEAR = 14
FENCE_COST = 26.0
MAX_GRADES = (0.45, 0.7, 1.1)
#: La pente qu'un chemin adouci peut prendre (ou celle qu'il avait)
SMOOTH_GRADE = 0.35
#: px : tout droit devant la porte ; autour d'un obstacle
DOOR_OUT = 12
MARGIN = 5
#: px : la fenêtre de recherche autour de la maison et du réseau
WINDOW_PAD = 520
REACH = 3600
#: ...élargie d'autant (px) quand rien de doux n'y mène au réseau (un plateau au-dessus)
WIDER = 3200
#: px : le sol lissé sous un chemin, au plus ; sa bande au-delà de la demi-largeur
EASE_MAX = 5.0
EASE_BAND = 20.0
#: ...sous une piste (elle descend une falaise en rampe)
TRACK_EASE_MAX = 40.0
TRACK_EASE_BAND = 56.0
#: px : une porte est servie à moins de ça du bord d'un chemin (check)
SERVED = 16
#: Les pièces couchées : (demi-longueur, demi-épaisseur) à l'échelle 100
RAILS = {"fence": (8, 1.2), "hedge": (8, 2.5), "parapet": (8, 2)}
RECTS = {"house": (15, 12), "house2": (15, 12), "cottage": (12, 10), "barn": (18, 13),
         "chalet": (11, 9), "fishhut": (10, 9), "caravanserai": (30, 30),
         "watermill": (14, 9), "stall": (8, 5), "well": (5, 5), "windmill": (9, 9)}
OPENABLE = ("fence", "hedge")
#: Rien à contourner (en l'air, au sol)
THIN = ("birds", "butterflies", "fish", "crabs", "waterfall", "foam", "pier", "lilypads",
        "mist", "plungefall", "gorgesteam", "bat", "eagle", "falcon", "dustdevil",
        "pigeon", "duck", "bridgedeck", "culvert")


def homes(props, prop_types):
    """Les maisons habitées : (indice du décor, type, variante, porte (x, y), sa
    direction (x, y)), à l'échelle dessinée"""
    out = []
    for n, p in enumerate(props):
        kind = prop_types[p[0]]
        door = HOMES.get(kind)
        hue = p[5] if len(p) > 5 else 0
        if isinstance(door, dict):
            door = door.get(hue)
        if door is None:
            continue
        k = PROP_SCALE * world_scale.scaled(kind, hue, p[3]) / 100
        r = math.radians(p[4])
        c, s = math.cos(r), math.sin(r)
        nx, ny = DOOR_SIDE.get(kind, (0, 1))
        out.append((n, kind, hue,
                    (p[1] + k * (door[0] * c - door[1] * s),
                     p[2] + k * (-door[0] * s - door[1] * c)),
                    (nx * c - ny * s, -nx * s - ny * c)))
    return out


def in_city(biomes, names, x, y, cell):
    return biomes[int(round(y / cell)), int(round(x / cell))] == names.index("city")


def excepted(x, y):
    return any(math.hypot(x - ex, y - ey) < r for ex, ey, r, _ in EXCEPTIONS)


def _segments(roads, halves, keep):
    out = []
    for k, (pts, half) in enumerate(zip(roads, halves)):
        if not keep(k) or len(pts) < 2:
            continue
        a = np.asarray(pts, float)
        out.append(np.hstack([a[:-1], a[1:], np.full((len(a) - 1, 1), float(half)),
                              np.full((len(a) - 1, 1), float(k))]))
    return np.vstack(out) if out else np.zeros((0, 6))


def _edge(segs, x, y):
    """La distance (px) de (x, y) au bord du chemin le plus proche (< 0 : dessus)"""
    ax, ay, bx, by, half, _ = segs.T
    dx, dy = bx - ax, by - ay
    t = np.clip(((x - ax) * dx + (y - ay) * dy) / np.maximum(dx * dx + dy * dy, 1e-9), 0, 1)
    return float((np.hypot(ax + dx * t - x, ay + dy * t - y) - half).min())


def _smooth_noise(x, y, period, seed):
    """Un bruit doux par position (0..1)"""
    gx, gy = x / period, y / period
    i, j = np.floor(gx).astype(np.int64), np.floor(gy).astype(np.int64)
    fx, fy = gx - i, gy - j
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)

    def at(di, dj):
        return local_uniform(seed, (j + dj).ravel(), (i + di).ravel(), n=1).reshape(x.shape)
    return (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + \
        (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy


class Field:
    """Une fenêtre de l'île en grille de GRID px : ce qui barre, ce qui coûte, le
    réseau déjà là"""

    def __init__(self, box, h, attrs, circuit, city, farm, props, prop_types, nearby,
                 cell, seed):
        x0, y0, x1, y1 = box
        self.x0, self.y0 = x0, y0
        self.cols = int((x1 - x0) // GRID) + 1
        self.rows = int((y1 - y0) // GRID) + 1
        self.X, self.Y = np.meshgrid(x0 + np.arange(self.cols) * GRID,
                                     y0 + np.arange(self.rows) * GRID)
        at = [np.clip(self.Y / cell, 0, h.shape[0] - 1.01),
              np.clip(self.X / cell, 0, h.shape[1] - 1.01)]
        self.h = ndimage.map_coordinates(h, at, order=1)
        nj, ni = np.round(at[0]).astype(int), np.round(at[1]).astype(int)
        flags = attrs[nj, ni]
        wet = (flags & (A_WATER | A_LAVA)) > 0
        # (la ville a ses rues : les chemins n'y entrent pas)
        self.hard = wet | ((flags & A_BRIDGE) > 0) | city[nj, ni]
        self.cost_zone = CIRCUIT_COST * circuit[nj, ni]
        self.bridge = (flags & A_BRIDGE) > 0
        self.town = city[nj, ni]
        self.cost = self.cost_zone.astype(float)
        near = ndimage.binary_dilation(wet, iterations=3) & ~wet
        self.cost += WET_COST * near
        if farm is not None:
            self.cost += FIELD_COST * farm[nj, ni]
        gy, gx = np.gradient(ndimage.gaussian_filter(self.h, 1.0), GRID)
        side = np.hypot(gx, gy)
        self.cost += SIDE_COST * np.maximum(side - SIDE_FREE, 0)
        # (jamais au ras d'une falaise : le chemin plierait dans son pied)
        self.cost += FOOT_COST * ndimage.binary_dilation(side > CLIFF, iterations=4)
        self.cost += WANDER * _smooth_noise(self.X, self.Y, 90.0, seed)
        self.fence = np.zeros(self.h.shape, bool)
        for n in nearby:
            self._prop(props[n], prop_types)
        self.goal = np.zeros(self.h.shape, bool)

    def _window(self, x, y, r):
        i0 = max(0, int((x - r - self.x0) // GRID))
        i1 = min(self.cols, int((x + r - self.x0) // GRID) + 2)
        j0 = max(0, int((y - r - self.y0) // GRID))
        j1 = min(self.rows, int((y + r - self.y0) // GRID) + 2)
        return slice(j0, max(j0, j1)), slice(i0, max(i0, i1))

    def _prop(self, p, prop_types):
        kind = prop_types[p[0]]
        if kind in THIN:
            return
        hue = p[5] if len(p) > 5 else 0
        k = PROP_SCALE * world_scale.scaled(kind, hue, p[3]) / 100
        x, y = p[1], p[2]
        if kind in SOFT or kind == "croprow":
            win = self._window(x, y, 10)
            near = np.hypot(self.X[win] - x, self.Y[win] - y) < 10
            if kind == "croprow":
                self.cost[win] += FIELD_COST * near
            elif SOFT[kind] > 0:
                self.cost[win] += TREE_COST * near
            return
        size = RAILS.get(kind) or RECTS.get(kind)
        if size:
            hx, hy = size[0] * k, size[1] * k
            grow = GRID * 0.55 if kind in RAILS else MARGIN
            r = math.radians(p[4])
            c, s = math.cos(r), math.sin(r)
            win = self._window(x, y, math.hypot(hx, hy) + grow)
            dx, dy = self.X[win] - x, self.Y[win] - y
            u, v = dx * c - dy * s, -dx * s - dy * c
            inside = (np.abs(u) <= hx + grow) & (np.abs(v) <= hy + grow)
            if kind in OPENABLE:
                self.fence[win] |= inside
            else:
                self.hard[win] |= inside
            return
        reach = OBSTACLES.get(kind, OBSTACLE_DEFAULT) * k + MARGIN
        if kind == "vikingvillage":
            reach = 9 * k + MARGIN  # (longue : ses côtés gênent, pas ses pignons)
        elif kind == "gorgehouse":
            reach = 7 * k + MARGIN
        elif kind == "bamboogrove":
            reach = 4 * k
        win = self._window(x, y, reach)
        self.hard[win] |= np.hypot(self.X[win] - x, self.Y[win] - y) <= reach

    def bar(self, segs):
        """Les pistes de course : jamais traversées"""
        for ax, ay, bx, by, half, _ in segs:
            win = self._window((ax + bx) / 2, (ay + by) / 2,
                               math.hypot(bx - ax, by - ay) / 2 + half + TRACK_CLEAR)
            dx, dy = bx - ax, by - ay
            t = np.clip(((self.X[win] - ax) * dx + (self.Y[win] - ay) * dy) /
                        max(dx * dx + dy * dy, 1e-9), 0, 1)
            self.hard[win] |= np.hypot(ax + dx * t - self.X[win],
                                       ay + dy * t - self.Y[win]) < half + TRACK_CLEAR

    def reach_goals(self, segs):
        """Les cases du réseau : celles sur l'axe d'un chemin ou d'une route"""
        for ax, ay, bx, by, half, _ in segs:
            n = max(2, int(math.hypot(bx - ax, by - ay) / (GRID / 2)) + 1)
            t = np.linspace(0, 1, n)
            i = np.round((ax + (bx - ax) * t - self.x0) / GRID).astype(int)
            j = np.round((ay + (by - ay) * t - self.y0) / GRID).astype(int)
            ok = (i >= 0) & (i < self.cols) & (j >= 0) & (j < self.rows)
            self.goal[j[ok], i[ok]] = True
        self.goal &= ~self.bridge & ~self.town

    def index(self, x, y):
        return (int(np.clip(round((y - self.y0) / GRID), 0, self.rows - 1)),
                int(np.clip(round((x - self.x0) / GRID), 0, self.cols - 1)))

    def graph(self, grade, keep):
        """Les 16 voisins de chaque case (les diagonales douces)"""
        ok = (~self.hard | self.goal) | keep
        idx = np.arange(self.rows * self.cols).reshape(self.rows, self.cols)
        extra = self.cost + FENCE_COST / GRID * self.fence
        a_all, b_all, w_all = [], [], []
        for dj, di in ((0, 1), (1, 0), (1, 1), (1, -1), (1, 2), (2, 1), (1, -2), (2, -1)):
            ja, jb = slice(0, self.rows - dj), slice(dj, self.rows)
            if di >= 0:
                ia, ib = slice(0, self.cols - di), slice(di, self.cols)
            else:
                ia, ib = slice(-di, self.cols), slice(0, self.cols + di)
            d = math.hypot(dj, di) * GRID
            slope = np.abs(self.h[jb, ib] - self.h[ja, ia]) / d
            valid = ok[ja, ia] & ok[jb, ib] & (slope <= grade)
            if abs(dj) + abs(di) == 3:
                # (jamais par-dessus le coin d'un obstacle)
                mid = ndimage.minimum_filter(ok.astype(np.uint8), 3)
                valid &= (mid[ja, ia] | mid[jb, ib]).astype(bool)
            w = d * (1 + GRADE_COST * slope + 0.5 * (extra[ja, ia] + extra[jb, ib]))
            a_all.append(idx[ja, ia][valid])
            b_all.append(idx[jb, ib][valid])
            w_all.append(w[valid])
        n = self.rows * self.cols
        return coo_matrix((np.concatenate(w_all),
                           (np.concatenate(a_all), np.concatenate(b_all))), shape=(n, n)).tocsr()

    def route(self, start, goal, grades=MAX_GRADES, around=1):
        """Le chemin (px) de `start` au plus proche point de `goal` (un masque) ; None"""
        j, i = self.index(*start)
        keep = np.zeros(self.h.shape, bool)
        keep[max(0, j - around):j + around + 1, max(0, i - around):i + around + 1] = True
        for grade in grades:
            self.steep = grade
            graph = self.graph(grade, keep)
            cost, pred = dijkstra(graph, directed=False, indices=j * self.cols + i,
                                  return_predecessors=True)
            reached = np.where(goal.ravel(), cost, np.inf)
            node = int(np.argmin(reached))
            if not np.isfinite(reached[node]):
                continue
            nodes = []
            while node >= 0:
                nodes.append(node)
                node = pred[node]
            nodes = np.array(nodes[::-1])
            return np.stack([self.x0 + nodes % self.cols * GRID,
                             self.y0 + nodes // self.cols * GRID], axis=1).astype(float)
        return None

    def free(self, pts):
        i = np.clip(np.round((pts[:, 0] - self.x0) / GRID).astype(int), 0, self.cols - 1)
        j = np.clip(np.round((pts[:, 1] - self.y0) / GRID).astype(int), 0, self.rows - 1)
        return not (self.hard[j, i] & ~self.goal[j, i]).any()


    def grade(self, pts):
        """La pente la plus raide le long d'un chemin"""
        z = ndimage.map_coordinates(self.h, [(pts[:, 1] - self.y0) / GRID,
                                             (pts[:, 0] - self.x0) / GRID], order=1)
        d = np.hypot(*np.diff(pts, axis=0).T)
        return float((np.abs(np.diff(z)) / np.maximum(d, 1.0)).max())


def resample(pts, step):
    pts = np.asarray(pts, float)
    seg = np.hypot(*np.diff(pts, axis=0).T)
    s = np.concatenate([[0], np.cumsum(seg)])
    n = max(2, int(round(s[-1] / step)) + 1)
    t = np.linspace(0, s[-1], n)
    return np.stack([np.interp(t, s, pts[:, 0]), np.interp(t, s, pts[:, 1])], axis=1)


def _smooth(field, pts, sigmas=(12.0, 8.0, 5.0, 3.0, 1.5)):
    """Adouci (ses bouts tenus), tant qu'il reste hors des obstacles"""
    pts = resample(pts, 6.0)
    if len(pts) < 4:
        return pts
    steep = max(SMOOTH_GRADE, field.grade(pts))
    for sigma in sigmas:
        if sigma > 3 and sigma > len(pts) / 7:
            continue
        s = ndimage.gaussian_filter1d(pts, sigma, axis=0, mode="nearest")
        w = np.minimum(np.minimum(np.arange(len(pts)), np.arange(len(pts))[::-1]) /
                       max(4, sigma), 1)
        s = pts + (s - pts) * w[:, None]
        if field.free(s[2:-1]) and field.grade(s) <= steep:
            return s
    return pts


def _snap(pts, segs):
    """Le dernier point posé sur l'axe du chemin rejoint"""
    x, y = pts[-1]
    ax, ay, bx, by = segs.T[:4]
    dx, dy = bx - ax, by - ay
    t = np.clip(((x - ax) * dx + (y - ay) * dy) / np.maximum(dx * dx + dy * dy, 1e-9), 0, 1)
    px, py = ax + dx * t, ay + dy * t
    k = int(np.argmin(np.hypot(px - x, py - y)))
    return np.vstack([pts[:-1], [[px[k], py[k]]]]), int(segs[k, 5]), \
        float(math.hypot(*(np.array([px[k], py[k]]) - segs[k, :2])))


def _clusters(points, apart):
    """Les maisons voisines ensemble : leur groupe"""
    group = list(range(len(points)))

    def root(a):
        while group[a] != a:
            a = group[a]
        return a
    for a in range(len(points)):
        for b in range(a):
            if math.hypot(points[a][0] - points[b][0], points[a][1] - points[b][1]) < apart:
                group[root(a)] = root(b)
    return [root(a) for a in range(len(points))]


def _ease(hq, unit, attrs, circuit, cell, pts, half):
    """Le sol lissé le long du chemin, dans une bande étroite"""
    pts = resample(pts, 8.0)
    h = hq * unit
    prof = ndimage.map_coordinates(h, [pts[:, 1] / cell, pts[:, 0] / cell], order=1)
    most, band = (TRACK_EASE_MAX, TRACK_EASE_BAND) if half == TRACK_HALF else \
        (EASE_MAX, EASE_BAND)
    prof = ndimage.gaussian_filter1d(prof, 9 if half == TRACK_HALF else 5, mode="nearest")
    lo = np.maximum((pts.min(0) - 80) // cell, 0).astype(int)
    hi = ((pts.max(0) + 80) // cell).astype(int) + 1
    sl = slice(lo[1], min(h.shape[0], hi[1])), slice(lo[0], min(h.shape[1], hi[0]))
    jj, ii = np.mgrid[sl]
    d = np.full(jj.shape, np.inf)
    target = np.zeros(jj.shape)
    for (x, y), z in zip(pts, prof):
        dd = np.hypot(ii * cell - x, jj * cell - y)
        near = dd < d
        d[near], target[near] = dd[near], z
    w = np.clip((half + band - d) / (band - 8), 0, 1)
    stop = (attrs[sl] & (A_WATER | A_ROAD | A_BRIDGE | A_LAVA)) > 0
    w[ndimage.binary_dilation(stop, iterations=1) | circuit[sl]] = 0
    moved = w * np.clip(target - h[sl], -most, most)
    hq[sl] = np.round((h[sl] + moved) / unit).astype(hq.dtype)
    return int((np.abs(moved) > 0.05).sum())


def settle(hq, unit, attrs, circuit, cell, out, props, prop_types):
    """Des chemins [(points, demi-largeur, revêtement)] posés : le sol lissé dessous, les
    plantes et les clôtures dessus ôtées. Rend (décors, hq, points lissés, plantes ôtées,
    sections ouvertes)"""
    hq = hq.copy()
    moved = sum(_ease(hq, unit, attrs, circuit, cell, pts, half) for pts, half, _ in out)
    level = hq * unit
    even_roads(level, attrs, cell, [p.tolist() for p, _, _ in out],
               [half for _, half, _ in out], ["trail"] * len(out), props, prop_types,
               circuit | ((attrs & A_ROAD) > 0))
    hq = np.round(level / unit).astype(hq.dtype)
    segs = _segments([p for p, _, _ in out], [half for _, half, _ in out], lambda _: True)
    kept, cleared, gates = [], 0, 0
    small = {"flowers": 3, "grass": 3, "bush": 5, "pebbles": 2, "fern": 3}
    for p in props:
        kind = prop_types[p[0]]
        if kind in OPENABLE or kind in SOFT:
            k = PROP_SCALE * p[3] / 100
            d = _edge(segs, p[1], p[2]) if len(segs) else np.inf
            if kind in OPENABLE:
                if d < RAILS[kind][0] * k * 0.55:
                    gates += 1
                    continue
            elif d < 1 + max(SOFT[kind], small.get(kind, 0)) * k:
                cleared += 1
                continue
        kept.append(p)
    return kept, hq, moved, cleared, gates


def build(fin, hq, attrs, biomes, props, prop_types, names, roads, halves, styles, cell,
          unit, seed):
    """Les chemins des maisons. Rend {"props", "ways": [(points px, demi-largeur,
    revêtement)], "hq"}"""
    circuit = fin["circuit"]
    farm = fin.get("farm_taken")
    city = biomes == names.index("city")
    lived = [(n, kind, door, way) for n, kind, _, door, way in homes(props, prop_types)
             if not in_city(biomes, names, *door, cell) and not excepted(*door)]
    # Le réseau d'aujourd'hui : les routes de l'île et ses sentiers, pas les pistes de
    # course (plus larges) ni leurs ponts
    network = [[list(p) for p in r] for r in roads]
    widths = [float(v) for v in halves]
    open_road = [half <= 26 and len(r) > 1 for r, half in zip(roads, halves)]
    tracks = _segments(roads, halves, lambda k: halves[k] > 26)
    first = len(network)
    doors_by = {}
    at = np.array([(p[1], p[2]) for p in props], float)
    hq = hq.copy()
    ways = []  # {"pts", "to": (chemin, distance le long), "doors", "min"}
    unreached = []
    steep = []

    def field_for(box):
        near = np.flatnonzero((at[:, 0] > box[0] - 60) & (at[:, 0] < box[2] + 60) &
                              (at[:, 1] > box[1] - 60) & (at[:, 1] < box[3] + 60))
        field = Field(box, hq * unit, attrs, circuit, city, farm, props, prop_types, near,
                      cell, seed)
        segs = _segments(network, widths, lambda k: k >= first or open_road[k])
        inside = (np.maximum(segs[:, 0], segs[:, 2]) > box[0]) & \
            (np.minimum(segs[:, 0], segs[:, 2]) < box[2]) & \
            (np.maximum(segs[:, 1], segs[:, 3]) > box[1]) & \
            (np.minimum(segs[:, 1], segs[:, 3]) < box[3])
        field.segs = segs[inside]
        field.bar(tracks[(np.maximum(tracks[:, 0], tracks[:, 2]) > box[0] - 80) &
                         (np.minimum(tracks[:, 0], tracks[:, 2]) < box[2] + 80) &
                         (np.maximum(tracks[:, 1], tracks[:, 3]) > box[1] - 80) &
                         (np.minimum(tracks[:, 1], tracks[:, 3]) < box[3] + 80)])
        field.reach_goals(field.segs)
        return field

    def add(field, pts, least, doors, street=False):
        """Un chemin de plus, son dernier point sur le réseau"""
        pts, to, along = _snap(pts, field.segs)
        ways.append({"pts": pts, "to": to, "along": along, "doors": doors, "least": least,
                     "street": street})
        network.append(pts.tolist())
        widths.append(FOOT_HALF)
        k = len(network) - 1
        new = _segments([pts], [FOOT_HALF], lambda _: True)
        new[:, 5] = k
        field.segs = np.vstack([field.segs, new])
        field.reach_goals(new)
        return k

    points = [door for _, _, door, _ in lived]
    group = _clusters(points, 560)
    for g in dict.fromkeys(group):
        members = [lived[a] for a in range(len(lived)) if group[a] == g]
        doors = np.array([m[2] for m in members])
        lo, hi = doors.min(0), doors.max(0)
        every = _segments(network, widths, lambda k: k >= first or open_road[k])
        away = min(max(0.0, _edge(every, *d)) for d in doors)
        pad = WINDOW_PAD + min(away, REACH) * 1.25
        box = (max(0, lo[0] - pad), max(0, lo[1] - pad),
               min((hq.shape[1] - 2) * cell, hi[0] + pad),
               min((hq.shape[0] - 2) * cell, hi[1] + pad))
        field = field_for(box)
        # (le premier chemin du hameau sans pente douce : une fenêtre plus large, plutôt
        # que de grimper une falaise)
        if away > SERVED and all(
                field.route((m[2][0] + m[3][0] * DOOR_OUT, m[2][1] + m[3][1] * DOOR_OUT),
                            field.goal, MAX_GRADES[:1], 5) is None for m in members[:3]):
            box = (max(0, box[0] - WIDER), max(0, box[1] - WIDER),
                   min((hq.shape[1] - 2) * cell, box[2] + WIDER),
                   min((hq.shape[0] - 2) * cell, box[3] + WIDER))
            wide = field_for(box)
            m = members[0]
            if wide.route((m[2][0] + m[3][0] * DOOR_OUT, m[2][1] + m[3][1] * DOOR_OUT),
                          wide.goal, MAX_GRADES[:1], 5) is not None:
                field = wide
        # Les rues d'abord
        for cx, cy, radius, a0, a1, half in STREETS:
            if not (box[0] < cx < box[2] and box[1] < cy < box[3]):
                continue
            n = max(2, int(round((a1 - a0) / STREET_STEP)) + 1)
            line = [(cx + radius * math.cos(a), cy + radius * math.sin(a))
                    for a in np.radians(np.linspace(a0, a1, n))]
            line = [p for p in line if field.free(np.array([p]))]
            pts = [np.array(line[:1])]
            for a, b in zip(line, line[1:]):
                goal = np.zeros(field.h.shape, bool)
                goal[field.index(*b)] = True
                leg = field.route(a, goal, MAX_GRADES[-1:])
                pts.append(np.array([b]) if leg is None else leg[1:])
            # (ses deux bouts menés à la route)
            for end in (0, 1):
                tail = field.route(line[0] if end else line[-1], field.goal, MAX_GRADES[-1:])
                if tail is not None:
                    pts.append(tail[1:])
                if not end:
                    pts = [np.vstack(pts)[::-1]]
            pts = _smooth(field, np.vstack(pts), (7.0, 4.0, 2.0))
            # (rejointe à ses deux bouts : le premier posé lui aussi sur l'axe)
            pts, _, _ = _snap(pts[::-1], field.segs)
            add(field, pts[::-1], half, 0, True)
        # Puis les portes, la plus proche du réseau d'abord
        left = list(members)
        while left:
            edges = [_edge(field.segs, *m[2]) for m in left]
            k = int(np.argmin(edges))
            n, kind, door, way = left.pop(k)
            out = (door[0] + way[0] * DOOR_OUT, door[1] + way[1] * DOOR_OUT)
            if edges[k] < 2:
                doors_by[n] = None
                continue
            pts = field.route(out, field.goal)
            if pts is None:
                # (une porte au bord de l'eau, contre un mur : le tour de la maison)
                pts = field.route(out, field.goal, MAX_GRADES[-1:], 5)
            if pts is None:
                unreached.append((kind, int(door[0]), int(door[1])))
                continue
            head = np.array([[door[0] + way[0], door[1] + way[1]], out])
            pts = np.vstack([head, pts[1:]]) if len(pts) > 1 else head
            length = np.hypot(*np.diff(pts, axis=0).T).sum()
            if field.steep > MAX_GRADES[0]:
                steep.append((kind, int(door[0]), int(door[1]), field.steep))
            doors_by[n] = add(field, _smooth(field, pts),
                              TRACK_HALF if length > TRACK_FROM else FOOT_HALF, 1)

    # La largeur : les portes qui passent par chaque chemin (les derniers posés
    # rejoignent les premiers) ; un chemin large au-delà du dernier qui le rejoint
    # n'est qu'un sentier : il est coupé là
    joins = {k: [] for k in range(len(ways))}
    total = [w["doors"] for w in ways]
    for k in range(len(ways) - 1, -1, -1):
        to = ways[k]["to"] - first
        if to >= 0:
            total[to] += total[k]
            joins[to].append((ways[k]["pts"][-1], total[k]))
    out = []
    for k, w in enumerate(ways):
        pts = resample(w["pts"], 12.0)
        if w["street"]:
            out.append((pts, w["least"], "stone"))
            continue
        # (les portes en amont de chaque point, de sa porte vers le réseau)
        count = np.full(len(pts), 1)
        for (x, y), n in joins[k]:
            count[int(np.argmin(np.hypot(pts[:, 0] - x, pts[:, 1] - y))):] += n
        length = np.hypot(*np.diff(pts, axis=0).T).sum()
        wide = count >= LANE_DOORS
        cut = int(np.argmax(wide)) if wide.any() else len(pts)
        if w["least"] == TRACK_HALF:
            # (une longue piste : large jusqu'à la première porte, étroite devant)
            cut = min(cut, 4)
        broad = TRACK_HALF if length > TRACK_FROM else LANE_HALF
        if cut >= len(pts) - 2:
            out.append((pts, FOOT_HALF, "earth"))
        else:
            surface = "earth" if broad == TRACK_HALF else "stone"
            if cut >= 2:
                out.append((pts[:cut + 1], FOOT_HALF, "earth"))
                out.append((pts[cut:], broad, surface))
            else:
                out.append((pts, broad, surface))

    # Le sol dessous, les plantes et les clôtures dessus
    kept, hq, moved, cleared, gates = settle(hq, unit, attrs, circuit, cell, out, props,
                                             prop_types)
    print("chemins des maisons: %d portes, %d chemins (%s), %.1f km; %d plantes ôtées, "
          "%d sections de clôture ouvertes, %d points du sol lissés; sans chemin: %s ; raides: %s" % (
              len(lived), len(out),
              ", ".join("%d de %d px" % (sum(h == v for _, h, _ in out), 2 * v)
                        for v in sorted({h for _, h, _ in out})),
              sum(np.hypot(*np.diff(p, axis=0).T).sum() for p, _, _ in out) / 3500,
              cleared, gates, moved, unreached or "aucune",
              steep or "aucun"))
    return {"props": kept, "hq": hq,
            "ways": [([[int(round(x)), int(round(y))] for x, y in pts], half, surface)
                     for pts, half, surface in out]}


def check(info, biomes, props):
    """Les maisons habitées sans chemin à leur porte, hors de la ville et des
    exceptions : [(type, x, y, px jusqu'au bord du plus proche)]"""
    types, cell = info["propTypes"], info["cell"]
    names = [b["id"] for b in info["biomes"]]
    halves = info["roadHalves"]
    segs = _segments(info["roads"], halves, lambda k: halves[k] <= 26)
    wrong = []
    for _, kind, _, door, _ in homes(props, types):
        if in_city(biomes, names, *door, cell) or excepted(*door):
            continue
        d = _edge(segs, *door)
        if d > SERVED:
            wrong.append((kind, int(door[0]), int(door[1]), int(d)))
    return wrong
