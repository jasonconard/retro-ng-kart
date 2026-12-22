"""
La Mine de cristaux (« Mine de cristaux », id `crystal-mine`) : le cinquième circuit
INTÉGRÉ À L'ÎLE, le premier SOUS TERRE (cadrage du joueur, docs/nuit/backlog.md
section 4.5 ; son illustration docs/nuit/circuits-references/mine-cristaux.png). Un
NOUVEAU circuit : il n'y avait pas de carte à part de ce nom.

- **La caverne** (`BOX`, 1 200 x 1 200 px) sous une MONTAGNE de roche sombre dans le
  DÉSERT DE CRISTAUX (crystal_waste.py, sa partie nord-est, au nord-est du Colosse
  d'Oum-Dhiba ; d'abord creusée sous le désert de sable, x 17 380..18 580, y 13 650..
  14 850, déplacée le 2026-12-22 : le circuit translaté tel quel, l'ancien site rendu
  au sable) : la carte des hauteurs n'a qu'une hauteur par point
  (pas de surplomb), la caverne est donc un CREUX au sol plat à FLOOR px, bordé de
  parois presque droites (WALL px de large) ; autour et au-dessus, une MONTAGNE
  ROCHEUSE (mine_massif.py) : ses flancs en falaises et contreforts dans le terrain,
  son SOMMET et la VOÛTE de la caverne (éboulis, cristaux), deux modèles `mineprop`
  d'un seul tenant. Dedans : une MESA (plateforme entre
  falaises, FLOOR + MESA_TOP px) au nord-est, des PILIERS de roche du sol au plafond,
  une RIVIÈRE souterraine turquoise (de l'eau : son lit sous le sol, sa teinte à elle,
  island.json `waterTints`).
- **L'entrée** : une allée depuis la route, un PORTIQUE DE BOIS au pied de la butte,
  puis une tranchée dont la rampe plonge (rails décoratifs) jusqu'au sol de la
  caverne par sa paroi sud ; l'accès est LIBRE hors course, le dôme (la caverne) ferme
  la tranchée pendant la course.
- **Le tracé** : une boucle fermée, en grande partie sur des TABLIERS DE PLANCHES sur
  tréteaux (decks.py, style `mine` : planches, rails décoratifs, garde-corps,
  lanternes) : la ligne droite du départ au sol (planches peintes, tribunes, arche de
  bois), le grand tablier des montagnes russes (au-dessus de la rivière, un virage
  relevé, une bosse et un creux où le kart décolle un peu, la rivière encore, un
  second virage relevé) jusqu'à la mesa, la mesa (au sol), la RAMPE DE SAUT au-dessus
  du gouffre, la réception, la SPIRALE qui descend (decks.py `minehelix`, en bois), le
  tablier de l'ouest (une bosse, un virage relevé) et retour à la ligne droite.
- **La course** (`race_data`, races.json : circuit_races.py `island_only`) : faite de
  l'île exportée comme celle de l'usine (sa ligne K1999, ses points de passage, ses
  boîtes, ses hauteurs, son dôme : la caverne) ; une chute = retour au dernier point
  sûr (`falls`).

Tout est fait EN DERNIER de l'export (`build`, après la Forêt des Champignons) : rien
d'autre ne bouge que la butte, son allée et les décors retirés dessous. Le site de la
course est AJOUTÉ à island.json (`site`), son arche dessinée par le circuit (`ownArch`).

Ses nombres au hasard : SEED + 10000.

usage : .venv/bin/python tools/hub/crystal_mine.py [dossier de l'île] [--view out.png]
"""

import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from decks import centre_line, helix_line  # noqa: E402
import mine_massif  # noqa: E402

SEED = 1987 + 10000
ID = "crystal-mine"
NAME = "Mine de cristaux"
A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 0x10, 0x20, 0x40, 0x80
#: Les bits du niveau des hauts-fonds (0 : profond .. 3 : le bord) ; la rivière
A_WADE = 0x0c
WADE_RIVER = 0x08
#: Un px de carte par unité de modèle à l'échelle 100 (island1_map.py HUB_PROP_SCALE)
UNIT = 1.5

#: La caverne (px de carte : x0, y0, x1, y1) : dans le désert de cristaux, entre le
#: Colosse d'Oum-Dhiba (au sud-ouest de l'entrée, ~390 px du bord de la caverne), la
#: jungle au nord et la côte est (~370 px de la mer au plus près) ; ses coins au même
#: endroit des cases de 16 px qu'à sa première place (x0 = 4, y0 = 2 modulo 16) : le
#: sol, les tabliers et la course tombent sur les cases comme avant, au point près
BOX = (26004.0, 13794.0, 27204.0, 14994.0)
X0, Y0, X1, Y1 = BOX
SIDE_U, SIDE_V = X1 - X0, Y1 - Y0
#: Son sol (px : au-dessus de la mer, 0), le haut des piliers (dans la voûte), la
#: largeur des parois (px) ; la montagne au plus loin de la caverne (mine_massif.py) ;
#: la marge autour d'elle où les décors de l'île sont retirés (px)
FLOOR = 8.0
LID = mine_massif.DARK + 6.0
WALL = mine_massif.WALL
OUTER = mine_massif.FOOT[1]
CLEAR = 24.0
#: Les lueurs de l'île s'éteignent de GLOW_NEAR à GLOW_FAR px de la caverne
GLOW_NEAR, GLOW_FAR = 96.0, 296.0


def P(u, v, r=None):
    """Un point de la caverne (u vers l'est, v vers le sud, px depuis son coin
    nord-ouest) en px de carte, son rayon d'arrondi"""
    return (X0 + u, Y0 + v) + ((float(r),) if r else ())


#: Le tracé : sa demi-largeur (au moins 40 : 80 px de tablier), la ligne droite du
#: départ au sol (v, de u à u), la ligne de départ (u)
HALF = 44.0
SOUTH_V = 1060.0
START_U = 500.0
G1 = [P(320, SOUTH_V), P(720, SOUTH_V)]
#: La mesa du nord-est (plateforme entre falaises) : son contour (u, v), son haut
#: au-dessus du sol (px), la largeur de sa falaise (px) ; la partie au sol du tracé
#: dessus
#: (son bord nord à 10 px des pieds de la 2e rangée de dalles du plafond, v 152 : une
#: dalle posée sur la falaise prenait sa hauteur à mi-pente, et le jeu la posait au
#: pied, un trou dans le plafond)
MESA = [(600, 162), (900, 162), (900, 315), (600, 315)]
MESA_TOP = 100.0
MESA_CLIFF = 10.0
MESA_V = 230.0
G2 = [P(860, MESA_V), P(650, MESA_V)]
#: Le pied de la spirale, au sol (sous ses étages : ses colonnes s'écartent de la
#: route, decks.py COLUMN_TURN), jusqu'au tablier de l'ouest
WEST_U = 150.0
G3 = [P(WEST_U, 380.0), P(WEST_U + 42, 620.0)]
#: Le saut : la rampe (de la mesa au bord, son haut au-dessus du sol), le gouffre (u
#: du bord, u de la réception), la réception (jusqu'au haut de la spirale)
LIP_U = 540.0
CATCH_U = 505.0
LIP_TOP = MESA_TOP + 12.0
CATCH_TOP = MESA_TOP + 2.0
#: La spirale (son centre, son rayon, ses tours ; elle descend du haut de la mesa au
#: sol, son départ plein nord (270 degrés), dans le sens inverse des aiguilles d'une
#: montre vue de haut)
SPIRAL = (300.0, 380.0)
SPIRAL_R = 150.0
SPIRAL_TURNS = 1.25
#: Un virage relevé : son dévers (tan, le côté extérieur levé) ; les crêtes et les
#: creux du grand tablier arrondis sur EASE px seulement (le kart décolle un peu en
#: haut d'une bosse, à pleine vitesse : voulu)
BANK = 0.22
EASE = 16.0
#: Les rails décoratifs des tabliers : le milieu entre les deux files (px de l'axe)
TRACKS = 16.0


def deck_specs():
    """Les tabliers du tracé (decks.py DECKS), dans l'ordre du tour"""
    f = FLOOR
    return [
        # (le grand tablier des montagnes russes : de la ligne droite, au-dessus de la
        # rivière, le virage relevé du sud-est, la bosse, le creux, la rivière encore,
        # le virage relevé du nord-est, jusqu'au haut de la mesa)
        {"id": "mine-montagnes", "style": "mine", "half": HALF, "ease": EASE,
         "line": [P(720, SOUTH_V), P(1080, SOUTH_V, 150), P(1080, MESA_V, 140),
                  P(860, MESA_V)],
         "profile": [(0, "ground"), (20, "ground"), (300, f + 38), (446, f + 54),
                     (660, f + 84), (720, f + 86), (860, f + 66), (900, f + 66),
                     (1150, f + 100), (-30, "ground"), (-1, "ground")],
         "bank": [(0, 0.0), (180, 0.0), (250, -BANK), (410, -BANK), (480, 0.0),
                  (950, 0.0), (1020, -BANK), (1180, -BANK), (1240, 0.0)]},
        # (la rampe de saut, du haut de la mesa au bord du gouffre)
        {"id": "mine-saut", "style": "mine", "half": HALF,
         "line": [P(650, MESA_V), P(LIP_U, MESA_V)],
         "profile": [(0, "ground"), (16, "ground"), (-1, f + LIP_TOP)],
         "lip": "end", "land": "mine-reception"},
        # (la réception, jusqu'au haut de la spirale ; sans tréteau au-dessus des
        # étages bas de la spirale)
        {"id": "mine-reception", "style": "mine", "half": HALF,
         "line": [P(CATCH_U, MESA_V), P(SPIRAL[0], MESA_V)],
         "profile": [(0, f + CATCH_TOP), (-1, f + MESA_TOP)], "catch": "start",
         "bare": [(-150, 99999)]},
        # (la spirale qui descend au sol)
        {"id": "mine-spirale", "style": "minehelix", "half": HALF,
         "helix": {"centre": P(*SPIRAL), "radius": SPIRAL_R, "from": 270.0,
                   "turns": SPIRAL_TURNS, "way": -1},
         "profile": [(0, f + MESA_TOP), (60, f + MESA_TOP), (-40, "ground"),
                     (-1, "ground")]},
        # (le tablier de l'ouest : une bosse, le virage relevé du sud-ouest, jusqu'à la
        # ligne droite)
        {"id": "mine-ouest", "style": "mine", "half": HALF,
         "line": [P(WEST_U + 42, 620.0), P(WEST_U + 10, SOUTH_V, 150), P(320, SOUTH_V)],
         "profile": [(0, "ground"), (20, "ground"), (220, f + 26), (280, f + 26),
                     (-40, "ground"), (-1, "ground")],
         "bank": [(0, 0.0), (280, 0.0), (340, -BANK), (480, -BANK), (540, 0.0)]},
    ]


#: Les morceaux du tour dans son ordre : ("ground", points) ou ("deck", id) ou
#: ("flight", None) (le saut, du bord à la réception)
LAP = [("ground", "G1"), ("deck", "mine-montagnes"), ("ground", "G2"),
       ("deck", "mine-saut"), ("flight", None), ("deck", "mine-reception"),
       ("deck", "mine-spirale"), ("ground", "G3"), ("deck", "mine-ouest")]

#: La rivière souterraine (u, v : de la paroi est à la paroi sud, sous le grand
#: tablier deux fois), sa demi-largeur (px), son eau sous le sol (px)
RIVER = [(1240, 640), (1000, 640), (780, 600), (680, 720), (760, 880), (800, 1000),
         (800, 1240)]
RIVER_HALF = 30.0
RIVER_LOW = 3.0
#: Les piliers de roche du sol au plafond (u, v, rayon en haut, en bas px)
#: (loin des pieds des dalles du plafond, PILLAR_CLEAR px au-delà de leur pied : une
#: dalle posée sur le pied évasé d'un pilier, la carte des hauteurs l'y levait)
PILLARS = [(480, 720, 22, 40), (600, 480, 20, 36), (360, 840, 20, 34),
           (1110, 1110, 24, 46), (90, 90, 24, 46), (1110, 90, 22, 40)]
PILLAR_CLEAR = 32.0
#: L'entrée : la tranchée (u du milieu ; de v hors de la butte jusqu'à v dans la
#: caverne), sa demi-largeur au sol (px) ; le portique au pied de la butte (v)
DOOR_U = 200.0
TRENCH_HALF = 40.0
TRENCH_V = (1440.0, 1118.0)
#: Le coude de la tranchée sous la falaise : plein nord du portique jusqu'à TURN_V, puis
#: en biais vers le nord-est, jusqu'à END_U sur la ligne droite, juste derrière la grille :
#: l'arche du départ (START_U, SOUTH_V) est droit devant le kart dès la descente (retour
#: du joueur, 2026-12-22 : on arrivait sous le tablier de l'ouest, le départ hors de vue)
TURN_V, TURN_R, END_U = 1330.0, 190.0, 392.0
#: Le cadre de la bouche dans la paroi (v)
MOUTH_V = 1196.0
PORTAL_V = 1420.0
WAY_HALF = 26
#: L'allée avant la tranchée (px de carte, rayon d'arrondi) : du bout du sentier de la
#: Station orbitale (au sud, dans le sable), prolongé vers l'est, puis plein nord
#: jusqu'au portique (aucune route droit au sud du portique) ; None : de la route la
#: plus proche, tout droit
WAY_FROM = [(26064.0, 16368.0), (X0 + DOOR_U, 16368.0, 110.0)]
#: Le long de l'allée : le sol suivi (lissé sur WAY_SMOOTH points de 16 px) jusqu'à
#: DIVE px avant le bas de la tranchée, puis la descente (`ramp`) jusqu'au sol de la
#: caverne
WAY_SMOOTH = 8.0
DIVE = 680.0
#: La grille (race.service.ts getGrid : 8 places, deux colonnes, la pole au nord)
GRID_FIRST = 16.0
GRID_ROW = 20.0
GRID_OFFSET = 10.0
GRID_SIDE = 22.0


def _along(xy):
    return np.r_[0, np.cumsum(np.hypot(*np.diff(np.asarray(xy, float), axis=0).T))]


def start_line():
    """Le milieu de la ligne de départ (px de carte) ; la course part plein est"""
    return (X0 + START_U, Y0 + SOUTH_V)


def grid_places():
    """Les 8 places de la grille derrière la ligne (la pole au nord, à gauche)"""
    lx, ly = start_line()
    return [(lx - GRID_FIRST - (k // 2) * GRID_ROW - (k % 2) * GRID_OFFSET,
             ly + (-GRID_SIDE if k % 2 == 0 else GRID_SIDE)) for k in range(8)]


def site():
    """L'entrée island.json de la course : son enseigne sur la ligne de départ, son
    arche de bois dessinée par le circuit (`ownArch`) ; pas une destination des
    panneaux de l'île (`unsigned` : ajoutée après les sites de l'île, elle décalerait
    leurs numéros ; ses propres panneaux sont posés par `signs`)"""
    x, y = start_line()
    return {"id": ID, "name": NAME, "kind": "race", "x": int(x), "y": int(y),
            "h": FLOOR, "ownArch": True, "unsigned": True}


# ---- Le sol : la caverne, la butte, la mesa, les piliers, la rivière, l'entrée ----

def _distance_to_box(x, y):
    """La distance (px) d'un point au rectangle de la caverne (0 dedans)"""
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


def _polyline_distance(line, U, V):
    """La distance (px) à une ligne brisée (u, v)"""
    pts = np.asarray(line, float)
    best = np.full(np.shape(U), np.inf)
    for (ax, ay), (bx, by) in zip(pts[:-1], pts[1:]):
        dx, dy = bx - ax, by - ay
        t = np.clip(((U - ax) * dx + (V - ay) * dy) / (dx * dx + dy * dy), 0, 1)
        best = np.minimum(best, np.hypot(U - ax - t * dx, V - ay - t * dy))
    return best


def smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def floor_at(U, V):
    """Le sol de la caverne (px) : FLOOR, la mesa, les piliers (sans la rivière)"""
    z = np.full(np.shape(U), FLOOR)
    d = _polygon_distance(MESA, U, V)
    z = z + MESA_TOP * smooth(0.5 - d / MESA_CLIFF)
    for u, v, top, foot in PILLARS:
        r = np.hypot(U - u, V - v)
        # (un pilier : vertical sur sa hauteur, évasé en bas, son pied rond)
        k = smooth((foot - r) / (foot - top))
        z = np.maximum(z, FLOOR + (LID - FLOOR) * k)
    return z


def trench_line():
    """L'axe de la tranchée et de l'allée dedans (px de carte, du portique au sol de la
    caverne)"""
    return centre_line([P(DOOR_U, TRENCH_V[0])] + trench_end())


def trench_end():
    """La tranchée après le portique : son coude, son bout dans la caverne"""
    return [P(DOOR_U, TURN_V, TURN_R), P(END_U, TRENCH_V[1])]


def entrance_box():
    """L'entrée de island.json `siteBoxes` : la tranchée, du portique à la bouche, où le
    HUD dit « Mine de cristaux » (et non la plaine autour, « Plaine de Toumriat »)"""
    x, y = P(DOOR_U, TRENCH_V[0])
    x1, y0 = P(END_U, Y1 - Y0)
    return [int(x - 100), int(y0 - 20), int(x1), int(y + 60), "crystal-mine"]


def mouth():
    """Là où l'axe de la tranchée passe la paroi sud (u, v = MOUTH_V) et son sens"""
    dx, dy = END_U - DOOR_U, TRENCH_V[1] - TURN_V
    n = math.hypot(dx, dy)
    return DOOR_U + dx * (MOUTH_V - TURN_V) / dy, MOUTH_V, (dx / n, dy / n)


def way_line(roads):
    """L'allée de la route de l'île la plus proche jusqu'au portique de l'entrée, puis
    la tranchée jusqu'au sol de la caverne (px de carte, un point tous les 16 px au
    plus)"""
    door = P(DOOR_U, TRENCH_V[0])
    if WAY_FROM:
        return centre_line(list(WAY_FROM) + trench_end())
    best = None
    for pts in roads:
        p = np.asarray(pts, float)
        if len(p) < 2:
            continue
        d = np.hypot(p[:, 0] - door[0], p[:, 1] - door[1])
        k = int(np.argmin(d))
        if best is None or d[k] < best[0]:
            best = (d[k], p[k])
    # (sur la route, droit au sud du portique : l'allée tout droit, sans coude)
    start = tuple(best[1])
    for pts in roads:
        p = np.asarray(pts, float)
        for a, b in zip(p[:-1], p[1:]):
            if min(a[0], b[0]) <= door[0] <= max(a[0], b[0]) and a[0] != b[0] and \
                    abs(a[1] - door[1]) < best[0] + 200:
                t = (door[0] - a[0]) / (b[0] - a[0])
                y = a[1] + (b[1] - a[1]) * t
                if y > door[1] and math.hypot(0, y - door[1]) < best[0] + 60:
                    start = (door[0], round(float(y), 1))
    return centre_line([start, P(DOOR_U, TRENCH_V[1])])


def ramp(t, ease=0.12):
    """0 -> 1 le long de l'allée : une pente constante, adoucie au départ et à
    l'arrivée sur `ease` de sa longueur (sa pente la plus forte : la moyenne / (1 -
    ease))"""
    t = np.clip(t, 0.0, 1.0)
    k = 2 * ease * (1 - ease)
    return np.where(t < ease, t * t / k,
                    np.where(t > 1 - ease, 1 - (1 - t) ** 2 / k,
                             (t - ease / 2) / (1 - ease)))


def lay_ground(h, attrs, biomes, cell, names, roads):
    """La butte et sa caverne sur le terrain : le creux au sol plat (`floor_at`), ses
    parois, le rebord au haut de la butte, son flanc qui rejoint le désert ; la
    rivière (de l'eau RIVER_LOW px sous le sol) ; la tranchée de l'entrée et son allée
    depuis la route ; les biomes (la caverne et la butte : le désert de cristaux). Renvoie l'allée (route -> sol de la caverne) et les points changés"""
    from scipy import ndimage
    from scipy.spatial import cKDTree
    rows, cols = h.shape
    before = h.copy()
    box = _box_mask(h.shape, cell, OUTER + cell)
    jj, ii = np.nonzero(box)
    x, y = ii * float(cell), jj * float(cell)
    d = _distance_to_box(x, y)
    U, V = x - X0, y - Y0
    inside = d <= 0
    # (la caverne ; les parois ; la corniche et les falaises jusqu'au désert)
    massif = d < mine_massif.feet(U, V)[1]
    z = np.where(inside, floor_at(U, V), 0.0)
    wall = (d > 0) & (d <= WALL)
    z = np.where(wall, FLOOR + (mine_massif.ledge(U, V) - FLOOR) * smooth(d / WALL), z)
    z = np.where(d > WALL, mine_massif.flank(U, V, h[jj, ii]), z)
    # (l'entrée : la tranchée qui coupe le flanc, le rebord et la paroi, de la hauteur
    # du désert au portique jusqu'au sol de la caverne)
    # (un seul profil de la route au sol de la caverne : `ramp`)
    way = way_line(roads)
    ws = _along(way)
    wj = np.clip(np.round(way[:, 1] / cell).astype(int), 0, rows - 1)
    wi = np.clip(np.round(way[:, 0] / cell).astype(int), 0, cols - 1)
    ground = before[wj, wi]
    if WAY_FROM:
        # (le sol suivi, lissé, jusqu'au début de la descente ; puis la descente)
        ground = ndimage.gaussian_filter1d(ground, WAY_SMOOTH, mode="nearest")
        ground[0] = before[wj[0], wi[0]]
        s_dive = max(0.0, float(ws[-1]) - DIVE)
        z_dive = float(np.interp(s_dive, ws, ground))
        t = np.clip((ws - s_dive) / max(1e-9, ws[-1] - s_dive), 0, 1)
        way_z = np.where(ws < s_dive, ground, z_dive + (FLOOR - z_dive) * ramp(t))
    else:
        z_road = float(ground[0])
        way_z = z_road + (FLOOR - z_road) * ramp(ws / ws[-1])
    way_tree = cKDTree(way)

    def way_height(px, py):
        # (la hauteur d'un point : celle de l'allée au point le plus proche)
        _, at = way_tree.query(np.stack([np.ravel(px), np.ravel(py)], 1))
        return way_z[at].reshape(np.shape(px))
    tline = trench_line()
    dist, k = cKDTree(tline).query(np.stack([x, y], 1))
    prof_cells = way_height(x, y)
    beyond = (V < TRENCH_V[1]) & inside
    floor_cut = (dist < TRENCH_HALF) & ~beyond
    z = np.where(floor_cut, prof_cells, z)
    walls = (dist >= TRENCH_HALF) & (dist < TRENCH_HALF + 2 * cell) & ~beyond
    w = smooth((dist - TRENCH_HALF) / (2 * cell))
    z = np.where(walls, prof_cells + (z - prof_cells) * w, z)
    h[jj, ii] = z
    # (la rivière : de l'eau sous le sol, son lit sous l'eau)
    rd = _polyline_distance(RIVER, U, V)
    wet = inside & (rd <= RIVER_HALF) & (floor_at(U, V) <= FLOOR + 0.01)
    h[jj[wet], ii[wet]] = FLOOR - RIVER_LOW
    av = attrs[jj, ii]
    av[massif] &= ~np.uint8(A_WATER | A_LAVA | A_BRIDGE | A_ROAD | A_WADE)
    # (peu profonde : un kart tombé du tablier y roule, check_island.py : un cours
    # d'eau étroit n'est jamais profond)
    av[wet] |= np.uint8(A_WATER | WADE_RIVER)
    attrs[jj, ii] = av
    # (la pierre de la caverne jusqu'en haut des parois, sous les dalles du plafond)
    cave = inside | wall
    biomes[jj[cave], ii[cave]] = names.index("crystalwaste")
    # (la butte : la roche sombre du désert de cristaux, tout son flanc)
    butte = ~cave & massif
    biomes[jj[butte], ii[butte]] = names.index("crystalwaste")
    # L'allée : de la route au portique sur le même profil que la tranchée (déjà
    # creusée) ; le drapeau de route dessous
    portal = np.array(P(DOOR_U, TRENCH_V[0]))
    k_portal = int(np.argmin(np.hypot(way[:, 0] - portal[0], way[:, 1] - portal[1])))
    approach = way_height
    pts_y0, pts_y1 = way[:, 1].min() - 80, way[:, 1].max() + 80
    pts_x0, pts_x1 = way[:, 0].min() - 80, way[:, 0].max() + 80
    j0, j1 = int(pts_y0 // cell), int(pts_y1 // cell) + 1
    i0, i1 = int(pts_x0 // cell), int(pts_x1 // cell) + 1
    gj, gi = np.mgrid[max(0, j0):min(rows, j1), max(0, i0):min(cols, i1)]
    gx, gy = gi.ravel() * float(cell), gj.ravel() * float(cell)
    dist, k = cKDTree(way).query(np.stack([gx, gy], 1))
    out_box = _distance_to_box(gx, gy) > 0
    before_portal = k < k_portal
    flat = (dist < TRENCH_HALF) & before_portal & out_box
    blend = (dist >= TRENCH_HALF) & (dist < TRENCH_HALF + 38) & before_portal & out_box & \
        (_distance_to_box(gx, gy) > TRENCH_V[0] - (Y1 - Y0))
    hv = h[gj.ravel(), gi.ravel()]
    hv[flat] = approach(gx[flat], gy[flat])
    wb = smooth((dist[blend] - TRENCH_HALF) / 38.0)
    lane = approach(gx[blend], gy[blend])
    hv[blend] = lane + (hv[blend] - lane) * wb
    h[gj.ravel(), gi.ravel()] = hv
    road = (dist < WAY_HALF) & out_box
    av = attrs[gj.ravel(), gi.ravel()]
    av[road] |= np.uint8(A_ROAD)
    av[road] &= ~np.uint8(A_WATER)
    attrs[gj.ravel(), gi.ravel()] = av
    del ndimage
    changed = np.abs(h - before) > 0.05
    return way, changed


def under_massif(x, y, margin=0.0):
    """Un point (px de carte) dans la caverne ou sous la montagne, à `margin` px près"""
    d = float(_distance_to_box(np.array(x), np.array(y)))
    return d < OUTER + margin and \
        d < float(mine_massif.feet(np.array(x - X0), np.array(y - Y0))[1]) + margin


def track_points(decks):
    """La piste en points serrés (u, v, hauteur du tablier ou du sol, px) : la voûte
    reste au-dessus (mine_massif.py)"""
    out = [np.asarray(d["line"], float) - (X0, Y0, 0) for d in decks]
    for line in (centre_line(G1), centre_line(G2), centre_line(G3), trench_line()):
        u, v = line[:, 0] - X0, line[:, 1] - Y0
        out.append(np.c_[u, v, floor_at(u, v)])
    return np.vstack(out)


def flag_track(attrs, cell):
    """Le drapeau de route sous les parties au sol du tracé (la ligne droite du départ,
    la mesa) et dans la caverne au pied de la tranchée"""
    from scipy.spatial import cKDTree
    j0, j1 = int(Y0 // cell), int(Y1 // cell) + 1
    i0, i1 = int(X0 // cell), int(X1 // cell) + 1
    jj, ii = np.mgrid[j0:j1, i0:i1]
    pts = np.stack([ii.ravel() * float(cell), jj.ravel() * float(cell)], 1)
    dense = np.vstack([np.vstack([np.linspace(a, b, 9)[:-1] for a, b in
                                  zip(line[:-1], line[1:])])
                       for line in (centre_line(G1), centre_line(G2),
                                    centre_line(G3))])
    dist, _ = cKDTree(dense).query(pts)
    on = dist <= HALF
    attrs[jj.ravel()[on], ii.ravel()[on]] |= np.uint8(A_ROAD)


# ---- Les pièces : le plafond, le portique, l'arche, les grues, les lanternes ----

def facing(dx, dy):
    """Comme island1_map.facing : la rotation qui tourne l'avant d'un modèle vers
    (dx, dy) (degrés)"""
    return math.degrees(math.atan2(-dx, -dy)) % 360


def along(dx, dy):
    """La rotation qui couche l'axe x d'un modèle le long de (dx, dy) (degrés)"""
    return math.degrees(math.atan2(-dy, dx)) % 360


#: Les pièces de la mine (`mineprop`, hub-props.ts MINE : une variante chacune) ;
#: SUMMIT, VAULT : la montagne et la voûte de la caverne (mine_massif.py)
SUMMIT, PORTAL, ARCH, CRANE, LANTERN, STALAG, MOUTH, VAULT = \
    1, 4, 8, 16, 32, 64, 128, 256
#: Les couleurs des cristaux (hub-props.ts GLOW_TINTS : rouge, vert, bleu)
TINT_RED, TINT_GREEN, TINT_BLUE = 7, 1, 8
HUES = (TINT_RED, TINT_GREEN, TINT_BLUE)


def massif_pieces(prop_types):
    """La montagne et la voûte : une pièce chacune au milieu de la caverne, au sol"""
    mine = prop_types.index("mineprop")
    u, v = SIDE_U / 2, SIDE_V / 2
    assert abs(float(floor_at(np.array(u), np.array(v))) - FLOOR) < 0.01
    return [[mine, int(X0 + u), int(Y0 + v), 100, 0, bit] for bit in (SUMMIT, VAULT)]


def pieces(prop_types):
    """Le portique de l'entrée, le cadre de la bouche dans la paroi, l'arche de
    départ : [type, x, y, échelle, rotation, variante]"""
    mine = prop_types.index("mineprop")
    out = []
    px, py = P(DOOR_U, PORTAL_V)
    out.append([mine, int(px), int(py), 100, 0, PORTAL])
    mu, mv, heading = mouth()
    mx, my = P(mu, mv)
    out.append([mine, int(mx), int(my), 100, int(round(facing(*heading))) % 360, MOUTH])
    lx, ly = start_line()
    out.append([mine, int(lx), int(ly), 100, int(round(along(0, 1))), ARCH])
    return out


def decor(prop_types, rng, decks):
    """Le décor de la caverne : tribunes et drapeaux du départ, cristaux géants
    lumineux rouges, verts et bleus, wagonnets sur leurs rails, deux grues, lanternes,
    stalagmites, rochers sombres"""
    from scipy.spatial import cKDTree
    out = []
    taken = []

    def add(kind, variant, u, v, scale, rot):
        x, y = X0 + u, Y0 + v
        if isinstance(rot, tuple):
            rot = facing(*rot)
        out.append([prop_types.index(kind), int(round(x)), int(round(y)), int(scale),
                    int(round(rot)) % 360] + ([] if variant is None else [variant]))

    # (ce que les tabliers et le sol du tracé couvrent : rien n'y est posé)
    lines = [np.asarray(d["line"], float)[:, :2] for d in decks]
    lines += [centre_line(G1), centre_line(G2), centre_line(G3), trench_line()]
    track = cKDTree(np.vstack(lines))

    def clear(u, v, room):
        x, y = X0 + u, Y0 + v
        if track.query((x, y))[0] < HALF + 8 + room:
            return False
        if float(floor_at(np.array(u), np.array(v))) > FLOOR + 1:
            return False
        if np.min(_polyline_distance(RIVER, np.array([u]), np.array([v]))) < \
                RIVER_HALF + room:
            return False
        if any(math.hypot(u - a, v - b) < r + room for a, b, r in taken):
            return False
        return 30 < u < 1170 and 30 < v < 1170

    # --- Le départ : les tribunes de part et d'autre de la ligne droite, les drapeaux
    add("tinastand", 1, START_U + 20, SOUTH_V - 104, 100, 0)
    # (au sud, à l'est de la ligne : l'entrée débouche juste derrière la grille)
    add("tinastand", 4, START_U + 50, SOUTH_V + 92, 80, 180)
    add("tinastand", 4, START_U + 180, SOUTH_V + 92, 80, 180)
    add("tinaprop", 4, START_U - 120, SOUTH_V - 58, 100, 0)
    add("tinaprop", 4, START_U - 40, SOUTH_V + 58, 100, 0)
    taken += [(START_U + 20, SOUTH_V - 104, 70), (START_U + 115, SOUTH_V + 92, 90)]
    # --- Les cristaux géants : contre les parois, au pied de la mesa, au milieu de la
    # boucle ; leurs couleurs en alternance
    giants = [(60, 300), (60, 640), (70, 960), (300, 1150), (640, 1160), (1000, 1160),
              (1150, 860), (1150, 420), (1150, 220), (980, 60), (700, 60), (420, 60),
              (230, 60), (560, 840), (640, 640), (900, 720), (880, 420), (520, 380),
              (930, 1000), (470, 560), (980, 860), (220, 760)]
    k = 0
    for u, v in giants:
        if not clear(u, v, 22):
            continue
        add("crystal", None, u, v, int(rng.integers(220, 320)),
            int(rng.integers(0, 360)))
        out[-1].append(HUES[k % 3])
        taken.append((u, v, 30))
        k += 1
    # (des grappes moyennes et petites partout hors du tracé, en taches de couleur)
    placed = tries = 0
    while placed < 90 and tries < 3000:
        tries += 1
        u, v = rng.uniform(30, 1170), rng.uniform(30, 1170)
        if not clear(u, v, 6):
            continue
        hue = HUES[int((u // 300 + v // 300 * 2 + rng.integers(0, 2)) % 3)]
        add("crystal", None, u, v, int(rng.integers(60, 150)), int(rng.integers(0, 360)))
        out[-1].append(hue)
        taken.append((u, v, 10))
        placed += 1
    # (sur le haut de la mesa, au bord, hors du tracé)
    for u, v in ((620, 168), (880, 300), (620, 300), (760, 162)):
        add("crystal", None, u, v, 110, int(rng.integers(0, 360)))
        out[-1].append(HUES[int(u) % 3])
    # --- Les wagonnets : une voie au sol contre la paroi sud, à l'ouest de l'entrée (des rails, des wagons chargés de minerai lumineux)
    rail = [(50, 1160), (170, 1160)]
    for (a, b), (c, d) in zip(rail[:-1], rail[1:]):
        n = int(math.hypot(c - a, d - b) // 36)
        for m in range(n):
            u = a + (c - a) * (m + 0.5) / n
            v = b + (d - b) * (m + 0.5) / n
            add("minecart", 0 if m % 3 == 1 else 1, u, v, 100,
                int(round(facing(c - a, d - b))))
    for u, v, rot in ((620, 760, 30), (430, 660, 100), (1000, 300, 0), (240, 960, 60)):
        if clear(u, v, 8):
            add("minecart", 0, u, v, 100, rot)
            taken.append((u, v, 12))
    # --- Les grues de bois : au pied de la mesa et près de la rivière
    for u, v, rot in ((740, 380, 200), (1000, 520, 90), (300, 960, 30)):
        if clear(u, v, 20):
            add("mineprop", CRANE, u, v, 100, rot)
            taken.append((u, v, 34))
    # --- Les lanternes : contre les parois et au bord de la mesa
    for u, v in ((20, 200), (20, 520), (20, 840), (360, 20), (760, 20), (1180, 120),
                 (1180, 520), (1180, 980), (560, 1180), (900, 1180), (660, 330),
                 (840, 330)):
        rot = facing(600 - u, 600 - v)
        add("mineprop", LANTERN, u, v, 100, rot)
    # --- Les stalagmites et les rochers sombres
    for _ in range(40):
        u, v = rng.uniform(40, 1160), rng.uniform(40, 1160)
        if clear(u, v, 14):
            add("mineprop", STALAG, u, v, int(rng.integers(70, 130)),
                int(rng.integers(0, 360)))
            taken.append((u, v, 16))
    for _ in range(30):
        u, v = rng.uniform(40, 1160), rng.uniform(40, 1160)
        if clear(u, v, 10):
            add("rock", None, u, v, int(rng.integers(80, 150)), int(rng.integers(0, 360)))
            taken.append((u, v, 12))
    # --- Les éboulis tombés de la voûte : un gros bloc, des rochers autour
    heaps = 0
    for _ in range(600):
        u, v = rng.uniform(40, 1160), rng.uniform(40, 1160)
        if heaps >= 12:
            break
        if not clear(u, v, 30):
            continue
        add("boulder", None, u, v, int(rng.integers(110, 200)), int(rng.integers(0, 360)))
        for k in range(4):
            a = 2 * math.pi * k / 4 + rng.uniform(0, 1.2)
            add("rock", None, u + 24 * math.cos(a), v + 24 * math.sin(a),
                int(rng.integers(60, 130)), int(rng.integers(0, 360)))
        taken.append((u, v, 36))
        heaps += 1
    return out


def outcrops(prop_types, rng, way, h, cell):
    """Au pied de la montagne et sur ses replats : des blocs tombés des falaises, des
    cristaux, hors de l'allée, jamais accrochés à une paroi"""
    from scipy.spatial import cKDTree
    lane = cKDTree(way)
    out, taken, tries = [], [], 0
    while len(out) < 60 and tries < 20000:
        tries += 1
        u, v = rng.uniform(-OUTER, SIDE_U + OUTER, 2)
        d = float(mine_massif.outside(np.array(u), np.array(v)))
        rim, foot = (float(k) for k in mine_massif.feet(np.array(u), np.array(v)))
        x, y = X0 + u, Y0 + v
        if not (rim + 10 < d < foot + 16) or lane.query((x, y))[0] < 90 or \
                any(math.hypot(u - a, v - b) < 46 for a, b in taken):
            continue
        # (sur un replat : le sol à peu près plat sous toute la pièce)
        j, i = int(round(y / cell)), int(round(x / cell))
        if np.ptp(h[j - 1:j + 2, i - 1:i + 2]) > 22:
            continue
        taken.append((u, v))
        place = [int(round(x)), int(round(y))]
        if len(out) % 3 == 2:
            out.append([prop_types.index("crystal"), *place, int(rng.integers(120, 260)),
                        int(rng.integers(0, 360)), HUES[int(rng.integers(0, 3))]])
        else:
            out.append([prop_types.index("boulder"), *place, int(rng.integers(110, 260)),
                        int(rng.integers(0, 360))])
    return out


def dim_glow(layers, cell):
    """Les lumières de l'île déjà posées sur la butte (les cristaux du désert de
    cristaux retirés dessous) éteintes dans la caverne et sur le rebord, adoucies sur
    le flanc : la lumière de la caverne (`light`, posée après) y prend sa place
    (glow_atlas : la première lumière posée l'emporte là où elle brille)"""
    for n, (glow, box) in enumerate(layers):
        if glow is None:
            continue
        i0, j0, w, hgt = box
        jj, ii = np.mgrid[j0:j0 + hgt, i0:i0 + w]
        d = _distance_to_box(ii * float(cell), jj * float(cell))
        keep = smooth((d - GLOW_NEAR) / (GLOW_FAR - GLOW_NEAR))
        if keep.min() >= 1:
            continue
        layers[n] = (glow * keep[..., None], box)


def build(fin, hq, attrs, biomes, props, prop_types, names, roads, cell, height_unit,
          seed=SEED):
    """La butte, sa caverne, son tracé, ses tabliers et son décor sur l'île exportée
    (en dernier). Renvoie un dict : hq, attrs, biomes, props, ways ([(points px,
    demi-largeur, style)]), decks (island.json), map (le tracé pour la carte), door
    (l'allée), site, halls, hidden (la ligne droite de départ : une route large
    cachée), changed"""
    from decks import lay_decks
    from scipy.spatial import cKDTree
    h = hq * height_unit
    attrs = attrs.copy()
    biomes = biomes.copy()
    way, changed = lay_ground(h, attrs, biomes, cell, names, roads)
    flag_track(attrs, cell)
    dim_glow(fin.get("glow_layers", []), cell)
    tree = cKDTree(way)
    kept, gone = [], []
    for p in props:
        x, y = p[1], p[2]
        if under_massif(x, y, CLEAR) or \
                tree.query((x, y))[0] < WAY_HALF + 16:
            gone.append(p)
            continue
        kept.append(p)
    props = kept
    props, decks = lay_decks(props, prop_types, h, attrs, cell, seed, decks=deck_specs())
    rng = np.random.default_rng(seed + 1)
    props = props + massif_pieces(prop_types) + pieces(prop_types) + \
        decor(prop_types, rng, decks) + outcrops(prop_types, rng, way, h, cell)
    # (la montagne et la voûte au-dessus de la piste, écrites pour le moteur)
    shell = mine_massif.massif(track_points(decks), PILLARS)
    mine_massif.write(shell)
    _CACHE["vault"] = shell["crystals"]
    fin["h"] = np.where(np.isfinite(h), fin["h"] + (h - hq * height_unit), fin["h"]) \
        if fin["h"].shape == h.shape else fin["h"]
    mask = _box_mask(h.shape, cell, OUTER)
    fin["biome"] = np.where(mask, biomes, fin["biome"]).astype(fin["biome"].dtype)
    fin["attrs"] = attrs
    hq = np.round(h / height_unit).astype(np.int16)
    ways = [([[round(float(a), 1), round(float(b), 1)] for a, b in way], WAY_HALF,
             "road")]
    total = sum(_along(np.asarray(d["line"])[:, :2])[-1] for d in decks) + \
        sum(_along(centre_line(g))[-1] for g in (G1, G2, G3)) + (LIP_U - CATCH_U)
    print("mine: caverne (%d, %d)-(%d, %d) à %.0f px sous une butte à %.0f px, %d "
          "décors retirés, %d tabliers (%d piliers), tracé %.0f px" % (
              X0, Y0, X1, Y1, FLOOR, LID, len(gone), len(decks),
              sum(len(d["piers"]) for d in decks), total))
    lines = [[[round(float(a), 1), round(float(b), 1)] for a, b in np.asarray(d["line"])[:, :2]]
             for d in decks]
    lines += [[[round(float(a), 1), round(float(b), 1)] for a, b in centre_line(g)]
              for g in (G1, G2, G3)]
    return {"hq": hq, "attrs": attrs, "biomes": biomes, "props": props, "ways": ways,
            "decks": decks, "map": lines, "door": ways[0][0], "site": site(),
            "changed": changed, "halls": halls(), "hidden": [start_straight()],
            "tint": water_tint()}


def start_straight():
    """La ligne droite du départ (px de carte, un point tous les 16 px) : une route
    large dont le ruban n'est pas dessiné (l'enseigne de la course la prend pour sa
    route : hub-markers.ts)"""
    pts = centre_line(G1)
    return [[round(float(a), 1), round(float(b), 1)] for a, b in pts]


def length(pts):
    return float(_along(np.asarray(pts, float))[-1])


def halls():
    """Sous le plafond (island.json `halls` : pas de pluie, pas de caméra de cinéma) :
    la caverne"""
    return [[int(X0), int(Y0), int(X1), int(Y1)]]


def caves():
    """La caverne sous terre (island.json `caves` : hub-lamps.ts l'assombrit, le soleil
    n'y entre pas, ses lanternes l'éclairent) : sa boîte, son sol, le dessous de son
    plafond (px)"""
    # (ses parois aussi, sous les dalles du plafond : la boîte élargie de WALL px et du
    # bord doux de l'ombre, hub-lamps.ts UNDER_SOFT ; le rebord au soleil, plus haut)
    m = WALL + CAVE_SOFT
    return [[int(X0 - m), int(Y0 - m), int(X1 + m), int(Y1 + m), FLOOR,
             mine_massif.DARK]]


#: px : le bord doux de l'ombre d'une caverne (hub-lamps.ts UNDER_SOFT)
CAVE_SOFT = 24


#: La teinte de la rivière (island.json `waterTints` : turquoise, lumineuse)
TINT = (64, 222, 214)


def water_tint():
    return {"x": int(X0), "y": int(Y0), "width": int(X1 - X0), "height": int(Y1 - Y0),
            "color": list(TINT), "glow": True}


# ---- Le sol peint (un décalque) ----

#: Le décalque : TEXELS x TEXELS texels de TEXEL px (la caverne et un peu autour)
TEXELS = 512
TEXEL = 2.5
#: Les couleurs : la roche sombre du sol, ses veines de cristal, les planches (la
#: plateforme du départ, le haut de la mesa), les rails, la ligne et la grille
FLOOR_ROCK = (104, 94, 120)
FLOOR_DARK = (80, 72, 96)
FLOOR_LIGHT = (132, 120, 148)
VEINS = [(230, 70, 80), (70, 220, 120), (70, 140, 255)]
PLANK = (122, 86, 54)
PLANK_DARK = (92, 62, 38)
PLANK_EDGE = (70, 48, 30)
RAIL = (58, 56, 60)
CHEQUER = 4.0
GRID_BOX = (11.0, 10.0, 10.0, 2.0)
PAINT = (240, 236, 226)


def decals():
    """Le sol de la caverne peint : [(image RGBA, entrée du décalque)]"""
    from PIL import Image
    from scipy import ndimage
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

    blotch = ndimage.gaussian_filter(rng.uniform(0, 1, (res, res)), 5)
    blotch = (blotch - blotch.min()) / (np.ptp(blotch) + 1e-9)
    rgb = np.where((blotch > 0.64)[..., None], col(FLOOR_LIGHT),
                   np.where((blotch < 0.32)[..., None], col(FLOOR_DARK), col(FLOOR_ROCK)))
    # (des veines de cristal dans la roche : une marche au hasard depuis les géants)
    for k, (u, v) in enumerate(((60, 300), (640, 640), (900, 720), (560, 840),
                                 (300, 1150), (1150, 420), (420, 60), (980, 860))):
        veins = np.zeros((res, res), bool)
        for _ in range(3):
            px, py = u, v
            a = rng.uniform(0, 2 * math.pi)
            for _step in range(60):
                a += rng.uniform(-0.6, 0.6)
                px += math.cos(a) * 4
                py += math.sin(a) * 4
                i = int((X0 + px - x0) / TEXEL)
                j = int((Y0 + py - y0) / TEXEL)
                if 0 <= i < res and 0 <= j < res:
                    veins[j, i] = True
        rgb = np.where(veins[..., None], col(VEINS[k % 3]) * 0.7, rgb)
    # (les parties au sol du tracé : des planches ; la tranchée et son pied : de la
    # terre battue et deux rails)
    dense = np.vstack([np.vstack([np.linspace(a, b, 5)[:-1] for a, b in
                                  zip(line[:-1], line[1:])])
                       for line in (centre_line(G1), centre_line(G2))])
    dist, _ = cKDTree(dense).query(np.stack([X.ravel(), Y.ravel()], 1))
    dist = dist.reshape(res, res)
    on = dist <= HALF + 6
    along_x = np.mod(X, 9.0) < 1.0
    plank = np.where(along_x[..., None], col(PLANK_DARK), col(PLANK))
    plank = np.where((dist > HALF + 2)[..., None], col(PLANK_EDGE), plank)
    rails = on & (np.abs(np.abs(Y - Y0 - SOUTH_V) - TRACKS) < 1.4) & (V > 900)
    rails |= on & (np.abs(np.abs(Y - Y0 - MESA_V) - TRACKS) < 1.4) & (V < 400)
    rgb = np.where(on[..., None], np.where(rails[..., None], col(RAIL), plank), rgb)
    way = trench_line() - [X0, Y0]
    tdist = _polyline_distance(way[way[:, 1] <= 1300], U, V)
    trail = tdist < TRENCH_HALF - 6
    trail_rails = trail & (np.abs(tdist - 7) < 1.3)
    rgb = np.where(trail[..., None], np.where(trail_rails[..., None], col(RAIL),
                                              col((96, 80, 68))), rgb)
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
    rgb = rgb * (1 + 0.05 * noise)[..., None]
    inside = (U >= -24) & (U <= X1 - X0 + 24) & (V >= -24) & (V <= Y1 - Y0 + 24)
    img = np.dstack([np.clip(np.round(rgb), 0, 255),
                     np.where(inside, 255, 0)]).astype(np.uint8)
    return [(Image.fromarray(img), {
        "x": int(round(x0)), "y": int(round(y0)), "size": int(round(side)),
        "fade": 12, "bare": True, "smooth": True, "crisp": True})]


# ---- La lumière de la caverne (la carte des lueurs) ----

#: Les lumières : (couleur, force avant l'exposition, étalement en cases) ; les
#: cristaux (leur teinte, leur force selon leur taille), les lanternes, la rivière
#: (un point tous les WATER_STEP px) ; la boîte de GLOW_PAD cases autour
GLOW_TINTS = {TINT_RED: (255, 70, 70), TINT_GREEN: (57, 255, 122),
              TINT_BLUE: (70, 130, 255)}
CRYSTAL_LIGHT = (1.1, 4.0)
VAULT_GLOW = 0.55
LANTERN_LIGHT = ((255, 196, 110), 1.0, 2.0)
WATER_LIGHT = ((70, 230, 220), 0.5, 1.7)
WATER_STEP = 32.0
#: Une lueur douce partout dans la caverne (sous la roche la carte des lueurs éclaire
#: de jour comme de nuit : hub-lamps.ts, uUnderZ.w) : une tache tous les FILL_STEP px
FILL_LIGHT = ((170, 150, 215), 0.3, 5.0)
FILL_STEP = 128.0
GLOW_PAD = 4


def light(props, prop_types, cell, exposure, strongest):
    """La lumière que les cristaux, les lanternes et la rivière répandent dans la
    caverne (la carte des lueurs : la nuit dehors, toujours sous terre, hub-light.ts)"""
    from neon_rooftop import splash_light
    crystal = prop_types.index("crystal")
    mine = prop_types.index("mineprop")
    spots = []
    for p in props:
        if _distance_to_box(np.array(p[1]), np.array(p[2])) > 0 or len(p) < 6:
            continue
        if p[0] == crystal and p[5] in GLOW_TINTS:
            power, spread = CRYSTAL_LIGHT
            k = p[3] / 250
            spots.append((p[1], p[2], GLOW_TINTS[p[5]], power * k,
                          max(1.5, spread * min(1.0, k))))
        elif p[0] == mine and p[5] & LANTERN:
            colour, power, spread = LANTERN_LIGHT
            spots.append((p[1], p[2], colour, power, spread))
    # (les cristaux de la voûte : une lueur plus douce au sol, dessous)
    for u, v, _, size, hue in _CACHE.get("vault", []):
        spots.append((X0 + u, Y0 + v, GLOW_TINTS[HUES[hue]], VAULT_GLOW * size / 60, 4.0))
    colour, power, spread = FILL_LIGHT
    for u in np.arange(FILL_STEP / 2, X1 - X0, FILL_STEP):
        for v in np.arange(FILL_STEP / 2, Y1 - Y0, FILL_STEP):
            spots.append((X0 + u, Y0 + v, colour, power, spread))
    river = np.asarray(RIVER, float)
    a = _along(river)
    colour, power, spread = WATER_LIGHT
    for at in np.arange(0, a[-1], WATER_STEP):
        u = float(np.interp(at, a, river[:, 0]))
        v = float(np.interp(at, a, river[:, 1]))
        if 0 <= u <= X1 - X0 and 0 <= v <= Y1 - Y0:
            spots.append((X0 + u, Y0 + v, colour, power, spread))
    return splash_light(spots, cell, exposure, strongest, GLOW_PAD)


# ---- La course (races.json) ----

MUSIC = "assets/m4a/pixel-speedster.m4a"
MUSIC_VOLUME = 0.5
#: La ligne de course (comme l'usine : K1999, gorge_race.py) : un point tous les STEP
#: px ; à EDGE px du bord au moins ; dans un virage (rayon sous BEND px, et BEND_NEAR
#: px avant et après) jamais à l'extérieur de l'axe de plus de OUTSIDE px (sur un
#: tablier, DECK_INSIDE à l'intérieur) ; la marge de la place (MARGIN) ; ses bornes
#: glissent de EASE px par pas au plus ; droit sur l'axe de FLIGHT_NEAR px avant le
#: bord du saut jusqu'à la réception (lava_race.py)
STEP = 6.0
EDGE = 22.0
BEND = 500.0
BEND_NEAR = 60.0
OUTSIDE = 4.0
DECK_INSIDE = 10.0
MARGIN = 6.0
EASE_LINE = 1.5
FLIGHT_NEAR = 160.0
FLIGHT_PAST = 40.0
#: Les points de passage (leur part du tour : aucun dans le saut, chacun loin des
#: étages de la spirale qui passent dessous ou dessus)
MARKS = (0.12, 0.25, 0.37, 0.48, 0.6, 0.72, 0.86)
PAST = 10.0
DOME_IN = 6.0
#: Les rangées de boîtes (leur part du tour) ; BOXES par rangée, SPACING px
ROWS = (0.04, 0.24, 0.40, 0.88)
BOXES = 4
SPACING = 9.0
#: Le mini-plan : un point à plus de OVER_RISE px au-dessus d'un autre à OVER_NEAR px
OVER_RISE = 40.0
OVER_NEAR = 40.0


def axis(base):
    """L'axe du tracé depuis la ligne de départ, un tour : un dict `xy`, `z`, `half`,
    `s` (px le long), `decks` (px le long : le début et la fin de chaque tablier),
    `flight` (le bord du saut, la réception), `info`, `start`"""
    from check_island import height_at, load
    from gorge_race import _chain
    info, heights, _, _, _ = load(base)
    cell = info["cell"]
    laid = {d["id"]: d for d in info.get("decks", [])}
    sx, sy = start_line()

    def on_ground(xy):
        return np.array([height_at(heights, cell, x, y) for x, y in xy])

    g1 = centre_line(G1)
    k = int(np.searchsorted(g1[:, 0], sx))
    head = np.vstack([[sx, sy], g1[k:]])
    tail = np.vstack([g1[:k], [sx, sy]])
    parts, spans, prev = [], {}, None
    pending_flight = False
    for kind, name in LAP:
        if kind == "flight":
            pending_flight = True
            continue
        if kind == "ground":
            xy = head if name == "G1" else centre_line(G2 if name == "G2" else G3)
            part = (xy, HALF, on_ground(xy))
        else:
            assert name in laid, "no deck %s on the island" % name
            line = np.asarray(laid[name]["line"], float)
            if prev is not None and np.hypot(*(line[0, :2] - prev)) > \
                    np.hypot(*(line[-1, :2] - prev)):
                line = line[::-1]
            part = (line[:, :2], laid[name]["half"], line[:, 2])
        if pending_flight:
            a, za = parts[-1][0][-1], parts[-1][2][-1]
            b, zb = part[0][0], part[2][0]
            n = max(2, int(math.ceil(np.hypot(*(b - a)) / 8)))
            t = np.linspace(0, 1, n + 1)[1:-1]
            fly = (a + (b - a) * t[:, None], HALF, za + (zb - za) * t)
            parts.append(fly)
            spans["flight"] = len(parts) - 1
            pending_flight = False
        parts.append(part)
        spans[name] = len(parts) - 1
        prev = part[0][-1]
    parts.append((tail, HALF, on_ground(tail)))
    # (les bouts de chaque morceau le long de l'axe)
    lengths = [float(_along(p[0])[-1]) for p in parts]
    xy, half, z = _chain(parts)
    s = _along(xy)
    starts = np.r_[0, np.cumsum([lng for lng in lengths[:-1]])]
    # (les raccords comptés une fois : les débuts recalés sur l'axe)
    ranges = {}
    acc = 0.0
    for i, p in enumerate(parts):
        pts = p[0]
        k0 = int(np.argmin(np.hypot(xy[:, 0] - pts[0][0], xy[:, 1] - pts[0][1]) +
                           np.where(s < acc - 1, 1e9, 0)))
        k1 = int(np.argmin(np.hypot(xy[:, 0] - pts[-1][0], xy[:, 1] - pts[-1][1]) +
                           np.where(s < s[k0], 1e9, 0)))
        ranges[i] = (float(s[k0]), float(s[k1]))
        acc = float(s[k1])
    del starts
    named = {name: ranges[i] for name, i in spans.items()}
    return {"xy": xy, "z": z, "half": half, "s": s, "parts": named, "info": info,
            "start": (sx, sy),
            "flight": (named["mine-saut"][1], named["mine-reception"][0])}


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
    on_deck = np.zeros(n, bool)
    for name, (a, b) in ax["parts"].items():
        if name.startswith("mine-"):
            on_deck |= (at >= a) & (at <= b)
    out = np.where(on_deck, -DECK_INSIDE, OUTSIDE)
    high = np.where(turn < 0, np.minimum(high, out), high)
    low = np.where(turn > 0, np.maximum(low, -out), low)
    # (le saut : droit sur l'axe, de la rampe à la réception)
    f0, f1 = ax["flight"]
    straight = (at >= f0 - FLIGHT_NEAR) & (at <= f1 + FLIGHT_PAST)
    low = np.where(straight, -2.0, low)
    high = np.where(straight, 2.0, high)
    low, high = np.maximum(low, -limit), np.minimum(high, limit)
    high = np.maximum(high, low)
    for _ in range(2):
        for j in range(1, 2 * n):
            i, h = j % n, (j - 1) % n
            high[i] = max(low[i], min(high[i], high[h] + EASE_LINE))
            low[i] = min(high[i], max(low[i], low[h] - EASE_LINE))
        for j in range(2 * n - 1, 0, -1):
            i, h = (j - 1) % n, j % n
            high[i] = max(low[i], min(high[i], high[h] + EASE_LINE))
            low[i] = min(high[i], max(low[i], low[h] - EASE_LINE))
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


def overs(line, z, near=OVER_NEAR, rise=OVER_RISE):
    """Les tronçons de la ligne au-dessus d'un autre (le mini-plan `over`)"""
    from scipy.spatial import cKDTree
    over = np.zeros(len(line), bool)
    for i, j in cKDTree(line).query_pairs(near):
        if abs(z[i] - z[j]) > rise:
            over[i if z[i] > z[j] else j] = True
    runs, k = [], 0
    while k < len(line):
        if over[k]:
            e = k
            while e + 1 < len(line) and over[e + 1]:
                e += 1
            runs.append([k, e])
            k = e + 1
        else:
            k += 1
    return runs


def dome():
    """Le dôme : la caverne (ses parois ferment la course ; la tranchée aussi,
    pendant)"""
    x0, y0, x1, y1 = X0 + DOME_IN, Y0 + DOME_IN, X1 - DOME_IN, Y1 - DOME_IN
    return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]


_CACHE = {}


def race_data(base):
    """L'entrée de races.json de la course (px de l'île)"""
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
    total = r["s"][-1]
    f0, f1 = r["flight"]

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

    gates, marks, levels = [], [], []
    for share in MARKS:
        i = int(np.argmin(np.abs(at - share * total)))
        assert not (f0 - 20 <= at[i] <= f1 + 20), "a checkpoint in the jump"
        g = gate(i)
        i = index_past(g, marks[-1] if marks else 0)
        gates.append(g)
        marks.append(i)
        levels.append(round(float(z[i]), 1))
    sx, sy = r["start"]
    h0 = HALF + PAST
    gates.append([sx, sy - h0, sx, sy + h0])
    marks.append(0)
    levels.append(round(float(z[0]), 1))
    boxes, box_levels = [], []
    for share in ROWS:
        i = int(np.argmin(np.abs(at - share * total)))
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
        "checkpointIndexes": marks,
        "boxes": boxes, "boxLevels": box_levels,
        "music": MUSIC, "musicVolume": MUSIC_VOLUME,
        "falls": "checkpoint",
        "dome": [v for p in outline for v in p],
        "box": [math.floor(min(xs)), math.floor(min(ys)),
                math.ceil(max(xs)), math.ceil(max(ys))],
        "over": overs(line, z),
    }
    _CACHE["key"] = (base, key)
    _CACHE["entry"] = json.dumps(entry)
    _CACHE["offsets"] = (float(np.abs(r["off"]).max()), r["length"], float(total))
    return entry


#: check : la ligne à DOME_ROOM px du dôme au moins ; le niveau d'un point de passage
#: à GATE_LEVELS px de celui de sa ligne ; entre deux points de passage, pas un point
#: de la ligne à plus de SEGMENT_RISE px au-dessus d'un autre à NEAR_LEVEL px
DOME_ROOM = 40.0
GATE_LEVELS = 30.0
SEGMENT_RISE = 40.0
NEAR_LEVEL = 104.0


def check(base):
    """check_island.py's (circuit_races.py `check`) : l'entrée écrite (races.json) est
    celle d'aujourd'hui et elle tient : (problèmes, compte rendu)"""
    from circuit_races import inside
    from gorge_race import _cross
    from scipy.spatial import cKDTree
    problems = []
    try:
        entry = race_data(base)
    except AssertionError as error:
        return ["%s: %s" % (ID, error)], "not made"
    path = os.path.join(base, "races.json")
    written = next((g for g in json.load(open(path)).get("circuits", [])
                    if g["id"] == ID), None) if os.path.exists(path) else None
    if written is None:
        problems.append("%s: not in races.json (run tools/hub/circuit_races.py)" % ID)
    elif written != json.loads(json.dumps(entry)):
        problems.append("%s: races.json out of date (run tools/hub/circuit_races.py)"
                        % ID)
    line = np.array(entry["line"]).reshape(-1, 2)
    z = np.array(entry["heights"])
    n = len(line)
    steps = np.hypot(*(np.roll(line, -1, axis=0) - line).T)
    if steps.max() > STEP + 1.5:
        problems.append("%s: a step of its line of %.1f px" % (ID, steps.max()))
    marks = entry["checkpointIndexes"]
    if marks[-1] != 0 or any(b <= a for a, b in zip(marks[:-2], marks[1:-1])):
        problems.append("%s: its checkpoints' indexes not in lap order" % ID)
    for k, (g, m) in enumerate(zip(entry["checkpoints"], marks)):
        if not _cross(line[m - 1], line[m], g[:2], g[2:]):
            problems.append("%s: checkpoint %d not crossed at its index" % (ID, k))
        for i in range(1, n):
            if abs(i - m) > 30 and n - abs(i - m) > 30 and \
                    abs(z[i] - entry["levels"][k]) <= 40 and \
                    _cross(line[i - 1], line[i], g[:2], g[2:]):
                problems.append("%s: gate %d crossed again at the line's point %d"
                                % (ID, k, i))
                break
        if abs(entry["levels"][k] - z[m]) > GATE_LEVELS:
            problems.append("%s: checkpoint %d's level %.0f px from its line's" % (
                ID, k, abs(entry["levels"][k] - z[m])))
    bounds = [0] + sorted(marks[:-1]) + [n]
    worst = 0.0
    for a, b in zip(bounds[:-1], bounds[1:]):
        pts = line[a:b]
        if len(pts) < 2:
            continue
        for i, j in cKDTree(pts).query_pairs(NEAR_LEVEL):
            if abs(i - j) * STEP < 3 * NEAR_LEVEL:
                continue
            rise = abs(z[a + i] - z[a + j])
            worst = max(worst, rise)
            if rise > SEGMENT_RISE:
                problems.append("%s: between checkpoints, the line at (%d, %d) %.0f px "
                                "over itself" % (ID, *pts[i], rise))
                break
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
    if len(entry["boxes"]) != len(ROWS) * BOXES:
        problems.append("%s: %d item boxes" % (ID, len(entry["boxes"])))
    # (l'entrée : le portique, hors du dôme)
    if inside(outline, *P(DOOR_U, PORTAL_V)):
        problems.append("%s: its door inside its dome" % ID)
    off, length_px, total = _CACHE["offsets"]
    report = "%s: %d line points (%.0f px, the axis %.0f; up to %.0f px off it), %d " \
        "checkpoints, %d item boxes, %d stretches over another; between two " \
        "checkpoints the line %.0f px over itself at most" % (
            ID, n, length_px, total, off, len(marks), len(entry["boxes"]),
            len(entry["over"]), worst)
    return problems, report


def view(base, out):
    """Le tracé de haut : la caverne, les tabliers, la ligne, ses points de passage, ses
    boîtes"""
    from PIL import Image, ImageDraw
    from check_island import load
    info, heights, attrs, _, _ = load(base)
    cell = info["cell"]
    pad = OUTER + 40
    j0, j1 = int((Y0 - pad) // cell), int((Y1 + pad) // cell)
    i0, i1 = int((X0 - pad) // cell), int((X1 + pad) // cell)
    hh = heights[j0:j1, i0:i1]
    g = np.clip((hh - FLOOR) / (LID - FLOOR), 0, 1)
    img = np.stack([40 + g * 180] * 3, -1)
    water = (attrs[j0:j1, i0:i1] & A_WATER) > 0
    img[water] = [60, 200, 200]
    scale = 4
    im = Image.fromarray(img.astype(np.uint8)).resize(((i1 - i0) * scale,
                                                       (j1 - j0) * scale),
                                                      Image.NEAREST)
    d = ImageDraw.Draw(im)

    def px(x, y):
        return ((x / cell - i0) * scale, (y / cell - j0) * scale)
    for deck in info.get("decks", []):
        if not deck["id"].startswith("mine-"):
            continue
        pts = [px(p[0], p[1]) for p in deck["line"]]
        d.line(pts, fill=(200, 140, 80), width=int(2 * HALF / cell * scale))
        for pier in deck.get("piers", []):
            d.ellipse([*(np.array(px(pier[0], pier[1])) - 2),
                       *(np.array(px(pier[0], pier[1])) + 2)], fill=(90, 60, 30))
    try:
        entry = race_data(base)
        line = np.array(entry["line"]).reshape(-1, 2)
        d.line([px(*p) for p in line], fill=(255, 60, 60), width=2)
        for g in entry["checkpoints"]:
            d.line([px(g[0], g[1]), px(g[2], g[3])], fill=(60, 255, 60), width=2)
        for b in entry["boxes"]:
            c = px(*b)
            d.ellipse([c[0] - 3, c[1] - 3, c[0] + 3, c[1] + 3], fill=(255, 220, 0))
    except AssertionError as error:
        print("view: no race line (%s)" % error)
    im.save(out)
    print("view:", out)


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    base = args[0] if args else os.path.join(HERE, "..", "..", "src", "assets", "hub",
                                             "island1")
    problems, report = check(base)
    print(report)
    for p in problems:
        print("  !", p)
    if "--view" in sys.argv:
        view(base, sys.argv[sys.argv.index("--view") + 1])
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
