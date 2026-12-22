"""
La Forêt des Champignons (« Forêt des Champignons », id `mushroom-forest`) : le
troisième circuit INTÉGRÉ À L'ÎLE, le premier en pleine nature (cadrage du joueur,
docs/nuit/backlog.md section 4.3 ; son illustration
docs/nuit/circuits-references/foret-champignons.png). Un NOUVEAU circuit : il n'y
avait pas de carte à part de ce nom.

- **Le domaine** (`BOX`, 1 200 x 1 200 px) au sud-est de la forêt de champignons
  lumineux, entre le chemin de la forêt (à l'ouest) et les pentes de Frost Peak (à
  l'est) : son sol refait (`lay_ground`) : la forêt au niveau BASE, un PLATEAU au nord
  (BASE + 22 à l'ouest, BASE + 44 à l'est) bordé d'une falaise, une mare au pied de
  la cascade, un ruisseau qui file vers l'ouest sous le pont de bois.
- **Le tracé** (`TRACK`) : une boucle fermée, demi-largeur HALF. Le départ plein est
  sur la ligne droite du sud, sous l'ARCHE DE BRANCHES entre deux tribunes ; le
  PREMIER TRONC CREUX ; le virage du sud-est ; les REBONDS GUIDÉS (un champignon
  tremplin au sol, deux grands chapeaux, l'atterrissage sur le plateau) ; le virage du
  nord-est ; le TOBOGGAN, un cours d'eau lumineux qui descend le plateau vers l'ouest
  en lacets (son courant pousse fort dans son sens) et finit en CASCADE dans la mare ;
  le virage du nord-ouest ; la RAMPE qui descend du plateau ; le SECOND TRONC CREUX ;
  le PONT DE BOIS sur le ruisseau ; le virage du sud-ouest.
- **Les rebonds guidés** (features.json `bouncers`, moteur : world/bouncers.ts) : un
  kart qui roule sur le champignon tremplin part sur un ARC fixe (durée, hauteur) vers
  le premier chapeau, qui le renvoie vers le second, qui le pose sur le plateau ; une
  petite correction en l'air (STEER px de chaque côté), la même trajectoire pour tous
  (fiable pour les IA).
- **Le toboggan** (features.json `conveyors` : des cases de CURRENT_CELL px qui
  poussent le long de l'eau, `boost` CURRENT_BOOST de la vitesse de pointe ; le
  mécanisme des tapis roulants, world/belts.ts).
- **La course** (`race_data`, races.json : circuit_races.py `island_only`) : faite de
  l'île exportée comme celle de la Soirée de Gala (sa ligne K1999, ses points de
  passage, ses boîtes, son dôme : le domaine). Écrite sans hauteurs (FLAT_KEYS : rien
  ne passe au-dessus d'un autre tronçon ; pendant un rebond le kart est en l'air).

Tout est fait EN DERNIER de l'export (`build`, après la Soirée de Gala) : rien d'autre
ne bouge que le domaine, son allée et les décors retirés dessous (leur lumière dans la
carte des lueurs de la forêt retirée avec eux, `unlight`). Le site de la course est
AJOUTÉ à island.json (il n'y en avait pas : `site`), son arche dessinée par le circuit
(`ownArch` : hub-markers.ts ne dessine que l'enseigne).

Ses nombres au hasard : SEED + 9900.

usage : .venv/bin/python tools/hub/mushroom_forest.py [dossier de l'île] [--view out.png]
"""

import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from decks import centre_line  # noqa: E402

SEED = 1987 + 9900
ID = "mushroom-forest"
NAME = "Forêt des Champignons"
A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 0x10, 0x20, 0x40, 0x80
#: Un px de carte par unité de modèle à l'échelle 100 (island1_map.py HUB_PROP_SCALE)
UNIT = 1.5

#: Le domaine (px de carte : x0, y0, x1, y1) ; l'anneau où le terrain rejoint son sol
#: (px) ; la marge autour où les décors de l'île sont retirés (px)
BOX = (14600.0, 7540.0, 15800.0, 8740.0)
X0, Y0, X1, Y1 = BOX
RING = 96.0
CLEAR = 24.0


def P(u, v, r=None):
    """Un point du domaine (u vers l'est, v vers le sud, px depuis son coin nord-ouest)
    en px de carte, son rayon d'arrondi"""
    return (X0 + u, Y0 + v) + ((float(r),) if r else ())


#: Le tracé : une boucle fermée depuis la ligne de départ (plein est, ligne droite du
#: sud) ; sa demi-largeur (px)
HALF = 40.0
SOUTH_V = 1040.0
EAST_U = 1040.0
WEST_U = 170.0
START_U = 520.0
TRACK = [P(START_U, SOUTH_V),
         # (le virage du sud-est, la ligne droite des rebonds vers le nord)
         P(EAST_U, SOUTH_V, 120), P(EAST_U, 110, 110),
         # (le toboggan : ses lacets vers l'ouest sur le plateau)
         P(820, 130, 120), P(660, 200, 130), P(480, 130, 120), P(330, 190, 100),
         # (le virage du nord-ouest, la rampe, le second tronc, le pont, le virage du
         # sud-ouest)
         P(WEST_U, 180, 100), P(WEST_U, SOUTH_V, 120),
         P(START_U, SOUTH_V)]
#: La grille (race.service.ts getGrid : 8 places, deux colonnes, la pole au nord)
GRID_FIRST = 16.0
GRID_ROW = 20.0
GRID_OFFSET = 10.0
GRID_SIDE = 22.0

#: Les rebonds guidés (u, v du domaine) : le champignon tremplin au sol, les deux
#: grands chapeaux, l'atterrissage sur le plateau ; le rayon du tremplin et des
#: chapeaux (px : la piste entière), la hauteur de chaque arc au-dessus de son plus
#: haut bout (px), sa durée (ms) ; la correction en l'air (px de chaque côté au plus)
PAD = (EAST_U, 760.0)
CAPS = [(1005.0, 610.0), (1065.0, 470.0)]
LANDING = (EAST_U, 300.0)
PAD_R = 46.0
CAP_SCALES = (100, 118)
ARC_PEAK = (34.0, 30.0, 26.0)
ARC_TIME = (900, 880, 940)
STEER = 18.0

#: Le plateau du nord (u, v du domaine) : son contour (le reste au niveau BASE), le
#: haut de sa falaise (px au-dessus de BASE : à l'ouest, à l'est, entre PLATEAU_U0 et
#: PLATEAU_U1), la largeur de la falaise (px)
PLATEAU = [(-200, -200), (1400, -200), (1400, 350), (880, 350), (880, 300),
           (330, 300), (260, 250), (-200, 250)]
PLATEAU_LOW = 22.0
PLATEAU_HIGH = 44.0
PLATEAU_U0 = 250.0
PLATEAU_U1 = 1050.0
CLIFF = 14.0
#: Le toboggan : le lit creusé (px sous le plateau), de l'est (u) à l'ouest (u)
CHANNEL = 5.0
SLIDE_U = (1000.0, 340.0)
#: La rampe du nord-ouest (v de son haut, de son bas)
RAMP_V = (270.0, 520.0)
#: La mare au pied de la cascade (u, v, rayon, profondeur px) ; la cascade (u de son
#: haut sur le bord du plateau) ; le ruisseau (u, v : de la mare au bassin de l'ouest,
#: sous le pont), sa demi-largeur, sa profondeur (px)
POND = (380.0, 420.0, 72.0, 8.0)
FALL_U = 372.0
CREEK = [(360.0, 480.0), (330.0, 600.0), (290.0, 740.0), (240.0, 830.0),
         (90.0, 830.0), (40.0, 860.0)]
CREEK_HALF = 14.0
CREEK_DEEP = 7.0
POOL = (40.0, 870.0, 34.0)
#: Les troncs creux (u, v de leur milieu, leur sens : "u" le long de l'est, "v" du
#: sud), le pont de bois (u, v)
LOGS = [((720.0, SOUTH_V), "u"), ((WEST_U, 650.0), "v")]
BRIDGE = ((WEST_U, 830.0), "v")

#: Le bout de chemin de la route de l'île à l'entrée du domaine (sa demi-largeur ;
#: il entre dans le domaine de WAY_IN px), l'entrée (au milieu du bord ouest)
WAY_HALF = 26
WAY_IN = 70.0
DOOR = (X0, Y0 + 1100.0)


def track_line():
    """L'axe du tracé (px de carte, un point tous les 16 px au plus), un tour depuis
    la ligne de départ"""
    return centre_line(TRACK)


def _along(xy):
    return np.r_[0, np.cumsum(np.hypot(*np.diff(xy, axis=0).T))]


def s_at(u, v):
    """La distance le long du tracé (px) de son point le plus proche de (u, v)"""
    xy = track_line()
    k = int(np.argmin(np.hypot(xy[:, 0] - X0 - u, xy[:, 1] - Y0 - v)))
    return float(_along(xy)[k])


def flight_span():
    """Les rebonds : du bord du tremplin à l'atterrissage (px le long du tracé)"""
    return (s_at(PAD[0], PAD[1] + PAD_R), s_at(*LANDING))


def slide_span():
    """Le toboggan (px le long du tracé)"""
    return (s_at(SLIDE_U[0], 120.0), s_at(SLIDE_U[1], 190.0))


def start_line():
    """Le milieu de la ligne de départ (px de carte) ; la course part plein est"""
    return (X0 + START_U, Y0 + SOUTH_V)


def grid_places():
    """Les 8 places de la grille derrière la ligne (la pole au nord, à gauche)"""
    lx, ly = start_line()
    return [(lx - GRID_FIRST - (k // 2) * GRID_ROW - (k % 2) * GRID_OFFSET,
             ly + (-GRID_SIDE if k % 2 == 0 else GRID_SIDE)) for k in range(8)]


#: Le sol de la forêt (px) : la médiane du terrain dessous (posé par `build`, gardé
#: ici pour les contrôles)
BASE = 68.0


def site():
    """L'entrée island.json de la course : son enseigne sur la ligne de départ, son
    arche de branches dessinée par le circuit (`ownArch`) ; pas une destination des
    panneaux (`unsigned` : ajoutée après les sites de l'île, comme Cité rouage, elle
    décalerait les numéros des destinations des panneaux, signposts.py)"""
    x, y = start_line()
    return {"id": ID, "name": NAME, "kind": "race", "x": int(x), "y": int(y),
            "h": BASE, "ownArch": True, "unsigned": True}


# ---- Le sol : la forêt, le plateau, la mare, le ruisseau, la piste ----

def _distance_to_box(x, y):
    """La distance (px) d'un point au rectangle du domaine (0 dedans)"""
    dx = np.maximum(np.maximum(X0 - x, x - X1), 0)
    dy = np.maximum(np.maximum(Y0 - y, y - Y1), 0)
    return np.hypot(dx, dy)


def _box_mask(shape, cell, margin=0.0):
    rows, cols = shape
    j0, j1 = int(math.floor((Y0 - margin) / cell)), int(math.ceil((Y1 + margin) / cell))
    i0, i1 = int(math.floor((X0 - margin) / cell)), int(math.ceil((X1 + margin) / cell))
    mask = np.zeros(shape, bool)
    mask[max(0, j0):min(rows, j1 + 1), max(0, i0):min(cols, i1 + 1)] = True
    return mask


def _polygon_distance(poly, U, V):
    """La distance signée (px) au contour (négative dedans)"""
    ring = list(poly) + [poly[0]]
    inside = np.zeros(U.shape, bool)
    for (ax, ay), (bx, by) in zip(ring[:-1], ring[1:]):
        if ay == by:
            continue
        cross = ((ay > V) != (by > V)) & \
            (U < ax + (V - ay) * (bx - ax) / (by - ay))
        inside ^= cross
    best = np.full(U.shape, np.inf)
    for (ax, ay), (bx, by) in zip(ring[:-1], ring[1:]):
        dx, dy = bx - ax, by - ay
        t = np.clip(((U - ax) * dx + (V - ay) * dy) / (dx * dx + dy * dy), 0, 1)
        best = np.minimum(best, np.hypot(U - ax - t * dx, V - ay - t * dy))
    return np.where(inside, -best, best)


def plateau_top(u):
    """Le haut du plateau (px au-dessus de BASE) à u"""
    t = np.clip((np.asarray(u, float) - PLATEAU_U0) / (PLATEAU_U1 - PLATEAU_U0), 0, 1)
    return PLATEAU_LOW + (PLATEAU_HIGH - PLATEAU_LOW) * t


def _polyline_distance(line, U, V):
    """La distance (px) à une ligne brisée (u, v du domaine) et la part de sa longueur
    (0..1) au point le plus proche"""
    pts = np.asarray(line, float)
    seg = np.hypot(*np.diff(pts, axis=0).T)
    acc = np.r_[0, np.cumsum(seg)]
    best = np.full(U.shape, np.inf)
    share = np.zeros(U.shape)
    for k, ((ax, ay), (bx, by)) in enumerate(zip(pts[:-1], pts[1:])):
        dx, dy = bx - ax, by - ay
        t = np.clip(((U - ax) * dx + (V - ay) * dy) / (dx * dx + dy * dy), 0, 1)
        d = np.hypot(U - ax - t * dx, V - ay - t * dy)
        closer = d < best
        best = np.where(closer, d, best)
        share = np.where(closer, (acc[k] + t * seg[k]) / acc[-1], share)
    return best, share


def terrain(U, V):
    """Le sol du domaine hors de la piste (px au-dessus de BASE) : le plateau et sa
    falaise, la mare, le ruisseau"""
    d = _polygon_distance(PLATEAU, U, V)
    t = np.clip(0.5 - d / CLIFF, 0, 1)
    z = plateau_top(U) * (t * t * (3 - 2 * t))
    pu, pv, pr, pd = POND
    r = np.hypot(U - pu, V - pv)
    z -= pd * np.clip(1 - (r / pr) ** 2, 0, 1)
    cd, _ = _polyline_distance(CREEK, U, V)
    z -= CREEK_DEEP * np.clip(1 - (cd / (CREEK_HALF + 6)) ** 2, 0, 1)
    qu, qv, qr = POOL
    z -= CREEK_DEEP * np.clip(1 - (np.hypot(U - qu, V - qv) / qr) ** 2, 0, 1)
    return z


def profile():
    """La hauteur de la piste le long de son axe (px au-dessus de BASE, un point par
    point de `track_line`) : au niveau BASE au sud et à l'est jusqu'au tremplin, sur le
    plateau ensuite (le lit du toboggan CHANNEL px plus bas), la rampe du nord-ouest,
    puis BASE ; adoucie sur 90 px (hors des rebonds)"""
    xy = track_line()
    s = _along(xy)
    u, v = xy[:, 0] - X0, xy[:, 1] - Y0
    f0, f1 = flight_span()
    t0, t1 = slide_span()
    r0, r1 = s_at(WEST_U, RAMP_V[0]), s_at(WEST_U, RAMP_V[1])
    z = np.zeros(len(xy))
    on_plateau = (s >= f1) & (s <= r0)
    z[on_plateau] = plateau_top(u[on_plateau])
    # (le lit du toboggan, creusé en douceur à ses bouts)
    ease = np.clip(np.minimum(s - t0, t1 - s) / 60.0, 0, 1)
    z -= CHANNEL * ease * ((s >= t0) & (s <= t1))
    ramp = (s > r0) & (s < r1)
    k = np.clip((s - r0) / (r1 - r0), 0, 1)
    z[ramp] = float(plateau_top(WEST_U)) * (1 - k[ramp] * k[ramp] * (3 - 2 * k[ramp]))
    # (adoucie, sans mêler le sol des rebonds : du tremplin au plateau, rien)
    out = z.copy()
    step = float(np.mean(np.diff(s)))
    w = max(1, int(round(45 / step)))
    for i in range(len(z)):
        if f0 - 30 <= s[i] <= f1 + 30:
            continue
        lo, hi = max(0, i - w), min(len(z), i + w + 1)
        out[i] = float(np.mean(z[lo:hi]))
    return out


def way_line(roads):
    """L'allée de la route de l'île la plus proche jusque dans le domaine par son
    entrée de l'ouest (px de carte, un point tous les 16 px au plus)"""
    best = None
    for pts in roads:
        p = np.asarray(pts, float)
        if len(p) < 2:
            continue
        d = np.hypot(p[:, 0] - DOOR[0], p[:, 1] - DOOR[1])
        k = int(np.argmin(d))
        if best is None or d[k] < best[0]:
            best = (d[k], p[k])
    start = best[1]
    outside = (DOOR[0] - 90.0, DOOR[1])
    inside = (DOOR[0] + WAY_IN, DOOR[1])
    return centre_line([tuple(start), outside + (80.0,), inside])


#: L'eau VRAIE de la mare, du ruisseau et du bassin de l'ouest (2026-12-22 : un
#: faux pont sur un sol plat, le ruisseau peint seulement) : sa surface WATER_DROP px
#: sous BASE, ses berges creusées par `terrain` ; sous le pont de bois, les points de
#: la piste sur le ruisseau gardent la hauteur de la piste avec les bits eau + pont
#: (bridges.py : le kart roule sur le tablier, le moteur dessine l'eau dessous au
#: niveau de celle d'à côté)
WATER_DROP = 3.0
DECK_WIDEN = 16.0


def dist_track(x, y):
    """La distance (px) à l'axe du tracé de points de carte (hors des rebonds)"""
    from scipy.spatial import cKDTree
    line = track_line()
    s = _along(line)
    f0, f1 = flight_span()
    keep = (s < f0 - 10) | (s > f1 + 10)
    dense = np.vstack([np.linspace(a, b, 9)[:-1]
                       for a, b, ka, kb in zip(line[:-1], line[1:], keep[:-1], keep[1:])
                       if ka and kb])
    return cKDTree(dense).query(np.stack([np.ravel(x), np.ravel(y)], 1))[0]


def lay_water(h, attrs, cell, x, y, track_d, inside):
    """La mare, le ruisseau et le bassin en eau ; le pont de bois au-dessus (eau +
    pont sous la piste)"""
    U, V = x[inside] - X0, y[inside] - Y0
    pu, pv, pr, _ = POND
    cd, _ = _polyline_distance(CREEK, U, V)
    qu, qv, qr = POOL
    wet = (np.hypot(U - pu, V - pv) <= pr - 10) | (cd <= CREEK_HALF) | \
        (np.hypot(U - qu, V - qv) <= qr - 6)
    near = track_d <= HALF + DECK_WIDEN
    # (le pont : le ruisseau seulement ; ni la mare ni le bassin sous la piste)
    deck = near & (cd <= CREEK_HALF)
    assert not (wet & near & ~deck).any(), "de l'eau sous la piste hors du pont"
    water = wet & ~deck
    hv, av = h[inside], attrs[inside]
    hv[water] = BASE - WATER_DROP
    av[water] |= np.uint8(A_WATER)
    av[deck] |= np.uint8(A_WATER | A_BRIDGE)
    h[inside], attrs[inside] = hv, av


def register_water(fin, attrs, h, names, cell):
    """L'eau du domaine dans les masques de l'export (fin : water, bridge, deck) et ses
    hauts-fonds (shallows.py : le kart y patauge, le ruisseau d'un bout à l'autre) ;
    renvoie ses masques (l'eau, les points du pont) : island1_map.py refait la ligne
    du rivage autour (shore_field)"""
    from shallows import wade_bits, wade_levels
    box = _box_mask(h.shape, cell)
    water = box & ((attrs & A_WATER) > 0) & ((attrs & A_BRIDGE) == 0)
    deck = box & ((attrs & A_BRIDGE) > 0)
    fin["water"] = (fin["water"] & ~box) | water
    fin["bridge"] = (fin["bridge"] & ~box) | deck
    fin["deck"] = (fin["deck"] & ~box) | deck if "deck" in fin else deck
    ys, xs = np.nonzero(box)
    sub = (slice(ys.min(), ys.max() + 1), slice(xs.min(), xs.max() + 1))
    wade = wade_levels(attrs[sub] & ~np.uint8(0x0C), h[sub], fin["biome"][sub], names,
                       None, A_WATER, A_BRIDGE, A_LAVA)
    attrs[sub] = (attrs[sub] & ~np.uint8(0x0C)) | wade_bits(wade)
    if fin.get("wade") is not None:
        fin["wade"][sub] = wade
    print("champignons: eau %d points (%d à gué), pont %d points" % (
        water.sum(), (wade > 0).sum(), deck.sum()))
    return water, deck


def lay_ground(h, attrs, biomes, cell, names, roads):
    """Le domaine sur le terrain : la forêt à BASE, le plateau, la mare et le ruisseau
    (`terrain`), la piste à sa hauteur (`profile`) bordée sur 28 px, l'anneau qui
    rejoint le terrain autour (RING ; ni sur une route ni dans l'eau, ni à moins de 48
    px d'une route), le biome de la forêt de champignons dessous ; l'allée jusqu'à
    l'entrée, en pente douce. Renvoie l'allée et les points changés"""
    from scipy import ndimage
    from scipy.spatial import cKDTree
    global BASE
    rows, cols = h.shape
    yy, xx = np.mgrid[0:rows, 0:cols]
    x, y = xx * float(cell), yy * float(cell)
    d = _distance_to_box(x, y)
    inside = d <= 0
    BASE = float(round(np.median(h[inside]), 1))
    road = (attrs & A_ROAD) > 0
    water = (attrs & (A_WATER | A_LAVA | A_BRIDGE)) > 0
    before = h.copy()
    # (le sol voulu dans le domaine et son anneau : le terrain hors de la piste)
    box = _box_mask(h.shape, cell, RING + cell)
    U, V = x[box] - X0, y[box] - Y0
    want = BASE + terrain(U, V)
    line = track_line()
    z_line = BASE + profile()
    f0, f1 = flight_span()
    s_line = _along(line)
    ground_pts = (s_line < f0 - 10) | (s_line > f1 + 10)
    tree = cKDTree(line[ground_pts])
    dist, k = tree.query(np.stack([x[box], y[box]], 1))
    z_track = z_line[ground_pts][k]
    edge = HALF + 6
    w = np.clip((dist - edge) / 28.0, 0, 1)
    w = w * w * (3 - 2 * w)
    want = z_track + (want - z_track) * w
    # (hors du domaine : l'anneau qui rejoint le terrain)
    ring_t = np.clip(d[box] / RING, 0, 1)
    ease = ring_t * ring_t * (3 - 2 * ring_t)
    near = ~water[box] & (ndimage.distance_transform_edt(~road)[box] * cell > 48)
    new = want + (h[box] - want) * ease
    hv = h[box]
    hv[near | (d[box] <= 0)] = new[near | (d[box] <= 0)]
    h[box] = hv
    biomes[inside] = names.index("mushroom")
    attrs[inside] &= ~np.uint8(A_WATER | A_LAVA | A_BRIDGE | A_ROAD)
    lay_water(h, attrs, cell, x, y, dist_track(x[inside], y[inside]), inside)
    # L'allée : de la route à l'entrée, sa pente adoucie
    way = way_line(roads)
    s = _along(way)
    z0 = float(before[int(round(way[0][1] / cell)), int(round(way[0][0] / cell))])
    span = max(1.0, s[-1] - WAY_IN)
    end = float(h[int(round(way[-1][1] / cell)), int(round(way[-1][0] / cell))])
    prof = np.where(s < span, z0 + (end - z0) * np.clip(s / span, 0, 1), end)
    pts = np.stack([x.ravel(), y.ravel()], 1)
    near_way = (x.ravel() > way[:, 0].min() - 80) & (x.ravel() < way[:, 0].max() + 80) & \
        (y.ravel() > way[:, 1].min() - 80) & (y.ravel() < way[:, 1].max() + 80)
    idx = np.flatnonzero(near_way)
    dist, k = cKDTree(way).query(pts[idx])
    flat = dist < WAY_HALF + 10
    blend = (dist >= WAY_HALF + 10) & (dist < WAY_HALF + 48)
    hv = h.ravel()
    hv[idx[flat]] = prof[k[flat]]
    wb = (dist[blend] - WAY_HALF - 10) / 38.0
    wb = wb * wb * (3 - 2 * wb)
    hv[idx[blend]] = prof[k[blend]] + (hv[idx[blend]] - prof[k[blend]]) * wb
    on_way = idx[(dist < WAY_HALF) & ~inside.ravel()[idx]]
    av = attrs.ravel()
    av[on_way] |= np.uint8(A_ROAD)
    changed = np.abs(h - before) > 0.05
    return way, changed


def flag_track(attrs, cell):
    """Le drapeau de route sous le tracé (sa demi-largeur : la course sait qu'on est
    sur la piste, hub-race.ts isRoad ; pas de ruban, le décalque la peint), pas sous
    les rebonds (le fond des grands champignons n'est pas la piste)"""
    from scipy.spatial import cKDTree
    j0, j1 = int(Y0 // cell), int(Y1 // cell) + 1
    i0, i1 = int(X0 // cell), int(X1 // cell) + 1
    jj, ii = np.mgrid[j0:j1, i0:i1]
    pts = np.stack([ii.ravel() * float(cell), jj.ravel() * float(cell)], 1)
    line = track_line()
    s = _along(line)
    f0, f1 = flight_span()
    keep = (s < f0) | (s > f1)
    dense = []
    for a, b, ka, kb in zip(line[:-1], line[1:], keep[:-1], keep[1:]):
        if ka and kb:
            dense.append(np.linspace(a, b, 9)[:-1])
    dense = np.vstack(dense)
    dist, _ = cKDTree(dense).query(pts)
    on = dist <= HALF
    attrs[jj.ravel()[on], ii.ravel()[on]] |= np.uint8(A_ROAD)


# ---- Les pièces : troncs, champignons, arche, racines, pont, décor ----

def facing(dx, dy):
    """Comme island1_map.facing : la rotation qui tourne l'avant d'un modèle vers
    (dx, dy) (degrés)"""
    return math.degrees(math.atan2(-dx, -dy)) % 360


def along(dx, dy):
    """La rotation qui couche l'axe x d'un modèle le long de (dx, dy) (degrés)"""
    return math.degrees(math.atan2(-dy, dx)) % 360


#: Les pièces du circuit (`champiprop`, hub-props.ts CHAMPI : une variante chacune)
LOG, PAD_CAP, BOUNCE_CAP, ARCH, ROOTS, BRIDGE_DECK, LANTERN, SHELF = \
    1, 2, 4, 8, 16, 32, 64, 128
TREE, FALL, FIREFLIES, STUMP = 256, 512, 1024, 2048
#: Un tronc creux : sa demi-longueur (px : hub-props.ts CHAMPI.log.half x 1.5), le
#: sol libre dedans (px de chaque côté de son axe)
LOG_HALF = 75.0
LOG_ROOM = 34.0
#: Une section de racines (px), le pont (sa demi-longueur, px)
ROOTS_PX = 60.0
BRIDGE_HALF = 52.0
#: Les couleurs des champignons lumineux de l'île (hub-props.ts GLOW_TINTS : leur
#: ordre) : les teintes du décor
TINT_CYAN, TINT_VIOLET, TINT_PINK, TINT_GREEN, TINT_LIME, TINT_YELLOW = 2, 3, 4, 1, 0, 6


def _line_pieces(kind, variant, pts, piece_px, unit_px, lo=60, hi=140):
    """Des pièces le long d'une ligne brisée (px de carte) : chacune de `piece_px` ou
    un peu moins, son modèle de `unit_px` à l'échelle 100 (l'échelle entre lo et hi)"""
    out = []
    pts = np.asarray(pts, float)
    for a, b in zip(pts[:-1], pts[1:]):
        length = float(np.hypot(*(b - a)))
        if length < 4:
            continue
        n = max(1, int(math.ceil(length / piece_px)))
        scale = int(round(min(hi, max(lo, 100 * length / n / unit_px))))
        rot = int(round(along(*(b - a)))) % 360
        for m in range(n):
            c = a + (b - a) * (m + 0.5) / n
            out.append([kind, int(round(c[0])), int(round(c[1])), scale, rot] +
                       ([] if variant is None else [variant]))
    return out


def edge_line(s0, s1, off):
    """La ligne à `off` px de l'axe du tracé (positif : à gauche de son sens, vers
    l'intérieur de la boucle), de s0 à s1 px le long (px de carte, un point tous les
    ~40 px)"""
    xy = track_line()
    s = _along(xy)
    way = np.gradient(xy, axis=0)
    way /= np.hypot(*way.T)[:, None]
    left = np.stack([way[:, 1], -way[:, 0]], 1)
    keep = (s >= s0) & (s <= s1)
    line = (xy + left * off)[keep]
    a = _along(line)
    n = max(2, int(math.ceil(a[-1] / 40)) + 1)
    t = np.linspace(0, a[-1], n)
    return np.stack([np.interp(t, a, line[:, 0]), np.interp(t, a, line[:, 1])], 1)


def barriers(prop_types):
    """Ce qui ferme les raccourcis et les chutes : des racines lumineuses le long du
    bord intérieur du tracé (la ligne droite du sud après les tribunes, le virage du
    sud-est jusqu'au tremplin ; le toboggan au-dessus de la falaise ; la rampe ; le
    côté ouest jusqu'au virage du sud-ouest, entre le tronc et le pont)"""
    champi = prop_types.index("champiprop")
    off = HALF + 6
    f0, f1 = flight_span()
    stretches = [
        # (de la sortie du premier tronc au tremplin)
        (s_at(LOGS[0][0][0] + LOG_HALF, SOUTH_V) + 14, f0 - 30),
        # (de l'atterrissage à la rampe : le bord du plateau)
        (f1 + 60, s_at(WEST_U, RAMP_V[1]) + 20),
        # (le côté ouest : du bas de la rampe au second tronc, du tronc au pont, du
        # pont au virage du sud-ouest)
        (s_at(WEST_U, LOGS[1][0][1] + LOG_HALF) + 14,
         s_at(WEST_U, BRIDGE[0][1] - BRIDGE_HALF) - 10),
        (s_at(WEST_U, BRIDGE[0][1] + BRIDGE_HALF) + 10, s_at(300, SOUTH_V)),
    ]
    out = []
    for s0, s1 in stretches:
        if s1 - s0 < 30:
            continue
        out += _line_pieces(champi, ROOTS, edge_line(s0, s1, off), ROOTS_PX,
                            40 * UNIT, 70, 140)
    return out


def pieces(prop_types):
    """Les troncs creux, le pont de bois, le tremplin et les grands chapeaux, l'arche
    de branches : [type, x, y, échelle, rotation, variante]"""
    champi = prop_types.index("champiprop")
    out = []
    for (u, v), way in LOGS + [BRIDGE]:
        kind = BRIDGE_DECK if (u, v) == BRIDGE[0] else LOG
        out.append([champi, *P(u, v), 100, 0 if way == "u" else 90, kind])
    out.append([champi, *P(*PAD), 100, 0, PAD_CAP])
    for (u, v), scale in zip(CAPS, CAP_SCALES):
        out.append([champi, *P(u, v), scale, 0, BOUNCE_CAP])
    # (l'arche sur la ligne de départ : son axe x en travers de la piste)
    out.append([champi, *P(START_U, SOUTH_V), 100, 90, ARCH])
    return [[p[0], int(round(p[1])), int(round(p[2])), *p[3:]] for p in out]


def _clear_of_track(x, y, room):
    """Le point (px de carte) à plus de `room` px de l'axe du tracé"""
    xy = track_line()
    return float(np.min(np.hypot(xy[:, 0] - x, xy[:, 1] - y))) > room


def decor(prop_types, rng):
    """Le décor du domaine : tribunes, drapeaux, lanternes, arbres géants et leurs
    champignons-étagères, souches, champignons lumineux, roseaux, lucioles, la
    cascade, des rochers"""
    out = []

    def add(kind, variant, u, v, scale, rot):
        x, y = X0 + u, Y0 + v
        if isinstance(rot, tuple):
            rot = facing(*rot)
        out.append([prop_types.index(kind), int(round(x)), int(round(y)), int(scale),
                    int(round(rot)) % 360] + ([] if variant is None else [variant]))

    # --- Le départ : les tribunes de part et d'autre de la ligne droite, les drapeaux
    add("tinastand", 1, START_U + 20, SOUTH_V - 104, 100, 0)
    add("tinastand", 4, START_U - 40, SOUTH_V + 90, 80, 180)
    add("tinastand", 4, START_U + 90, SOUTH_V + 90, 80, 180)
    add("tinaprop", 4, START_U - 120, SOUTH_V - 56, 100, 0)
    add("tinaprop", 4, START_U - 120, SOUTH_V + 56, 100, 0)
    # --- Les lanternes : le long des bords extérieurs, sur des crosses de bois
    xy = track_line()
    s = _along(xy)
    total = float(s[-1])
    f0, f1 = flight_span()
    way = np.gradient(xy, axis=0)
    way /= np.hypot(*way.T)[:, None]
    right = np.stack([-way[:, 1], way[:, 0]], 1)
    for at in np.arange(60.0, total, 150.0):
        if f0 - 20 < at < f1 + 20:
            continue
        k = int(np.searchsorted(s, at))
        p = xy[k] + right[k] * (HALF + 12)
        u, v = p[0] - X0, p[1] - Y0
        if not (20 < u < 1180 and 20 < v < 1180):
            continue
        if any(abs(u - lu) < LOG_HALF + 12 and abs(v - lv) < 50 for (lu, lv), w in LOGS
               if w == "u") or any(abs(v - lv) < LOG_HALF + 12 and abs(u - lu) < 50
                                   for (lu, lv), w in LOGS + [BRIDGE] if w == "v"):
            continue
        if abs(u - START_U) < 150 and abs(v - SOUTH_V) < 120:
            continue
        add("champiprop", LANTERN, u, v, 100, (-right[k][0], -right[k][1]))
    # --- Les arbres géants aux bords du domaine, leurs champignons-étagères
    trees = [(60, 70), (1150, 40), (1150, 640), (1160, 1150), (40, 1160),
             (620, 1170), (40, 420), (880, 1160)]
    for u, v in trees:
        add("champiprop", TREE, u, v, 100 + int(rng.integers(-10, 15)),
            int(rng.integers(0, 360)))
    # (les champignons-étagères sur la falaise du plateau, face au sud ; sur des
    # souches dans la forêt)
    for u in (470, 560, 640, 730, 810):
        add("champiprop", SHELF, u, 308, 100 + int(rng.integers(-15, 20)), 0)
    for u, v in ((900, 356), (960, 352), (300, 296)):
        add("champiprop", SHELF, u, v, 100, 0)
    for u, v in ((80, 620), (90, 980), (1120, 900), (1110, 420), (680, 1150),
                 (300, 1150)):
        add("champiprop", STUMP, u, v, 100 + int(rng.integers(-10, 20)),
            int(rng.integers(0, 360)))
    # --- La cascade (du bord du plateau dans la mare), les roseaux lumineux autour
    add("champiprop", FALL, FALL_U, 302, 100, 0)
    pu, pv, pr, _ = POND
    for k in range(10):
        a = 2 * math.pi * k / 10 + 0.3
        add("glowreed", None, pu + math.cos(a) * (pr + 6), pv + math.sin(a) * (pr + 4),
            90 + int(rng.integers(0, 30)), int(rng.integers(0, 360)))
    # --- Les champignons lumineux : géants dans le pré du milieu et aux bords, grands,
    # petits et touffes partout hors de la piste
    hues = (TINT_CYAN, TINT_VIOLET, TINT_PINK, TINT_GREEN, TINT_YELLOW)
    giants = [(560, 520), (700, 680), (520, 820), (820, 520), (300, 640),
              (780, 880), (1160, 300), (60, 300), (430, 940), (1150, 1000)]
    for k, (u, v) in enumerate(giants):
        if _clear_of_track(X0 + u, Y0 + v, HALF + 30):
            add("glowgiant", None, u, v, 90 + int(rng.integers(0, 50)),
                int(rng.integers(0, 360)))
            out[-1].append(hues[k % len(hues)])
    for kind, count, room, s0, s1 in (("glowtall", 34, HALF + 18, 80, 130),
                                      ("glowshroom", 70, HALF + 10, 70, 140),
                                      ("glowcluster", 90, HALF + 8, 70, 130)):
        placed = 0
        tries = 0
        while placed < count and tries < count * 20:
            tries += 1
            u, v = rng.uniform(20, 1180), rng.uniform(20, 1180)
            if not _clear_of_track(X0 + u, Y0 + v, room):
                continue
            if np.hypot(u - pu, v - pv) < pr + 4:
                continue
            if abs(u - START_U) < 170 and abs(v - SOUTH_V) < 140:
                continue
            if np.hypot(u - FALL_U, v - 300) < 50:
                continue
            if abs(v - 300) < 18 and 330 < u < 880:
                continue
            add(kind, None, u, v, int(rng.integers(s0, s1)), int(rng.integers(0, 360)))
            out[-1].append(int(hues[int(rng.integers(0, len(hues)))]))
            placed += 1
    # --- Les lucioles : au-dessus du pré, de la mare, du ruisseau, du toboggan
    flies = [(380, 420), (520, 600), (700, 760), (300, 760), (860, 700), (620, 420),
             (120, 860), (950, 380), (800, 260), (520, 250), (240, 420), (980, 940),
             (420, 1120), (80, 140), (1120, 160)]
    for u, v in flies:
        add("champiprop", FIREFLIES, u, v, 100, int(rng.integers(0, 360)))
    # --- Des rochers moussus
    for u, v in ((440, 480), (300, 520), (950, 820), (620, 940), (1170, 760),
                 (30, 760), (200, 1150)):
        if _clear_of_track(X0 + u, Y0 + v, HALF + 16):
            add("rock", None, u, v, 100 + int(rng.integers(0, 40)),
                int(rng.integers(0, 360)))
    return out


def build(fin, hq, attrs, biomes, props, prop_types, names, roads, cell, height_unit,
          seed=SEED):
    """Le domaine, son tracé, ses rebonds, son toboggan et son décor sur l'île exportée
    (en dernier). Renvoie un dict : hq, attrs, biomes, props, ways ([(points px,
    demi-largeur, style)]), map (le tracé pour la carte), door (l'allée), site, halls,
    hidden (la ligne droite de départ : une route large cachée), changed"""
    from road_surface import even_roads
    from scipy.spatial import cKDTree
    h = hq * height_unit
    attrs = attrs.copy()
    biomes = biomes.copy()
    way, changed = lay_ground(h, attrs, biomes, cell, names, roads)
    flag_track(attrs, cell)
    tree = cKDTree(way)
    kept, gone = [], []
    for p in props:
        x, y = p[1], p[2]
        if _distance_to_box(np.array(x), np.array(y)) < CLEAR or \
                tree.query((x, y))[0] < WAY_HALF + 16:
            gone.append(p)
            continue
        kept.append(p)
    props = kept
    # (leur lumière retirée de la carte des lueurs de la forêt)
    unlight(fin, gone, prop_types, cell)
    even_roads(h, attrs, cell, [way.tolist()], [WAY_HALF], ["road"], props, prop_types)
    rng = np.random.default_rng(seed + 1)
    props = props + pieces(prop_types) + barriers(prop_types) + decor(prop_types, rng)
    fin["h"] = np.where(np.isfinite(h), fin["h"] + (h - hq * height_unit), fin["h"]) \
        if fin["h"].shape == h.shape else fin["h"]
    inside = _box_mask(h.shape, cell) & (biomes == names.index("mushroom"))
    fin["biome"] = np.where(inside, biomes, fin["biome"]).astype(fin["biome"].dtype)
    fin["attrs"] = attrs
    water, deck = register_water(fin, attrs, h, names, cell)
    # (rien dans l'eau que la cascade et les lucioles)
    champ = prop_types.index("champiprop")
    wet = np.zeros(len(props), bool)
    for n, p in enumerate(props):
        j, i = int(round(p[2] / cell)), int(round(p[1] / cell))
        if 0 <= j < water.shape[0] and 0 <= i < water.shape[1] and water[j, i]:
            wet[n] = not (p[0] == champ and len(p) > 5 and p[5] & (FALL | FIREFLIES))
    props = [p for n, p in enumerate(props) if not wet[n]]
    hq = np.round(h / height_unit).astype(np.int16)
    line = track_line()
    ways = [([[round(float(a), 1), round(float(b), 1)] for a, b in way], WAY_HALF,
             "road")]
    print("champignons: domaine (%d, %d)-(%d, %d) à %.0f px, %d décors retirés, tracé "
          "%.0f px (rebonds %.0f..%.0f, toboggan %.0f..%.0f), %d pièces" % (
              X0, Y0, X1, Y1, BASE, len(gone), _along(line)[-1], *flight_span(),
              *slide_span(), len(props) - len(kept)))
    return {"hq": hq, "attrs": attrs, "biomes": biomes, "props": props, "ways": ways,
            "map": [[[round(float(a), 1), round(float(b), 1)] for a, b in line]],
            "door": ways[0][0], "site": site(), "changed": changed,
            "halls": halls(), "hidden": [start_straight()],
            "water": water, "deck": deck}


def start_straight():
    """La ligne droite du départ, du virage du sud-ouest à celui du sud-est (px de
    carte, un point tous les 16 px) : une route large dont le ruban n'est pas dessiné
    (l'enseigne de la course la prend pour sa route : hub-markers.ts)"""
    pts = centre_line([P(WEST_U + 130, SOUTH_V), P(EAST_U - 130, SOUTH_V)])
    return [[round(float(a), 1), round(float(b), 1)] for a, b in pts]


def length(pts):
    """La longueur d'une ligne brisée (px)"""
    return round(float(_along(np.asarray(pts, float))[-1]) + 1.0, 1)


def halls():
    """Les troncs creux (island.json `halls` : x0, y0, x1, y1 : pas de pluie dedans)"""
    out = []
    for (u, v), way in LOGS:
        hu, hv = (LOG_HALF, LOG_ROOM) if way == "u" else (LOG_ROOM, LOG_HALF)
        out.append([int(X0 + u - hu), int(Y0 + v - hv), int(X0 + u + hu),
                    int(Y0 + v + hv)])
    return out


# ---- La lumière de la forêt retirée sous le domaine ----

#: island1_map.py GLOW_RULES (puissance, étalement en cases) et GLOW_TINTS, GLOW_MAX,
#: GLOW_EXPOSURE : la lumière d'un champignon de la forêt
GLOW_POWER = {"glowgiant": (1.0, 8.0), "glowtall": (0.45, 4.5),
              "glowshroom": (0.2, 2.5), "glowcluster": (0.14, 2.0)}
GLOW_TINTS = [(200, 255, 58), (57, 255, 122), (46, 230, 214), (155, 92, 255),
              (255, 79, 216), (255, 138, 42), (255, 225, 74)]
GLOW_MAX = 0.55
GLOW_EXPOSURE = 1.6


def unlight(fin, gone, prop_types, cell):
    """Les champignons retirés n'éclairent plus le sol la nuit : leur part ôtée de la
    carte des lueurs de la forêt (fin["glow_layers"][0], posée par place_glow_forest :
    light = GLOW_MAX (1 - exp(-somme x GLOW_EXPOSURE)), la somme retrouvée, la part
    de chacun (sa gaussienne, comme celle de island1_map) retirée)"""
    layers = fin.get("glow_layers")
    if not layers or layers[0][0] is None:
        return
    light, (i0, j0, w, hh) = layers[0]
    kinds = {prop_types.index(k): v for k, v in GLOW_POWER.items()}
    spots = [p for p in gone if p[0] in kinds and len(p) > 5]
    if not spots:
        return
    total = -np.log(np.clip(1 - light / GLOW_MAX, 1e-9, 1)) / GLOW_EXPOSURE
    tints = (np.array(GLOW_TINTS, float) / 255) ** 2.2
    jj, ii = np.mgrid[0:hh, 0:w]
    for p in spots:
        power, spread = kinds[p[0]]
        ci, cj = int(round(p[1] / cell)) - i0, int(round(p[2] / cell)) - j0
        reach = int(math.ceil(4 * spread))
        a0, a1 = max(0, cj - reach), min(hh, cj + reach + 1)
        b0, b1 = max(0, ci - reach), min(w, ci + reach + 1)
        if a0 >= a1 or b0 >= b1:
            continue
        d2 = (jj[a0:a1, b0:b1] - cj) ** 2 + (ii[a0:a1, b0:b1] - ci) ** 2
        splash = np.exp(-d2 / (2 * spread * spread)) * power * p[3] / 100
        total[a0:a1, b0:b1] -= splash[..., None] * tints[p[5] % len(tints)]
    total = np.maximum(total, 0)
    out = GLOW_MAX * (1 - np.exp(-total * GLOW_EXPOSURE))
    # (rien ne change à plus de 4 étalements d'un champignon retiré)
    layers[0] = (np.where(np.abs(out - light) < 1e-6, light, out), layers[0][1])


# ---- Le sol peint (un décalque) ----

#: Le décalque : TEXELS x TEXELS texels de TEXEL px (le domaine et un peu autour)
TEXELS = 512
TEXEL = 2.5
#: Les couleurs : le sol de la forêt (mousse bleutée, ses taches), la piste (terre
#: battue claire, son bord sombre), le bois dans les troncs, l'eau lumineuse (son
#: milieu, ses bords, l'écume), la mare et le ruisseau, les racines lumineuses du
#: sol, la ligne de départ et la grille
FLOOR = (52, 62, 84)
FLOOR_MOSS = (46, 82, 76)
FLOOR_DARK = (40, 46, 66)
PATH = (178, 146, 104)
PATH_EDGE = (120, 96, 72)
PATH_WORN = (196, 166, 120)
WOOD = (98, 66, 42)
WATER = (64, 214, 214)
WATER_EDGE = (30, 128, 156)
FOAM = (206, 252, 244)
POND_DEEP = (26, 104, 140)
ROOT_GLOW = (110, 240, 255)
CHEQUER = 4.0
GRID_BOX = (11.0, 10.0, 10.0, 2.0)
PAINT = (240, 236, 226)


def decals():
    """Le sol du domaine peint : [(image RGBA, entrée du décalque)]"""
    from PIL import Image
    from scipy.spatial import cKDTree
    res = TEXELS
    side = res * TEXEL
    x0 = (X0 + X1) / 2 - side / 2
    y0 = (Y0 + Y1) / 2 - side / 2
    rng = np.random.default_rng(SEED + 7)
    X, Y = np.meshgrid(x0 + (np.arange(res) + 0.5) * TEXEL,
                       y0 + (np.arange(res) + 0.5) * TEXEL)
    U, V = X - X0, Y - Y0
    noise = rng.uniform(-1, 1, (res, res)).astype(np.float32)

    def col(c):
        return np.array(c, np.float32)

    from scipy import ndimage
    blotch = ndimage.gaussian_filter(rng.uniform(0, 1, (res, res)), 6)
    blotch = (blotch - blotch.min()) / (np.ptp(blotch) + 1e-9)
    rgb = np.where((blotch > 0.62)[..., None], col(FLOOR_MOSS),
                   np.where((blotch < 0.3)[..., None], col(FLOOR_DARK), col(FLOOR)))
    # (les racines lumineuses du sol : des veines qui partent des arbres géants et du
    # pré, une marche au hasard qui se divise)
    veins = np.zeros((res, res), bool)
    for u, v in ((60, 70), (40, 420), (40, 1160), (560, 520), (700, 680), (300, 640)):
        for _ in range(4):
            px, py = u, v
            a = rng.uniform(0, 2 * math.pi)
            for _step in range(70):
                a += rng.uniform(-0.5, 0.5)
                px += math.cos(a) * 4
                py += math.sin(a) * 4
                i = int((X0 + px - x0) / TEXEL)
                j = int((Y0 + py - y0) / TEXEL)
                if 0 <= i < res and 0 <= j < res:
                    veins[j, i] = True
    veins = ndimage.binary_dilation(veins, iterations=1)
    rgb = np.where(veins[..., None], col(ROOT_GLOW) * 0.8, rgb)
    # (la mare et le ruisseau, le bassin de l'ouest)
    pu, pv, pr, _ = POND
    r = np.hypot(U - pu, V - pv)
    cd, _ = _polyline_distance(CREEK, U, V)
    qu, qv, qr = POOL
    wet = (r < pr) | (cd < CREEK_HALF) | (np.hypot(U - qu, V - qv) < qr)
    depth = np.clip(1 - np.minimum(r / pr, cd / CREEK_HALF), 0, 1)
    water = col(WATER_EDGE) + (col(POND_DEEP) - col(WATER_EDGE)) * depth[..., None]
    rim = wet & ~ndimage.binary_erosion(wet, iterations=2)
    rgb = np.where(wet[..., None], np.where(rim[..., None], col(WATER), water), rgb)
    # (la piste : la terre battue, son bord ; le bois dans les troncs et sur le pont ;
    # l'eau lumineuse du toboggan)
    line = track_line()
    s_line = _along(line)
    f0, f1 = flight_span()
    t0, t1 = slide_span()
    keep = (s_line < f0 - 4) | (s_line > f1 + 4)
    dense, ds = [], []
    for a, b, sa, sb, ka, kb in zip(line[:-1], line[1:], s_line[:-1], s_line[1:],
                                    keep[:-1], keep[1:]):
        if ka and kb:
            dense.append(np.linspace(a, b, 5)[:-1])
            ds.append(np.linspace(sa, sb, 5)[:-1])
    dense, ds = np.vstack(dense), np.concatenate(ds)
    dist, k = cKDTree(dense).query(np.stack([X.ravel(), Y.ravel()], 1))
    dist, at = dist.reshape(res, res), ds[k].reshape(res, res)
    on = dist <= HALF
    edge = on & (dist > HALF - 4)
    worn = (np.abs(dist - 14) < 5) & on
    path = np.where(edge[..., None], col(PATH_EDGE),
                    np.where(worn[..., None], col(PATH_WORN), col(PATH)))
    rgb = np.where(on[..., None], path, rgb)
    slide = on & (at >= t0) & (at <= t1)
    centre = np.clip(1 - dist / HALF, 0, 1)
    flow = col(WATER_EDGE) + (col(WATER) - col(WATER_EDGE)) * (centre ** 0.6)[..., None]
    streak = (np.mod(at + 7 * np.sin(dist * 0.35), 26) < 3) & (dist < HALF - 8)
    flow = np.where(streak[..., None], col(FOAM), flow)
    rgb = np.where(slide[..., None], flow, rgb)
    # (de l'eau qui quitte le toboggan vers la cascade, au bord du plateau)
    spill = (np.abs(U - FALL_U) < 22) & (V > 200) & (V < 304)
    rgb = np.where(spill[..., None], np.where((np.mod(V, 14) < 2)[..., None], col(FOAM),
                                              col(WATER)), rgb)
    for (u, v), way in LOGS + [BRIDGE]:
        du, dv = (LOG_HALF, LOG_ROOM) if way == "u" else (LOG_ROOM, LOG_HALF)
        if (u, v) == BRIDGE[0]:
            du, dv = (BRIDGE_HALF, HALF) if way == "u" else (HALF, BRIDGE_HALF)
        inside = (np.abs(U - u) <= du) & (np.abs(V - v) <= dv)
        plank = np.mod((V if way == "v" else U), 7) < 1.2
        rgb = np.where(inside[..., None], np.where(plank[..., None], col(WOOD) * 0.8,
                                                   col(WOOD)), rgb)
    # (la ligne de départ et la grille)
    lx, ly = start_line()
    across = Y - ly
    start = (np.abs(X - lx) <= CHEQUER) & (np.abs(across) <= HALF - 2)
    cheq = ((np.floor((X - lx + CHEQUER) / CHEQUER) + np.floor((across + 400) / CHEQUER))
            % 2) > 0
    rgb = np.where(start[..., None], np.where(cheq[..., None], 236.0, 28.0), rgb)
    half, ahead, back, wide = GRID_BOX
    for bx, by in grid_places():
        m = np.abs(Y - by) <= half
        front = m & (X <= bx + ahead) & (X > bx + ahead - wide)
        sides = m & (np.abs(Y - by) > half - wide) & (X <= bx + ahead) & \
            (X > bx + ahead - back)
        rgb = np.where((front | sides)[..., None], col(PAINT), rgb)
    rgb = rgb * (1 + 0.04 * noise)[..., None]
    inside = (U >= -20) & (U <= X1 - X0 + 20) & (V >= -20) & (V <= Y1 - Y0 + 20)
    img = np.dstack([np.clip(np.round(rgb), 0, 255),
                     np.where(inside, 255, 0)]).astype(np.uint8)
    return [(Image.fromarray(img), {
        "x": int(round(x0)), "y": int(round(y0)), "size": int(round(side)),
        "fade": 16, "bare": True, "smooth": True, "crisp": True})]


# ---- Les rebonds guidés et le courant du toboggan (features.json) ----

#: Le courant : des cases de CURRENT_CELL px dont le milieu est sur le toboggan (à
#: moins de HALF de son axe), chacune poussant le long de l'eau, CURRENT_BOOST de la
#: vitesse de pointe du kart (world/belts.ts beltPush)
CURRENT_CELL = 24
CURRENT_BOOST = 0.32


def heights_at(base):
    """La hauteur du sol à (x, y) px de l'île exportée"""
    from check_island import height_at, load
    info, heights, _, _, _ = load(base)

    def at(x, y):
        return round(float(height_at(heights, info["cell"], x, y)), 1)
    return at


def bouncers(ground):
    """Les rebonds guidés : le tremplin (au sol), les deux chapeaux (atteints en l'air
    seulement), chacun son arc vers le suivant ; le dernier pose le kart sur le
    plateau. `ground(x, y)` : la hauteur du sol exporté"""
    champ = [P(*PAD)] + [P(*c) for c in CAPS]
    land = P(*LANDING)
    # (le haut d'un chapeau : hub-props.ts CHAMPI.cap.top unités x 1,5 x son échelle)
    tops = [ground(*champ[0]) + CAP_PAD_TOP] + [
        ground(*c) + CAP_TOP * UNIT * scale / 100 for c, scale in zip(champ[1:],
                                                                      CAP_SCALES)]
    ends = champ[1:] + [land]
    zs = tops[1:] + [ground(*land)]
    out = []
    for k, ((x, y), z) in enumerate(zip(champ, tops)):
        tx, ty = ends[k]
        out.append({"x": round(x, 1), "y": round(y, 1), "z": round(z, 1),
                    "r": PAD_R if k == 0 else CAP_R, "ground": k == 0,
                    "to": [round(tx, 1), round(ty, 1), round(zs[k], 1)],
                    "peak": ARC_PEAK[k], "time": ARC_TIME[k],
                    "next": k + 1 if k + 1 < len(champ) else -1,
                    "steer": STEER})
    return out


#: Le haut du tremplin au-dessus du sol (px), celui d'un grand chapeau (unités de
#: modèle : hub-props.ts CHAMPI.cap.top), le rayon de son haut (px)
CAP_PAD_TOP = 2.0
CAP_TOP = 40.0
CAP_R = 40.0


def current():
    """Les cases du courant du toboggan (CircuitConveyor : x, y, width, height, dx,
    dy, boost)"""
    xy = track_line()
    s = _along(xy)
    t0, t1 = slide_span()
    way = np.gradient(xy, axis=0)
    way /= np.hypot(*way.T)[:, None]
    keep = (s >= t0) & (s <= t1)
    from scipy.spatial import cKDTree
    tree = cKDTree(xy[keep])
    dirs = way[keep]
    c = CURRENT_CELL
    xs = np.arange(math.floor(X0 / c) * c, X1, c)
    ys = np.arange(math.floor(Y0 / c) * c, Y1, c)
    out = []
    for y in ys:
        for x in xs:
            d, k = tree.query((x + c / 2, y + c / 2))
            if d > HALF:
                continue
            dx, dy = dirs[k]
            out.append({"x": int(x), "y": int(y), "width": c, "height": c,
                        "dx": round(float(dx), 3), "dy": round(float(dy), 3),
                        "boost": CURRENT_BOOST})
    return out


def group(base):
    """features.json's group of the mushroom forest (circuit_features.write_features
    `more`) : le courant du toboggan, les rebonds guidés"""
    return {"id": ID, "name": NAME, "box": [int(X0), int(Y0), int(X1), int(Y1)],
            "traps": [], "conveyors": current(), "bouncers": bouncers(
                heights_at(base))}


def group_from(heights, cell):
    """Le même, des hauteurs de l'export en cours (island1_map.py)"""
    from check_island import height_at

    def at(x, y):
        return round(float(height_at(heights, cell, x, y)), 1)
    return {"id": ID, "name": NAME, "box": [int(X0), int(Y0), int(X1), int(Y1)],
            "traps": [], "conveyors": current(), "bouncers": bouncers(at)}


# ---- La course (races.json) ----

MUSIC = "assets/m4a/pixel-speedster.m4a"
MUSIC_VOLUME = 0.5
#: Le pas de la ligne (px) ; la ligne à cette distance du bord au moins (px) ; dans un
#: virage (BEND, BEND_NEAR) pas plus de OUTSIDE px à l'extérieur de l'axe ; la marge
#: d'un point (px) ; sa dérive au plus d'un pas au suivant (px) (lava_race.py) ; avant
#: le tremplin (PAD_LEAD px) et pendant les rebonds, sur l'axe (PAD_ROOM px au plus)
STEP = 6.0
EDGE = 22.0
BEND = 500.0
BEND_NEAR = 60.0
OUTSIDE = 4.0
MARGIN = 6.0
EASE = 1.5
PAD_LEAD = 140.0
PAD_ROOM = 4.0
#: Les points de passage (px le long de l'axe depuis la ligne de départ ; la ligne de
#: départ la dernière, ajoutée) : aucun pendant les rebonds ; la ligne au-delà du bord
#: (px) ; le dôme : le domaine moins DOME_IN px
PAST = 10.0
DOME_IN = 6.0
#: Les rangées de boîtes (px le long) ; BOXES par rangée, SPACING px
BOXES = 4
SPACING = 9.0
#: Le mini-plan : un point à plus de OVER_RISE px au-dessus d'un autre à OVER_NEAR px
OVER_RISE = 40.0
OVER_NEAR = 40.0


def marks():
    """Les points de passage (px le long de l'axe) : la ligne droite du sud après le
    tronc, le virage du sud-est, après l'atterrissage, le haut de la rampe, son bas, le
    second tronc, le pont ; aucun dans le courant du toboggan (sa poussée ne passe pas
    les points de passage : hub.service.ts featuresHost `push`)"""
    f0, f1 = flight_span()
    return [s_at(860, SOUTH_V), s_at(1000, 1000), f1 + 70,
            s_at(WEST_U, 300), s_at(WEST_U, 450), s_at(WEST_U, 760),
            s_at(WEST_U, 960)]


def box_rows():
    """Les rangées de boîtes (px le long) : la ligne droite du sud après le tronc, le
    plateau avant le toboggan, le bas de la rampe, avant le virage du sud-ouest"""
    return [s_at(820, SOUTH_V), s_at(EAST_U, 880), s_at(880, 130),
            s_at(WEST_U, 545), s_at(WEST_U, 900)]


def axis(base):
    """L'axe du tracé depuis la ligne de départ, un tour : un dict `xy`, `z`, `half`,
    `s` (px le long), `info`, `start`"""
    from check_island import height_at, load
    info, heights, _, _, _ = load(base)
    cell = info["cell"]
    xy = track_line()
    z = np.array([height_at(heights, cell, x, y) for x, y in xy])
    s = _along(xy)
    return {"xy": xy, "z": z, "half": np.full(len(xy), HALF), "s": s, "info": info,
            "start": start_line()}


def racing_line(base):
    """La ligne de course (K1999, gorge_race.py racing_offsets) : un dict `line` (un
    point tous les STEP px environ depuis la ligne de départ), `at` (px le long de
    l'axe), `off` (px en travers), `length`, et ceux de l'axe"""
    from gorge_race import SPACINGS, _curvature, racing_offsets
    ax = axis(base)
    total = ax["s"][-1]
    n = int(round(total / STEP / SPACINGS[0])) * SPACINGS[0]
    at = (np.arange(n) + 0.5) * total / n
    centre = np.stack([np.interp(at, ax["s"], ax["xy"][:, 0]),
                       np.interp(at, ax["s"], ax["xy"][:, 1])], 1)
    k = np.clip(np.searchsorted(ax["s"], at, side="right") - 1, 0, len(ax["s"]) - 2)
    half = ax["half"][k + 1]
    way = np.roll(centre, -1, axis=0) - np.roll(centre, 1, axis=0)
    way /= np.hypot(*way.T)[:, None]
    normal = np.stack([-way[:, 1], way[:, 0]], 1)
    limit = half - EDGE
    low, high = -limit, limit.copy()
    span = 4
    bend = _curvature(np.roll(centre, span, axis=0), centre,
                      np.roll(centre, -span, axis=0))
    turn = np.where(np.abs(bend) > 1 / BEND, np.sign(bend), 0)
    reach = int(round(BEND_NEAR / (total / n)))
    for j in range(1, reach + 1):
        for moved in (np.roll(turn, j), np.roll(turn, -j)):
            turn = np.where((turn == 0) & (np.abs(bend) <= 1 / BEND), moved, turn)
    high = np.where(turn < 0, np.minimum(high, OUTSIDE), high)
    low = np.where(turn > 0, np.maximum(low, -OUTSIDE), low)
    # (avant le tremplin et pendant les rebonds : sur l'axe)
    f0, f1 = flight_span()
    pad = (at >= f0 - PAD_LEAD) & (at <= f1 + 20)
    high = np.where(pad, np.minimum(high, PAD_ROOM), high)
    low = np.where(pad, np.maximum(low, -PAD_ROOM), low)
    # (dans les troncs : le sol libre plus étroit)
    for (u, v), w in LOGS:
        s0 = s_at(u - (LOG_HALF if w == "u" else 0), v - (LOG_HALF if w == "v" else 0))
        s1 = s_at(u + (LOG_HALF if w == "u" else 0), v + (LOG_HALF if w == "v" else 0))
        inlog = (at >= min(s0, s1) - 30) & (at <= max(s0, s1) + 30)
        room = LOG_ROOM - EDGE + 4
        high = np.where(inlog, np.minimum(high, room), high)
        low = np.where(inlog, np.maximum(low, -room), low)
    low, high = np.maximum(low, -limit), np.minimum(high, limit)
    high = np.maximum(high, low)
    for _ in range(2):
        for j in range(1, 2 * n):
            i, h = j % n, (j - 1) % n
            high[i] = max(low[i], min(high[i], high[h] + EASE))
            low[i] = min(high[i], max(low[i], low[h] - EASE))
        for j in range(2 * n - 1, 0, -1):
            i, h = (j - 1) % n, j % n
            high[i] = max(low[i], min(high[i], high[h] + EASE))
            low[i] = min(high[i], max(low[i], low[h] - EASE))
    d = racing_offsets(centre, normal, low, high, np.zeros(2))
    line = centre + d[:, None] * normal
    loop = np.vstack([line, line[:1]])
    arc = _along(loop)
    m = int(round(arc[-1] / STEP))
    t = np.arange(m) * arc[-1] / m
    s_loop = np.concatenate([at, [at[0] + total]])
    return {**ax,
            "line": np.stack([np.interp(t, arc, loop[:, 0]),
                              np.interp(t, arc, loop[:, 1])], 1),
            "at": np.interp(t, arc, s_loop),
            "off": np.interp(t, arc, np.concatenate([d, d[:1]])),
            "length": float(arc[-1])}


def dome():
    """Le dôme : le domaine (il ferme la forêt pendant la course ; l'allée dehors)"""
    x0, y0, x1, y1 = X0 + DOME_IN, Y0 + DOME_IN, X1 - DOME_IN, Y1 - DOME_IN
    return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]


_CACHE = {}

# (le tracé au sol hors des rebonds, sans tronçon au-dessus d'un autre : l'entrée
# écrite sans les hauteurs, la course prend le sol de l'île, comme la Soirée de Gala)
FLAT_KEYS = ("levels", "heights", "boxLevels", "over")


def race_data(base):
    """L'entrée de races.json de la course (px de l'île), sans les hauteurs"""
    entry = race_full(base)
    return {k: v for k, v in entry.items() if k not in FLAT_KEYS}


def race_full(base):
    """L'entrée de la course avec ses hauteurs (pour `check`)"""
    from gorge_race import _cross
    key = os.path.getmtime(os.path.join(base, "island.json"))
    if _CACHE.get("key") == (base, key):
        return json.loads(_CACHE["entry"])
    r = racing_line(base)
    line, at = r["line"], r["at"]
    count = len(line)
    k = np.clip(np.searchsorted(r["s"], at, side="right") - 1, 0, len(r["s"]) - 2)
    half = r["half"][k + 1]
    z = np.interp(at, r["s"], r["z"])
    axis_xy = np.stack([np.interp(at, r["s"], r["xy"][:, 0]),
                        np.interp(at, r["s"], r["xy"][:, 1])], 1)
    room = half - np.abs(r["off"]) - MARGIN

    def way_at(i):
        w = axis_xy[min(i + 1, count - 1)] - axis_xy[max(i - 1, 0)]
        return w / np.hypot(*w)

    def gate(i):
        w = way_at(i)
        nrm = np.array([-w[1], w[0]]) * (half[i] + PAST)
        mid = axis_xy[i] + w * STEP / 2
        return [round(float(v), 1) for v in (*(mid - nrm), *(mid + nrm))]

    def index_past(g, after):
        for i in range(max(after, 1), count):
            if _cross(line[i - 1], line[i], g[:2], g[2:]):
                return i
        raise AssertionError("the line misses a checkpoint: %s" % (g,))

    gates, idx, levels = [], [], []
    for s_mark in marks():
        i = int(np.argmin(np.abs(at - s_mark)))
        g = gate(i)
        i = index_past(g, idx[-1] if idx else 0)
        gates.append(g)
        idx.append(i)
        levels.append(round(float(z[i]), 1))
    sx, sy = r["start"]
    h0 = HALF + PAST
    gates.append([sx, sy - h0, sx, sy + h0])
    idx.append(0)
    levels.append(round(float(z[0]), 1))
    boxes, box_levels = [], []
    for s_row in box_rows():
        i = int(np.argmin(np.abs(at - s_row)))
        w = way_at(i)
        nrm = np.array([-w[1], w[0]])
        spacing = min(SPACING, 2 * max(0.0, room[i]) / (BOXES - 1))
        for b in range(BOXES):
            p = line[i] + nrm * (b - (BOXES - 1) / 2) * spacing
            boxes.append([round(float(p[0]), 1), round(float(p[1]), 1)])
            box_levels.append(round(float(z[i]), 1))
    outline = dome()
    xs, ys = [p[0] for p in outline], [p[1] for p in outline]
    entry = {
        "id": ID, "name": NAME,
        # (la place de la pole GRID_FIRST px derrière la ligne, plein est :
        # hub-race-data.ts direction 90)
        "start": {"x": sx - GRID_FIRST, "y": sy, "direction": 90},
        "grid": [[round(float(x), 1), round(float(y), 1)] for x, y in grid_places()],
        "checkpoints": gates, "gates": gates, "levels": levels,
        "line": [round(float(v), 1) for v in line.ravel()],
        "clearance": [round(float(v), 1) for v in room],
        "heights": [round(float(v), 1) for v in z],
        "checkpointIndexes": idx,
        "boxes": boxes, "boxLevels": box_levels,
        "music": MUSIC, "musicVolume": MUSIC_VOLUME,
        "dome": [v for p in outline for v in p],
        "box": [math.floor(min(xs)), math.floor(min(ys)),
                math.ceil(max(xs)), math.ceil(max(ys))],
        "over": [],
    }
    _CACHE["key"] = (base, key)
    _CACHE["entry"] = json.dumps(entry)
    _CACHE["offsets"] = (float(np.abs(r["off"]).max()), r["length"],
                         float(r["s"][-1]))
    return entry


#: check : la ligne à DOME_ROOM px du dôme au moins ; le niveau d'un point de passage
#: à GATE_LEVELS px de celui de sa ligne
DOME_ROOM = 40.0
GATE_LEVELS = 30.0


def check(base):
    """check_island.py's (circuit_races.py `check`) : l'entrée écrite (races.json) est
    celle d'aujourd'hui et elle tient, les rebonds et le courant de features.json
    sont ceux d'aujourd'hui : (problèmes, compte rendu)"""
    from circuit_races import inside
    from gorge_race import _cross
    problems = []
    try:
        entry = race_full(base)
    except AssertionError as error:
        return ["%s: %s" % (ID, error)], "not made"
    path = os.path.join(base, "races.json")
    written = next((g for g in json.load(open(path)).get("circuits", [])
                    if g["id"] == ID), None) if os.path.exists(path) else None
    if written is None:
        problems.append("%s: not in races.json (run tools/hub/circuit_races.py)" % ID)
    elif written != json.loads(json.dumps(race_data(base))):
        problems.append("%s: races.json out of date (run tools/hub/circuit_races.py)"
                        % ID)
    line = np.array(entry["line"]).reshape(-1, 2)
    n = len(line)
    steps = np.hypot(*(np.roll(line, -1, axis=0) - line).T)
    if steps.max() > STEP + 1.5:
        problems.append("%s: a step of its line of %.1f px" % (ID, steps.max()))
    idx = entry["checkpointIndexes"]
    if idx[-1] != 0 or any(b <= a for a, b in zip(idx[:-2], idx[1:-1])):
        problems.append("%s: its checkpoints' indexes not in lap order" % ID)
    for k, (g, m) in enumerate(zip(entry["checkpoints"], idx)):
        if not _cross(line[m - 1], line[m], g[:2], g[2:]):
            problems.append("%s: checkpoint %d not crossed at its index" % (ID, k))
        for i in range(1, n):
            if abs(i - m) > 30 and n - abs(i - m) > 30 and \
                    _cross(line[i - 1], line[i], g[:2], g[2:]):
                problems.append("%s: gate %d crossed again at the line's point %d"
                                % (ID, k, i))
                break
    # (aucun point de passage pendant les rebonds : la ligne du tremplin à
    # l'atterrissage dans un seul tronçon)
    f0, f1 = flight_span()
    r = racing_line(base)
    for k, m in enumerate(idx[:-1]):
        if f0 - 10 <= r["at"][m] <= f1 + 10:
            problems.append("%s: checkpoint %d under the bounces" % (ID, k))
    outline = [tuple(p) for p in np.array(entry["dome"]).reshape(-1, 2)]
    x0, y0 = np.min(outline, axis=0)
    x1, y1 = np.max(outline, axis=0)
    tight = [p for p in line if min(p[0] - x0, x1 - p[0], p[1] - y0, y1 - p[1]) <
             DOME_ROOM]
    if tight:
        problems.append("%s: %d points of its line out of its dome or against it" % (
            ID, len(tight)))
    for x, y in entry["grid"] + entry["boxes"]:
        if not inside(outline, x, y):
            problems.append("%s: a grid's place or an item box out of its dome" % ID)
            break
    if len(entry["boxes"]) != len(box_rows()) * BOXES:
        problems.append("%s: %d item boxes" % (ID, len(entry["boxes"])))
    if inside(outline, DOOR[0] - 20, DOOR[1]):
        problems.append("%s: its drive inside its dome" % ID)
    # (features.json : les rebonds et le courant d'aujourd'hui)
    feats = os.path.join(base, "features.json")
    mine = next((g for g in json.load(open(feats)).get("circuits", [])
                 if g["id"] == ID), None) if os.path.exists(feats) else None
    want = json.loads(json.dumps(group(base)))
    if mine is None:
        problems.append("%s: not in features.json" % ID)
    elif mine != want:
        problems.append("%s: features.json out of date (its bounces or its current)"
                        % ID)
    # (chaque arc finit où le suivant commence ; le dernier sur la piste)
    hops = want["bouncers"]
    for k, hop in enumerate(hops):
        nxt = hops[hop["next"]] if hop["next"] >= 0 else None
        if nxt and math.hypot(hop["to"][0] - nxt["x"], hop["to"][1] - nxt["y"]) > 1:
            problems.append("%s: bounce %d does not reach the next" % (ID, k))
    off, length, total = _CACHE["offsets"]
    report = "%s: %d line points (%.0f px, the axis %.0f; up to %.0f px off it), %d " \
        "checkpoints, %d item boxes, %d bounces, %d current cells" % (
            ID, n, length, total, off, len(idx), len(entry["boxes"]), len(hops),
            len(want["conveyors"]))
    return problems, report


def view(base, out):
    """La ligne sur le domaine (ses points de passage, boîtes, rebonds, courant)"""
    from PIL import Image, ImageDraw
    entry = race_full(base)
    r = racing_line(base)
    scale = 0.6
    image = Image.new("RGB", (int((X1 - X0) * scale), int((Y1 - Y0) * scale)),
                      (24, 26, 30))
    draw = ImageDraw.Draw(image)

    def at(p):
        return ((p[0] - X0) * scale, (p[1] - Y0) * scale)

    for c in current():
        draw.rectangle([at((c["x"], c["y"])), at((c["x"] + c["width"],
                                                  c["y"] + c["height"]))],
                       outline=(40, 120, 140))
    xy = r["xy"]
    way = np.gradient(xy, axis=0)
    way /= np.maximum(np.hypot(*way.T), 1e-9)[:, None]
    nrm = np.stack([-way[:, 1], way[:, 0]], 1)
    for side in (-1, 1):
        edge = xy + side * nrm * r["half"][:, None]
        for a, b in zip(edge[:-1], edge[1:]):
            draw.line([at(a), at(b)], fill=(120, 120, 130))
    line = np.array(entry["line"]).reshape(-1, 2)
    for a, b in zip(line[:-1], line[1:]):
        draw.line([at(a), at(b)], fill=(255, 210, 60), width=2)
    for g in entry["checkpoints"]:
        draw.line([at(g[:2]), at(g[2:])], fill=(90, 220, 255), width=2)
    for x, y in entry["boxes"]:
        draw.rectangle([at((x - 3, y - 3)), at((x + 3, y + 3))], fill=(255, 90, 160))
    for hop in bouncers(lambda x, y: 0.0):
        draw.ellipse([at((hop["x"] - hop["r"], hop["y"] - hop["r"])),
                      at((hop["x"] + hop["r"], hop["y"] + hop["r"]))],
                     outline=(255, 120, 255), width=2)
        draw.line([at((hop["x"], hop["y"])), at(hop["to"][:2])], fill=(255, 120, 255))
    image.save(out)


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    view_out = None
    if "--view" in sys.argv:
        view_out = sys.argv[sys.argv.index("--view") + 1]
        args = [a for a in args if a != view_out]
    base = args[0] if args else os.path.join(HERE, "..", "..", "src", "assets", "hub",
                                             "island1")
    found, told = check(base)
    print(told)
    for p in found:
        print("  ! " + p)
    if view_out:
        view(base, view_out)


# ---- La lumière la nuit (la carte des lueurs de l'île) ----

#: Les lumières du domaine : (couleur, force avant l'exposition, étalement en cases) ;
#: le long du toboggan, de la mare et du ruisseau, un point tous les WATER_STEP px ;
#: la boîte de GLOW_PAD cases autour
LIGHTS = {("champiprop", LANTERN): ((255, 206, 120), 1.1, 1.8),
          ("champiprop", PAD_CAP): ((255, 90, 220), 1.6, 3.0),
          ("champiprop", BOUNCE_CAP): ((190, 110, 255), 1.6, 4.0),
          ("champiprop", FIREFLIES): ((220, 255, 120), 0.5, 1.6),
          ("champiprop", FALL): ((90, 240, 240), 1.4, 3.0),
          ("champiprop", ARCH): ((255, 200, 130), 1.2, 2.4)}
WATER_LIGHT = ((70, 230, 230), 0.55, 1.6)
#: Le toboggan un peu plus vif que la mare et le ruisseau (son eau lumineuse)
SLIDE_LIGHT = ((80, 240, 240), 0.75, 1.8)
WATER_STEP = 32.0
GLOW_PAD = 4


def light(props, prop_types, cell, exposure, strongest):
    """La lumière que l'eau lumineuse, les lanternes, les champignons tremplins, les
    lucioles et les champignons lumineux du domaine répandent la nuit, et sa boîte"""
    from neon_rooftop import splash_light
    kinds = {(prop_types.index(t), bit): v for (t, bit), v in LIGHTS.items()}
    glow = {prop_types.index(k): v for k, v in GLOW_POWER.items()}
    spots = []
    for p in props:
        if _distance_to_box(np.array(p[1]), np.array(p[2])) > 0:
            continue
        if len(p) > 5 and (p[0], p[5]) in kinds:
            colour, power, spread = kinds[(p[0], p[5])]
            spots.append((p[1], p[2], colour, power, spread))
        elif p[0] in glow and len(p) > 5:
            power, spread = glow[p[0]]
            spots.append((p[1], p[2], GLOW_TINTS[p[5] % len(GLOW_TINTS)],
                          power * p[3] / 100, min(spread, 5.0)))
    # (l'eau : le toboggan, la mare, le ruisseau)
    xy = track_line()
    s = _along(xy)
    t0, t1 = slide_span()
    colour, power, spread = SLIDE_LIGHT
    for at in np.arange(t0, t1, WATER_STEP):
        k = int(np.searchsorted(s, at))
        spots.append((xy[k][0], xy[k][1], colour, power, spread))
    colour, power, spread = WATER_LIGHT
    creek = np.asarray(CREEK, float)
    a = _along(creek)
    for at in np.arange(0, a[-1], WATER_STEP):
        u = float(np.interp(at, a, creek[:, 0]))
        v = float(np.interp(at, a, creek[:, 1]))
        spots.append((X0 + u, Y0 + v, colour, power * 0.7, spread))
    pu, pv, pr, _ = POND
    spots.append((X0 + pu, Y0 + pv, colour, power * 2, pr / cell))
    return splash_light(spots, cell, exposure, strongest, GLOW_PAD)


def lay_light(fin, layer):
    """La lumière du domaine (`light`) posée sur la carte des lueurs : la carte de l'île
    garde, là où deux lumières se recouvrent, la PREMIÈRE qui brille (island1_map.py
    glow_atlas) ; celle de la forêt (fin["glow_layers"][0]) recouvre le nord du
    domaine, même affaiblie par `unlight` : l'eau, les lanternes et les tremplins n'y
    éclairaient pas (le toboggan terne la nuit). Là où le domaine éclaire, sa lumière
    est ajoutée à celle de la forêt (les sommes avant l'exposition), puis la couche du
    domaine ajoutée pour le reste"""
    layers = fin["glow_layers"]
    light, (i0, j0, w, h) = layer
    if light is None:
        return
    if layers and layers[0][0] is not None:
        base, (a0, b0, aw, ah) = layers[0]
        x0, x1 = max(i0, a0), min(i0 + w, a0 + aw)
        y0, y1 = max(j0, b0), min(j0 + h, b0 + ah)
        if x0 < x1 and y0 < y1:
            mine = light[y0 - j0:y1 - j0, x0 - i0:x1 - i0]
            theirs = base[y0 - b0:y1 - b0, x0 - a0:x1 - a0]

            def total(part):
                return -np.log(np.clip(1 - part / GLOW_MAX, 1e-9, 1)) / GLOW_EXPOSURE
            both = GLOW_MAX * (1 - np.exp(-(total(mine) + total(theirs)) * GLOW_EXPOSURE))
            lit = mine.any(axis=2)
            base = base.copy()
            base[y0 - b0:y1 - b0, x0 - a0:x1 - a0] = np.where(lit[..., None], both, theirs)
            layers[0] = (base, layers[0][1])
    layers.append(layer)
