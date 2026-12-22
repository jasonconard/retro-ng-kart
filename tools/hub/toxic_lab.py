"""
Le Labo Toxique (« Labo Toxique », id `toxic-lab`) : le quatrième circuit INTÉGRÉ À
L'ÎLE, tout entier SOUS TERRE (cadrage du joueur, docs/nuit/backlog.md section 4.4 ;
son illustration docs/nuit/circuits-references/labo-toxique.png, dont la boucle est
refaite en une boucle fermée lisible). Il remplace la carte à part du même nom (ses
records et ses coupes gardent l'id).

Le relief est une carte de hauteurs (pas de surplomb) : le souterrain est une FOSSE
creusée sous un BUNKER. Ses murs (`laboprop` 1) ferment la fosse en surface, son
plafond (`laboprop` 2 : des bandes de béton d'un mur à l'autre, à CEIL) la couvre ; de
dedans on ne voit que les parois de la fosse, les murs et le plafond, de dehors un
bunker de béton bas avec son entrée. La fosse descend sous le niveau de la mer : la
mer (sa grille de vagues, son plan) n'est pas dessinée au-dessus d'elle (island.json
`pits`, hub-water.ts).

- **Le bunker** (`BOX`, x 9 984..11 520, y 17 744..18 512 : 1 536 x 768 px) dans le
  marais, au sud-ouest du carrefour du labo (ses routes au nord-est et à l'est), son
  pourtour aplani à SURF. L'ancien bâtiment `toxiclab` est encore posé par
  race_buildings.py (les décors tirés au hasard ailleurs n'en bougent pas) puis
  retiré ici.
- **L'entrée** (`laboprop` 4, le bâtiment du labo agrandi) à cheval sur le mur est :
  une halle de béton ouverte à l'est sur un bout de route (`way`) depuis la route du
  prélude ; dedans, une rampe (RAMP) descend dans la tranchée jusqu'au niveau haut.
  On y entre et on y roule librement hors course ; pendant la course le dôme ferme la
  rampe.
- **Deux niveaux** : le niveau haut (U, la salle des tribunes, au nord) ; le niveau bas
  (L, au fond du puits, au sud et à l'ouest), presque tout entier noyé de POISON (P :
  la lave de l'île, teinte en vert : island.json `lavaTints` ; mêmes règles que la lave :
  un kart qui y tombe est repêché, en course ramené au dernier point de passage).
- **Le tracé** (une boucle fermée, sens inverse des aiguilles d'une montre sur la
  carte) : la ligne droite des tribunes vers l'ouest au niveau haut (le départ), une
  passerelle jusqu'à la CAGE D'ASCENSEUR, la rampe en spirale (decks.py `helix`, un
  tour et demi) qui descend autour d'elle au fond du puits, les PASSERELLES de fer
  au-dessus du poison (un S, la RAMPE DE SAUT au-dessus d'une trouée de poison, le
  PORTIQUE LASER), la MONTÉE EN ANTI-GRAVITÉ sur la paroi verticale du puits
  (wall_fold.py, `WALL_FOLD`) jusqu'au niveau haut, le virage vers la ligne droite.
- **Le décor** : les cuves aux horribles expériences (des créatures dans un liquide
  vert lumineux), les baies de machines et leurs écrans, des panneaux de danger, des
  tonneaux de déchets, la cage d'ascenseur et sa cabine, deux tribunes au départ.
- **Les pièges** (features.json, groupe `toxic-lab`) : le portique laser (deux
  faisceaux qui s'allument tour à tour et freinent : `arc` + `slow`, en vert), deux
  bouches de vapeur toxique sur la ligne droite (`arc` + `slow`).
- **La course** (`race_data`, races.json : circuit_races.py `island_only`) : faite de
  l'île exportée comme celle de Lava Works (sa ligne K1999 dépliée à la couture du haut
  de la paroi, ses points de passage par niveau, ses boîtes, son dôme), `falls`
  "checkpoint".

Tout est fait EN DERNIER de l'export (`build`, après le Gala) : rien d'autre ne bouge
que le bunker, son pourtour, son entrée et son bout de route. Le site de la course est
mis sur sa ligne de départ (`site`) dans island.json seulement (SITES garde l'ancien
point : les routes, les panneaux et les plateaux ne bougent pas).

Ses nombres au hasard : SEED + 9900.

usage : .venv/bin/python tools/hub/toxic_lab.py [dossier de l'île] [--view out.png]
        [--texture] (l'image de la paroi)
"""

import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from decks import centre_line  # noqa: E402
from wall_fold import WallFold, turtle_lane  # noqa: E402

SEED = 1987 + 9900
ID = "toxic-lab"
NAME = "Labo Toxique"
A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 0x10, 0x20, 0x40, 0x80
#: Un px de carte par unité de modèle à l'échelle 100 (island1_map.py HUB_PROP_SCALE)
UNIT = 1.5

#: Le bunker (px de carte : x0, y0, x1, y1, sur la grille des points) ; l'anneau où le
#: terrain rejoint son pourtour (px) ; la marge autour où les décors de l'île sont
#: retirés (px)
BOX = (9984.0, 17744.0, 11520.0, 18512.0)
X0, Y0, X1, Y1 = BOX
W, D = X1 - X0, Y1 - Y0
RING = 64.0
CLEAR = 24.0
#: Les niveaux (px) : le pourtour du bunker, le niveau haut, le fond du puits, la
#: surface du poison ; le dessous du plafond
SURF = 16.0
UP = -30.0
LOW = -120.0
POISON = -136.0
CEIL = 52.0
#: La teinte du poison (la lave de l'île dans le bunker : island.json lavaTints)
POISON_COLOR = (96, 255, 72)
#: La mer pas dessinée jusqu'où la rampe de l'entrée est à tant de px au-dessus d'elle
#: (dry_box)
DRY_ABOVE = 6.0
#: Une section de mur, une bande de plafond (px)
SECTION = 96.0


def P(u, v, r=None):
    """Un point du bunker (u vers l'est, v vers le sud, px depuis son coin nord-ouest)
    en px de carte, son rayon d'arrondi"""
    return (X0 + u, Y0 + v) + ((float(r),) if r else ())


# ---- Le plan (px du bunker) ----

#: La demi-largeur de la piste
HALF = 40.0
#: Le niveau haut : ses rectangles (u0, v0, u1, v1) ; la rampe de l'entrée : de RAMP_U
#: (au niveau haut) à RAMP_TOP_U (au pourtour, dans l'entrée, hors du bunker), sur la
#: bande RAMP_V (son ruban : WAY_HALF)
UPPER = [(368.0, 16.0, 592.0, 300.0), (592.0, 16.0, 1168.0, 344.0),
         (1168.0, 16.0, 1520.0, 368.0)]
RAMP_U = 1392.0
RAMP_TOP_U = 1692.0
RAMP_V = (180.0, 292.0)
WAY_HALF = 26
#: Les aires sèches du fond (au niveau bas) : la salle de la spirale à l'ouest (et sa
#: sortie), le pied de la paroi ; le reste du fond est noyé de poison (pas de quai où
#: un kart tombé des passerelles resterait coincé sans chemin vers la piste : essais
#: au pilote automatique, un kart et une IA tournaient sur le quai du sud)
DRY = [(16.0, 16.0, 372.0, 752.0), (16.0, 380.0, 396.0, 500.0),
       (1162.0, 368.0, 1412.0, 572.0)]
#: La ligne droite des tribunes (niveau haut, vers l'ouest) ; la ligne de départ
STRAIGHT_V = 236.0
START_U = 1032.0
#: La cage d'ascenseur et la spirale autour d'elle (son centre, son rayon, un tour et
#: demi vers le bas, dans le sens inverse des aiguilles d'une montre sur la carte)
SPIRAL = (212.0, 336.0)
SPIRAL_R = 100.0
SPIRAL_TURNS = 1.5
#: La passerelle d'accès (du bord du niveau haut au nord de la spirale)
APPROACH = [(376.0, STRAIGHT_V), (SPIRAL[0], STRAIGHT_V)]
#: La sortie de la spirale (au sud, vers l'est, au fond) jusqu'à la passerelle en S
EXIT_V = SPIRAL[1] + SPIRAL_R
#: La passerelle en S au-dessus du poison, sa fin en tremplin (LIP : sa montée sur
#: les derniers px) ; la trouée ; la passerelle du laser (sa réception) jusqu'au pied
#: de la paroi. La trouée de 30 px (GAP) et la réception 10 px sous le tremplin : le
#: pilote automatique et les IA en 100cc y arrivent vers 1 px par tick (70 km/h), bien
#: sous la pleine vitesse de decks.py LIP_FULL ; à 50 px de trouée, tous tombaient
#: dans le poison à chaque tour (essais Chrome) ; à 20 px (avant le 2026-12-22) le saut
#: se voyait à peine. À 30 px, un vol de ~36 ticks : la réception atteinte dès ~0,7 px
#: par tick (lip_landing ; les bords des tabliers la rapprochent)
GAP = 30.0
GAP_MID = 832.0
S_DECK = [(372.0, EXIT_V), (562.0, EXIT_V, 130.0), (682.0, 630.0, 130.0),
          (GAP_MID - GAP / 2, 630.0)]
LIP_RISE = 14.0
LIP_RUN = 130.0
LASER_DECK = [(GAP_MID + GAP / 2, 630.0), (1282.0, 630.0, 110.0), (1282.0, 496.0)]
CATCH_DROP = 10.0
#: La paroi anti-gravité : l'arête de son pli (v), de l'est à l'ouest (la paroi au
#: nord, sur sa droite), sa voie droite vers le nord à LANE_U ; son départ à plat
#: (px avant l'arête)
EDGE_V = 400.0
SHEET_U = (1392.0, 1172.0)
LANE_U = 1282.0
WALL_BEFORE = 40.0
#: Le haut : du haut de la paroi (sa fin à plat) au virage vers la ligne droite
TOP_TURN = 100.0
#: La grille (race.service.ts getGrid : 8 places, deux colonnes, la pole à gauche du
#: sens de la course : au sud)
GRID_FIRST = 16.0
GRID_ROW = 20.0
GRID_OFFSET = 10.0
GRID_SIDE = 22.0

#: L'image de la paroi : son chemin servi, son fichier
TEXTURE = "assets/img/maps/toxic-lab-wall.png"
TEXTURE_FILE = os.path.join(HERE, "..", "..", "src", "assets", "img", "maps",
                            "toxic-lab-wall.png")
#: Son allure : le béton sombre du puits taché de vert, le pont d'acier, les néons verts
NEON = "#5cff7a"
LOOK = {
    "plate_shades": [(62, 70, 66), (56, 64, 60), (68, 76, 70), (50, 58, 54)],
    "plate_seam": (28, 34, 30),
    "rivet": (120, 150, 96),
    "deck_shades": [(44, 52, 50), (48, 57, 54), (40, 48, 46), (52, 61, 58)],
    "edge": (92, 255, 122),
    "edge_core": (220, 255, 226),
    "chevron": (150, 255, 160),
    # (au pied, les plaques fondues dans le sol de la fosse, chunks.ts PIT_FLOOR, sur le
    # quart de tube et un peu au-dessus : plus de sol clair au pied de la paroi)
    "foot": ((38, 46, 41), 36.0),
}


def _wall_lane():
    """La voie de la paroi : droite vers le nord depuis son départ à plat"""
    t = SHEET_U[0] - LANE_U
    return turtle_lane((t, -WALL_BEFORE), 0.0, [])


#: La paroi du puits : son arête de l'est à l'ouest (le niveau haut au nord, sur sa
#: droite)
WALL_FOLD = WallFold(
    "the toxic lab's shaft wall", P(SHEET_U[0], EDGE_V), P(SHEET_U[1], EDGE_V),
    _wall_lane(), (TEXTURE, TEXTURE_FILE), SEED + 1, top="the lab's upper floor",
    before=WALL_BEFORE, neon=NEON, look=LOOK)
RISE = UP - LOW


def _along(xy):
    return np.r_[0, np.cumsum(np.hypot(*np.diff(np.asarray(xy, float), axis=0).T))]


def _abs(points):
    return [P(*p) for p in points]


def top_line():
    """Le haut : de la fin à plat de la voie de la paroi (où la couture pose le kart)
    au virage vers l'ouest, puis la ligne droite jusqu'au début de la passerelle
    d'accès (px de carte)"""
    v_top = EDGE_V - 2 * WALL_FOLD.radius - WALL_FOLD.after
    return centre_line(_abs([(LANE_U, v_top), (LANE_U, STRAIGHT_V, TOP_TURN),
                             APPROACH[0]]))


def exit_line():
    """Le fond, de la sortie de la spirale au début de la passerelle en S"""
    return centre_line(_abs([(SPIRAL[0], EXIT_V), S_DECK[0]]))


def foot_line():
    """Le fond, de la fin de la passerelle du laser au départ à plat de la paroi"""
    return centre_line(_abs([LASER_DECK[-1], (LANE_U, EDGE_V + WALL_BEFORE)]))


def start_line():
    """Le milieu de la ligne de départ (px de carte) ; la course part plein ouest"""
    return P(START_U, STRAIGHT_V)


def grid_places():
    """Les 8 places de la grille derrière la ligne (à l'est ; la pole au sud)"""
    lx, ly = start_line()
    return [(lx + GRID_FIRST + (k // 2) * GRID_ROW + (k % 2) * GRID_OFFSET,
             ly + (GRID_SIDE if k % 2 == 0 else -GRID_SIDE)) for k in range(8)]


def site():
    """L'entrée island.json de la course : son arche sur la ligne de départ"""
    x, y = start_line()
    return {"id": ID, "name": NAME, "kind": "race", "x": int(x), "y": int(y), "h": UP}


# ---- Les tabliers (decks.py) ----

def deck_specs():
    """La passerelle d'accès, la spirale, la passerelle en S (son tremplin), la
    passerelle du laser (sa réception)"""
    return [
        # (sans pilier : il tomberait dans les tours de la spirale sous lui ; d'un
        # seul tenant du bord du niveau haut au sommet de la spirale, 164 px)
        {"id": "labo-acces", "style": "iron", "half": HALF, "line": _abs(APPROACH),
         "profile": [(0, "ground"), (-1, UP)], "bare": [(0.0, 9999.0)]},
        {"id": "labo-spirale", "style": "helix", "half": HALF,
         "helix": {"centre": P(*SPIRAL), "radius": SPIRAL_R, "from": 270.0,
                   "turns": SPIRAL_TURNS, "way": -1},
         "profile": [(0, UP), (-1, "ground")]},
        {"id": "labo-passerelle", "style": "iron", "half": HALF, "line": _abs(S_DECK),
         "profile": [(0, "ground"), (60, LOW + 1.0), (-LIP_RUN, LOW + 1.0),
                     (-1, LOW + 1.0 + LIP_RISE)],
         "lip": "end", "land": "labo-laser", "poison": True},
        {"id": "labo-laser", "style": "iron", "half": HALF, "line": _abs(LASER_DECK),
         "profile": [(0, LOW + 1.0 + LIP_RISE - CATCH_DROP), (140, LOW + 1.0),
                     (-60, LOW + 1.0), (-1, "ground")],
         "catch": "start", "poison": True},
    ]


# ---- Le sol : la fosse, ses niveaux, le poison, la rampe ----

def _in_rects(u, v, rects):
    out = np.zeros(np.shape(u), bool)
    for u0, v0, u1, v1 in rects:
        out |= (u >= u0) & (u <= u1) & (v >= v0) & (v <= v1)
    return out


def _distance_to_box(x, y):
    dx = np.maximum(np.maximum(X0 - x, x - X1), 0)
    dy = np.maximum(np.maximum(Y0 - y, y - Y1), 0)
    return np.hypot(dx, dy)


def ramp_height(u):
    """La rampe de l'entrée à `u` px du bord ouest (du niveau haut au pourtour)"""
    t = np.clip((np.asarray(u, float) - RAMP_U) / (RAMP_TOP_U - RAMP_U), 0, 1)
    return UP + (SURF - UP) * t


def levels(u, v):
    """Le sol de la fosse aux points (u, v) du bunker (dedans, hors du bord) :
    (hauteur, poison)"""
    upper = _in_rects(u, v, UPPER)
    dry = _in_rects(u, v, DRY)
    h = np.where(upper, UP, np.where(dry, LOW, POISON))
    # (le coin nord-est : la pente de la rampe, sur toute sa largeur au nord de la
    # paroi)
    slope = (u >= RAMP_U) & (v <= UPPER[2][3]) & upper
    h = np.where(slope, ramp_height(u), h)
    return h, (~upper) & (~dry)


def door_way(roads):
    """Le bout de route de la route de l'île la plus proche à la porte de l'entrée (px
    de carte ; les panneaux : island1_map.py)"""
    return _way(roads, False)


def way_line(roads):
    """Le bout de route jusqu'à la porte puis la rampe jusqu'au niveau haut"""
    return _way(roads, True)


def _way(roads, ramp):
    """Le bout de route de la route de l'île la plus proche à la porte de l'entrée,
    puis la rampe jusqu'au niveau haut (px de carte, un point tous les 16 px au plus)"""
    door = P(RAMP_TOP_U + 40.0, sum(RAMP_V) / 2)
    best = None
    for pts in roads:
        p = np.asarray(pts, float)
        if len(p) < 2:
            continue
        d = np.hypot(p[:, 0] - door[0], p[:, 1] - door[1])
        k = int(np.argmin(d))
        if best is None or d[k] < best[0]:
            best = (d[k], p[k])
    start = tuple(best[1])
    if not ramp:
        return centre_line([start, door])
    return centre_line([start, door, P(RAMP_U - 40.0, sum(RAMP_V) / 2)])


def lay_ground(h, attrs, biomes, cell, names, roads):
    """La fosse sous le bunker : son pourtour aplani à SURF (l'anneau RING le
    raccorde), dedans les niveaux, le poison (la lave de l'île), la rampe et sa
    tranchée sous l'entrée ; le bout de route de la route à la porte. Renvoie le bout
    de route et les points changés"""
    rows, cols = h.shape
    yy, xx = np.mgrid[0:rows, 0:cols]
    x, y = xx * float(cell), yy * float(cell)
    before = h.copy()
    d = _distance_to_box(x, y)
    near = (d < RING) & (d > 0)
    t = np.clip(d / RING, 0, 1)
    ease = t * t * (3 - 2 * t)
    h[near] = SURF + (h[near] - SURF) * ease[near]
    inside = d <= 0
    edge = inside & ((x <= X0) | (x >= X1) | (y <= Y0) | (y >= Y1))
    pit = inside & ~edge
    h[edge] = SURF
    u, v = x - X0, y - Y0
    level, poison = levels(u[pit], v[pit])
    h[pit] = level
    biomes[inside] = names.index("city")
    attrs[inside | near] &= ~np.uint8(A_WATER | A_LAVA | A_BRIDGE | A_ROAD)
    attrs[pit] |= np.where(poison, np.uint8(A_LAVA), np.uint8(0))
    # La tranchée de la rampe, du mur est à la porte de l'entrée (hors du bunker) ; ses
    # côtés, le pourtour
    trench = (u >= W) & (u <= RAMP_TOP_U + 24) & (v >= RAMP_V[0]) & (v <= RAMP_V[1])
    h[trench] = ramp_height(u[trench])
    attrs[trench] &= ~np.uint8(A_WATER | A_LAVA | A_BRIDGE)
    biomes[trench] = names.index("city")
    way = way_line(roads)
    # (le bout de route dehors : de la route à la porte, en pente douce jusqu'au
    # pourtour, puis la rampe ; son drapeau de route)
    from scipy.spatial import cKDTree
    pts = np.stack([x.ravel(), y.ravel()], 1)
    lo, hi = way.min(0) - 80, way.max(0) + 80
    box = (pts[:, 0] > lo[0]) & (pts[:, 0] < hi[0]) & (pts[:, 1] > lo[1]) & \
        (pts[:, 1] < hi[1])
    idx = np.flatnonzero(box)
    dist, k = cKDTree(way).query(pts[idx])
    s = _along(way)
    wu = way[:, 0] - X0
    z0 = float(before[int(round(way[0][1] / cell)), int(round(way[0][0] / cell))])
    outside = wu > RAMP_TOP_U
    span = max(1.0, float(s[np.flatnonzero(outside)[-1]]) if outside.any() else 1.0)
    profile = np.where(outside, z0 + (SURF - z0) * np.clip(s / span, 0, 1),
                       ramp_height(wu))
    hv = h.ravel()
    av = attrs.ravel()
    out = ~((pts[idx, 0] >= X0) & (pts[idx, 0] <= X1 + (RAMP_TOP_U - W) + 24) &
            (pts[idx, 1] >= Y0 + RAMP_V[0]) & (pts[idx, 1] <= Y0 + RAMP_V[1]))
    flat = (dist < WAY_HALF + 10) & out & outside[k]
    hv[idx[flat]] = profile[k[flat]]
    blend = (dist >= WAY_HALF + 10) & (dist < WAY_HALF + 48) & out & outside[k]
    w = (dist[blend] - WAY_HALF - 10) / 38.0
    w = w * w * (3 - 2 * w)
    hv[idx[blend]] = profile[k[blend]] + (hv[idx[blend]] - profile[k[blend]]) * w
    av[idx[dist < WAY_HALF]] |= np.uint8(A_ROAD)
    av[idx[dist < WAY_HALF]] &= ~np.uint8(A_WATER | A_LAVA)
    changed = np.abs(h - before) > 0.05
    return way, changed


def ground_parts():
    """Les tronçons de la piste au sol (px de carte) : le haut et la ligne droite, la
    sortie de la spirale, le pied de la paroi"""
    return [top_line(), exit_line(), foot_line()]


def flag_track(attrs, cell):
    """Le drapeau de route sous les tronçons au sol (leur demi-largeur)"""
    from scipy.spatial import cKDTree
    rows, cols = attrs.shape
    j0, j1 = int(Y0 // cell), int(Y1 // cell) + 1
    i0, i1 = int(X0 // cell), int(X1 // cell) + 1
    jj, ii = np.mgrid[j0:j1, i0:i1]
    pts = np.stack([ii.ravel() * float(cell), jj.ravel() * float(cell)], 1)
    dense = []
    for part in ground_parts():
        dense += [np.linspace(a, b, 9)[:-1] for a, b in zip(part[:-1], part[1:])]
    dense = np.vstack(dense)
    dist, _ = cKDTree(dense).query(pts)
    # (pas sous la spirale : ses colonnes s'y posent, decks.py)
    sx, sy = P(*SPIRAL)
    on = (dist <= HALF) & (np.hypot(pts[:, 0] - sx, pts[:, 1] - sy) >
                           SPIRAL_R + HALF + 32)
    attrs[jj.ravel()[on], ii.ravel()[on]] |= np.uint8(A_ROAD)


# ---- Le bunker : ses murs, son plafond, son entrée ; le décor ----

def facing(dx, dy):
    """Comme island1_map.facing : la rotation qui tourne l'avant d'un modèle vers
    (dx, dy) (degrés)"""
    return math.degrees(math.atan2(-dx, -dy)) % 360


#: Les variantes de `laboprop` (hub-props.ts LABO.bits)
WALL, CEILING, ENTRANCE, TANK, CAGE, LASER, MACHINE, SIGN, VENT, PILLAR, HANGER = \
    1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024
#: L'entrée : son point d'ancrage au nord de la tranchée (sur le pourtour : le modèle
#: s'étend au sud de lui, son avant vers l'est), le milieu de la tranchée à ENTRANCE_OFF
#: px au sud
ENTRANCE_AT = (1606.0, 140.0)
ENTRANCE_OFF = 96.0
#: Les portes ouvertes du mur est (ses sections, comptées du nord) : la tranchée
DOOR_SECTIONS = (1, 2)


def bunker_pieces(prop_types):
    """Les murs (la porte de la tranchée à l'est), les bandes du plafond, l'entrée :
    [type, x, y, échelle, rotation, variante] ; tous posés sur le pourtour (SURF)"""
    labo = prop_types.index("laboprop")
    out = []
    n_x = int(round(W / SECTION))
    n_y = int(round(D / SECTION))
    for k in range(n_x):
        x = X0 + SECTION * (k + 0.5)
        out.append([labo, round(x), round(Y0), 100, 0, WALL])
        out.append([labo, round(x), round(Y1), 100, 180, WALL])
    for k in range(n_y):
        y = Y0 + SECTION * (k + 0.5)
        out.append([labo, round(X0), round(y), 100, 90, WALL])
        if k not in DOOR_SECTIONS:
            out.append([labo, round(X1), round(y), 100, 270, WALL])
    # (les bandes du plafond, d'un mur à l'autre, ancrées sur le mur nord : leur
    # dessous à CEIL ; hub-props.ts LABO.ceiling)
    for k in range(n_x):
        out.append([labo, round(X0 + SECTION * (k + 0.5)), round(Y0 - 2), 100, 0,
                    CEILING])
    out.append([labo, round(X0 + ENTRANCE_AT[0]), round(Y0 + ENTRANCE_AT[1]), 100,
                270, ENTRANCE])
    return out


#: Le décor (px du bunker u, v ; échelle ; rotation : un angle (degrés) ou un point
#: vers lequel l'avant est tourné) : (type, variante, u, v, échelle, rot)
TINA_STAND, TINA_TIMING = 1, 2
TYRES, FLAG = 2, 4
DECOR = [
    # Les deux tribunes du départ, de part et d'autre de la ligne droite (celle du sud
    # au bord du puits)
    ("tinastand", TINA_STAND, 880, 136, 110, 180),
    ("tinastand", TINA_STAND, 760, 312, 110, 0),
    # La tour de chronométrage au nord, face à la ligne
    ("tinastand", TINA_TIMING, 1080, 140, 60, 180),
    # Les drapeaux à damier de part et d'autre de la grille (hors du passage de
    # l'arche : arches.py, 48 px avant et après, 80 px de part et d'autre)
    ("tinaprop", FLAG, 1100, 182, 100, 0),
    ("tinaprop", FLAG, 1100, 290, 100, 0),
    # La cage d'ascenseur au milieu de la spirale
    ("laboprop", CAGE, SPIRAL[0], SPIRAL[1], 100, 0),
    # Le portique laser sur la passerelle du laser
    ("laboprop", LASER, 1100, 630, 100, 90),
    # La passerelle d'accès (son tablier decks.py sans pilier : il tomberait dans les
    # tours de la spirale) : un pilier en T près du bord du niveau haut, au sol de la
    # salle de la spirale hors de ses tours, puis deux paires de suspentes au plafond
    # au-dessus des tours (hub-props.ts LABO.pillar, LABO.hanger ; leur traverse en
    # travers de la passerelle)
    ("laboprop", PILLAR, 348, STRAIGHT_V, 100, 90),
    ("laboprop", HANGER, 300, STRAIGHT_V, 100, 90),
    ("laboprop", HANGER, 252, STRAIGHT_V, 100, 90),
]
#: Les cuves (px du bunker) : le quai du sud, le quai de l'est, le nord de la salle des
#: tribunes, la salle de la spirale
TANKS = [(u, 730.0) for u in range(70, 1500, 96)] + \
    [(1488.0, v) for v in (420.0, 520.0, 620.0)] + \
    [(u, 52.0) for u in (420.0, 520.0, 620.0, 1240.0, 1340.0)] + \
    [(44.0, v) for v in (560.0, 650.0)] + [(330.0, 600.0), (330.0, 680.0)]
#: Les baies de machines (u, v, rotation)
MACHINES = [(720.0, 40.0, 180), (980.0, 40.0, 180), (1180.0, 100.0, 180),
            (1400.0, 430.0, 270), (1400.0, 520.0, 270), (40.0, 100.0, 90),
            (40.0, 200.0, 90)]
#: Les panneaux de danger (u, v, rotation : leur face vers la piste)
SIGNS = [(400.0, 284.0, 0), (560.0, 284.0, 0), (1150.0, 330.0, 0), (1300.0, 40.0, 180),
         (60.0, 470.0, 90), (1180.0, 470.0, 90), (1404.0, 556.0, 270)]
#: Les bouches de vapeur toxique sur la ligne droite (px le long de la ligne droite
#: depuis la ligne de départ vers l'ouest, px de son axe vers le nord)
VENTS = [(300.0, -16.0, 0), (520.0, 16.0, 1700)]
VENT_RADIUS = 16
VENT_PERIOD = 3400
VENT_ON = 1300
VENT_SLOW = 0.9
VENT_COLOR = "#7dff5a"
#: Le portique laser : ses deux faisceaux (px de son axe en travers), leur rayon,
#: leur cycle ; le frein
LASERS = [(-16.0, 0), (16.0, 1100)]
LASER_RADIUS = 18
LASER_PERIOD = 2200
LASER_ON = 1000
LASER_SLOW = 0.9
LASER_COLOR = "#ff3a5a"
#: La vapeur des bouches (`gorgesteam` : la fumée)
STEAM = 8192


def _pose(rot, x, y):
    if isinstance(rot, tuple):
        return int(round(facing(rot[0] - x, rot[1] - y))) % 360
    return int(round(rot)) % 360


def vent_points():
    """Les bouches de vapeur (px de carte)"""
    sx, sy = start_line()
    return [(sx - t, sy + a, phase) for t, a, phase in VENTS]


def decor(prop_types, rng, piers):
    """Le décor du bunker : tribunes, drapeaux, cage d'ascenseur, portique laser,
    cuves, machines, panneaux, bouches de vapeur, tonneaux de déchets, caisses.
    Rien au pied d'un pilier des tabliers"""
    out = []

    def add(kind, variant, u, v, scale, rot):
        x, y = X0 + u, Y0 + v
        out.append([prop_types.index(kind), int(round(x)), int(round(y)), int(scale),
                    _pose(rot, x, y), variant])

    for kind, variant, u, v, scale, rot in DECOR:
        add(kind, variant, u, v, scale, rot)
    for u, v in TANKS:
        add("laboprop", TANK, u, v, 100, int(rng.integers(0, 4)) * 90)
    for u, v, rot in MACHINES:
        add("laboprop", MACHINE, u, v, 100, rot)
    for u, v, rot in SIGNS:
        add("laboprop", SIGN, u, v, 100, rot)
    for x, y, _ in vent_points():
        out.append([prop_types.index("laboprop"), int(round(x)), int(round(y)), 100, 0,
                    VENT])
        out.append([prop_types.index("gorgesteam"), int(round(x)), int(round(y)), 70,
                    0, STEAM])
    # Les tonneaux de déchets et les caisses, dans les coins et le long des quais
    for u, v, kind in ((40, 40, "barrel"), (64, 40, "barrel"), (40, 64, "crate"),
                       (1480, 40, "crate"), (1500, 64, "barrel"), (1480, 300, "barrel"),
                       (1500, 330, "barrel"), (120, 720, "barrel"), (310, 740, "crate"),
                       (690, 742, "barrel"), (1020, 742, "barrel"), (1330, 740, "crate"),
                       (1500, 700, "barrel"), (1180, 556, "barrel"), (1390, 556, "crate"),
                       (60, 300, "crate"), (360, 40, "barrel"), (1450, 160, "barrel")):
        add(kind, 0, u, v, 100, int(rng.integers(0, 360)))
    kept = []
    for p in out:
        if any(math.hypot(p[1] - q[k], p[2] - q[k + 1]) < 24
               for q in piers for k in (3, 6)):
            continue
        kept.append(p)
    return kept


def barriers(prop_types):
    """Le garde-fou du bord du niveau haut au-dessus du puits (Toit Néon's concrete
    barriers, `roofprop` 8, BARRIER px chacune), sauf où la piste passe (la
    passerelle d'accès, la paroi)"""
    roof = prop_types.index("roofprop")
    barrier = 18.0
    out = []
    edges = [((376.0, 292.0), (592.0, 292.0)), ((592.0, 340.0), (1168.0, 340.0)),
             ((1168.0, 364.0), (1222.0, 364.0)), ((1342.0, 364.0), (1520.0, 364.0)),
             ((372.0, 20.0), (372.0, 190.0)), ((372.0, 280.0), (372.0, 292.0))]
    for (u0, v0), (u1, v1) in edges:
        length = math.hypot(u1 - u0, v1 - v0)
        n = int(length // barrier)
        for k in range(n):
            t = (k + 0.5) / max(n, 1)
            u, v = u0 + (u1 - u0) * t, v0 + (v1 - v0) * t
            rot = 0 if abs(v1 - v0) < 1e-6 else 90
            out.append([roof, round(X0 + u), round(Y0 + v), 100, rot, 8])
    return out


# ---- Les pièges et la paroi (features.json) ----

def traps():
    """Le portique laser (deux faisceaux qui s'allument tour à tour sur les deux
    moitiés de la passerelle : `arc` + `slow`) et les bouches de vapeur toxique de la
    ligne droite (`arc` + `slow`, vertes)"""
    out = []
    lx, ly = P(1100.0, 630.0)
    for across, phase in LASERS:
        out.append({"type": "arc", "x": round(lx, 1), "y": round(ly + across, 1),
                    "radius": LASER_RADIUS, "period": LASER_PERIOD, "on": LASER_ON,
                    "phase": phase, "color": LASER_COLOR, "slow": LASER_SLOW})
    for x, y, phase in vent_points():
        out.append({"type": "arc", "x": round(x, 1), "y": round(y, 1),
                    "radius": VENT_RADIUS, "period": VENT_PERIOD, "on": VENT_ON,
                    "phase": phase, "color": VENT_COLOR, "slow": VENT_SLOW})
    return out


def group(heights, cell):
    """features.json's group of the lab (circuit_features.write_features `more`): its
    traps, the shaft's wall (an anti-gravity fold, from the island's heights as laid)"""
    return {"id": ID, "name": NAME, "box": [int(X0), int(Y0), int(X1), int(Y1)],
            "traps": traps(), "conveyors": [],
            "antiGravity": [WALL_FOLD.fold(heights, cell, RISE)]}


def group_fold(groups):
    """The fold in features.json's groups (None without)"""
    for g in groups or ():
        if g.get("id") == ID:
            for section in g.get("antiGravity", []):
                if section.get("kind") == "fold":
                    return section
    return None


def lava_tint():
    """island.json's `lavaTints` entry: the poison's green over the bunker"""
    return {"x": int(X0), "y": int(Y0), "width": int(W), "height": int(D),
            "color": list(POISON_COLOR)}


def pit():
    """island.json's `pits` entry: no sea drawn over the bunker (its floor under it)"""
    return [int(X0), int(Y0), int(X1), int(Y1)]


#: La lumière du bunker la nuit (la carte des lueurs de l'île, splash_light : couleur
#: sRGB, force avant l'exposition, étalement en cellules) : les néons du plafond le long
#: de la piste et des passerelles (tous les LIGHT_STEP px), les cuves, le poison (une
#: grille de LIGHT_STEP px), les écrans des machines ; la marge de sa boîte (cellules).
#: Rien hors du bunker et de son entrée (la carte garde la première lumière qui brille)
TRACK_LIGHT = ((200, 255, 214), 1.15, 2.6)
TANK_LIGHT = ((98, 255, 90), 1.6, 3.2)
POISON_LIGHT = ((96, 255, 72), 0.55, 3.0)
SCREEN_LIGHT = ((106, 240, 255), 0.8, 2.0)
LIGHT_STEP = 48.0
LIGHT_PAD = 6


def light(props, prop_types, tracks, cell, exposure, strongest):
    """La lumière du bunker la nuit (voir TRACK_LIGHT) et sa boîte (cellules), nulle
    hors du bunker et de la rampe de l'entrée (2026-12-22 : la nuit, on ne voyait plus
    la piste ni le bord des passerelles)"""
    from neon_rooftop import splash_light
    spots = []
    colour, power, spread = TRACK_LIGHT
    for line in tracks:
        xy = np.asarray(line, float)[:, :2]
        a = _along(xy)
        for at in np.arange(0.0, a[-1] + 1e-6, LIGHT_STEP):
            x = float(np.interp(at, a, xy[:, 0]))
            y = float(np.interp(at, a, xy[:, 1]))
            if _distance_to_box(np.array(x), np.array(y)) <= 0:
                spots.append((x, y, colour, power, spread))
    t = prop_types.index("laboprop")
    for p in props:
        if p[0] != t or len(p) < 6:
            continue
        if p[5] & TANK:
            spots.append((p[1], p[2]) + TANK_LIGHT)
        elif p[5] & MACHINE:
            spots.append((p[1], p[2]) + SCREEN_LIGHT)
    for v in np.arange(LIGHT_STEP / 2, D, LIGHT_STEP):
        for u in np.arange(LIGHT_STEP / 2, W, LIGHT_STEP):
            if levels(np.array([u]), np.array([v]))[1][0]:
                spots.append((X0 + u, Y0 + v) + POISON_LIGHT)
    lit, box = splash_light(spots, cell, exposure, strongest, LIGHT_PAD)
    if lit is None:
        return lit, box
    # (nulle hors du bunker et de la rampe : les lumières d'à côté gardées)
    i0, j0, w, h = box
    yy, xx = np.mgrid[j0:j0 + h, i0:i0 + w] * float(cell)
    inside = (xx >= X0) & (xx <= X0 + RAMP_TOP_U) & (yy >= Y0) & (yy <= Y1) & \
        ((xx <= X1) | ((yy >= Y0 + RAMP_V[0]) & (yy <= Y0 + RAMP_V[1])))
    return np.where(inside[..., None], lit, 0.0), box


#: Les abords de l'entrée où le HUD affiche le nom du labo (px du bunker : du mur est à
#: la porte et un peu au-delà, sur la largeur de la halle de l'entrée)
ENTRANCE_NAMED = (W, ENTRANCE_AT[1], RAMP_TOP_U + 60.0, ENTRANCE_AT[1] + 2 * ENTRANCE_OFF)


def entrance_box():
    """island.json's `siteBoxes` entry: the entrance's hall and its ramp, where the HUD
    names the lab (« Labo Toxique », not the biome under it, « Ville ») : x0, y0, x1,
    y1 (map px), the site's id"""
    u0, v0, u1, v1 = ENTRANCE_NAMED
    return [int(X0 + u0), int(Y0 + v0), int(X0 + u1), int(Y0 + v1), ID]


def dry_box():
    """island.json's `dryBox` : la mer pas dessinée au-dessus de la fosse ni de la rampe
    de l'entrée (hub-water.ts) : la boîte du bunker prolongée à l'est jusqu'où la rampe
    remonte à DRY_ABOVE px au-dessus de la mer (sous le niveau de la mer, la surface de
    la mer coupait la rampe : le « drap blanc ») ; au bord, la grille des vagues plonge
    sous le sol de l'entrée"""
    u = RAMP_U + (RAMP_TOP_U - RAMP_U) * (DRY_ABOVE - UP) / (SURF - UP)
    return [int(X0), int(Y0), int(math.ceil(X0 + u)), int(Y1)]


# ---- L'export ----

def build(fin, hq, attrs, biomes, props, prop_types, names, roads, cell, height_unit,
          seed=SEED):
    """Le bunker, sa fosse, son entrée, ses tabliers, sa paroi et son décor sur l'île
    exportée (en dernier). Renvoie un dict : hq, attrs, biomes, props, ways ([(points
    px, demi-largeur, style)]), decks (island.json), site, map (les tracés de la
    carte), door (le bout de route), changed"""
    from decks import lay_decks
    from road_surface import even_roads
    h = hq * height_unit
    attrs = attrs.copy()
    biomes = biomes.copy()
    way, changed = lay_ground(h, attrs, biomes, cell, names, roads)
    flag_track(attrs, cell)
    # Les décors de l'île dans le bunker, son pourtour et sur le bout de route retirés
    # (l'ancien bâtiment du labo aussi : race_buildings.py le pose encore)
    from scipy.spatial import cKDTree
    tree = cKDTree(way)
    kept = []
    removed = 0
    old = prop_types.index("toxiclab")
    for p in props:
        x, y = p[1], p[2]
        if p[0] == old or _distance_to_box(np.array(x), np.array(y)) < CLEAR or \
                tree.query((x, y))[0] < WAY_HALF + 20 or \
                (X1 <= x <= X0 + RAMP_TOP_U + 60 and
                 Y0 + RAMP_V[0] - 60 <= y <= Y0 + RAMP_V[1] + 60):
            removed += 1
            continue
        kept.append(p)
    props = kept
    props, decks = lay_decks(props, prop_types, h, attrs, cell, seed, decks=deck_specs())
    outside = [p for p in way if p[0] > X0 + RAMP_TOP_U]
    if len(outside) >= 2:
        even_roads(h, attrs, cell, [np.asarray(outside).tolist()], [WAY_HALF], ["road"],
                   props, prop_types)
    props, _ = WALL_FOLD.clear(props, prop_types)
    rng = np.random.default_rng(seed + 1)
    piers = [q for d in decks for q in d["piers"]]
    props = props + bunker_pieces(prop_types) + barriers(prop_types) + \
        decor(prop_types, rng, piers)
    fin["h"] = np.where(np.isfinite(h), fin["h"] + (h - hq * height_unit), fin["h"]) \
        if fin["h"].shape == h.shape else fin["h"]
    inside = _distance_to_box(*np.meshgrid(np.arange(h.shape[1]) * float(cell),
                                           np.arange(h.shape[0]) * float(cell))) <= 0
    fin["biome"] = np.where(inside, biomes, fin["biome"]).astype(fin["biome"].dtype)
    fin["attrs"] = attrs
    hq = np.round(h / height_unit).astype(np.int16)
    line = top_line()
    ways = [([[round(float(a), 1), round(float(b), 1)] for a, b in line], int(HALF),
             "road"),
            ([[round(float(a), 1), round(float(b), 1)] for a, b in way], WAY_HALF,
             "road")]
    tracks = [ways[0][0]] + [[[round(float(a), 1), round(float(b), 1)] for a, b in part]
                             for part in ground_parts()[1:]] + \
        [[[round(float(p[0]), 1), round(float(p[1]), 1)] for p in d["line"]]
         for d in decks]
    print("labo: bunker (%d, %d)-(%d, %d), fosse %.0f / %.0f / poison %.0f px, %d "
          "décors de l'île retirés, %d tabliers (%s), %d piliers" % (
              X0, Y0, X1, Y1, UP, LOW, POISON, removed, len(decks),
              ", ".join("%s %.0f px" % (d["id"], _along(np.asarray(d["line"])[:, :2])[-1])
                        for d in decks), len(piers)))
    return {"hq": hq, "attrs": attrs, "biomes": biomes, "props": props, "ways": ways,
            "map": tracks, "door": [[round(float(a), 1), round(float(b), 1)]
                                    for a, b in way],
            "decks": decks, "site": site(), "changed": changed}


# ---- La ligne de départ et la grille (un décalque) ----

DECAL_SIZE = 256
CHEQUER = 4.0
GRID_BOX = (11.0, 10.0, 10.0, 2.0)
PAINT = (226, 240, 220)


def decal():
    """La ligne de départ (deux rangées de damiers en travers de la route) et les cases
    de la grille, peintes sur le sol du niveau haut : (image RGBA, entrée du décalque)"""
    from PIL import Image
    lx, ly = start_line()
    x0, y0 = int(lx - 72), int(ly - DECAL_SIZE / 2)
    yy, xx = np.mgrid[0:DECAL_SIZE, 0:DECAL_SIZE]
    x, y = x0 + xx + 0.5, y0 + yy + 0.5
    rgb = np.zeros((DECAL_SIZE, DECAL_SIZE, 3))
    alpha = np.zeros((DECAL_SIZE, DECAL_SIZE))
    across = y - ly
    line = (np.abs(x - lx) <= CHEQUER) & (np.abs(across) <= HALF - 2)
    chequer = ((np.floor((x - lx + CHEQUER) / CHEQUER) +
                np.floor((across + 400) / CHEQUER)) % 2) > 0
    rgb = np.where(line[..., None], np.where(chequer[..., None], 236.0, 28.0), rgb)
    alpha = np.where(line, 255.0, alpha)
    half, ahead, back, wide = GRID_BOX
    for bx, by in grid_places():
        inside = np.abs(y - by) <= half
        front = inside & (x >= bx - ahead) & (x < bx - ahead + wide)
        sides = inside & (np.abs(y - by) > half - wide) & (x >= bx - ahead) & \
            (x < bx - ahead + back)
        paint = front | sides
        rgb = np.where(paint[..., None], np.array(PAINT, float), rgb)
        alpha = np.where(paint, 235.0, alpha)
    out = np.concatenate([rgb, alpha[..., None]], 2)
    image = Image.fromarray(np.clip(np.round(out), 0, 255).astype(np.uint8), "RGBA")
    return image, {"x": x0, "y": y0, "size": DECAL_SIZE, "fade": 0, "bare": True,
                   "smooth": True, "crisp": True}


# ---- La course (races.json) ----

MUSIC = "assets/m4a/pixel-speedster.m4a"
MUSIC_VOLUME = 0.5
#: Le pas de la ligne (px) ; à cette distance du bord au moins (px) ; dans un virage
#: (BEND, BEND_NEAR) pas plus de OUTSIDE px à l'extérieur de l'axe, DECK_INSIDE px à
#: l'intérieur sur un tablier ; la marge d'un point (px) ; sa dérive d'un pas au suivant
#: (px) (lava_race.py)
STEP = 6.0
EDGE = 22.0
BEND = 500.0
BEND_NEAR = 60.0
OUTSIDE = 4.0
DECK_INSIDE = 10.0
MARGIN = 6.0
EASE = 1.5
#: Droit sur l'axe de SEAM_NEAR px avant le haut de la paroi à SEAM_PAST px après ; de
#: FLIGHT_NEAR px avant le tremplin à sa réception (le saut tout droit)
SEAM_NEAR = 70.0
SEAM_PAST = 14.0
SEAM_LANE = 3.0
FLIGHT_NEAR = 140.0
#: Les points de passage dans l'ordre du tour (la ligne de départ la dernière,
#: ajoutée) : (tronçon, sa part) ; ("foot",), ("top",) : juste avant le pli de la
#: paroi, juste après son haut. La spirale : un tous les demi-tours (ses étages à 60
#: px les uns des autres : jamais deux points d'un même intervalle l'un sur l'autre) ;
#: aucun sur la réception du saut
MARKS = [("straight", 0.45), ("labo-spirale", 1 / 3), ("labo-spirale", 2 / 3),
         ("labo-passerelle", 0.45), ("labo-laser", 0.55), ("foot",), ("top",)]
PAST = 10.0
FOOT_BEFORE = 50.0
TOP_AFTER = 2
#: Les rangées de boîtes (tronçon, sa part) ; BOXES par rangée, SPACING px
ROWS = (("straight", 0.12), ("exit", 0.5), ("labo-laser", 0.28), ("top", 0.75))
BOXES = 4
SPACING = 9.0
#: Le mini-plan : un point à plus de OVER_RISE px au-dessus d'un autre à OVER_NEAR px
OVER_RISE = 40.0
OVER_NEAR = 40.0
#: Le dôme : le bunker moins DOME_IN px, la rampe de l'entrée dehors (au-delà de
#: DOME_EAST px du bord ouest, dans sa bande)
DOME_IN = 6.0
DOME_EAST = 1340.0


def _legs(base):
    """Le tour tel qu'il est posé sur l'île exportée, dans l'ordre : [(nom, xy, z,
    demi-largeur)] (les tronçons au sol sur les hauteurs de l'île ; les tabliers tels
    qu'exportés ; le vol du saut ; la voie de la paroi sur sa feuille, à la hauteur de
    son pied ; le haut) ; le pli, l'info"""
    from check_island import _features, height_at, load
    info, heights, _, _, _ = load(base)
    cell = info["cell"]
    fold = group_fold(_features(base))
    assert fold is not None, "no lab wall in features.json (export the island first)"
    decks = {d["id"]: d for d in info.get("decks", [])}

    def ground(name, xy):
        z = np.array([height_at(heights, cell, x, y) for x, y in xy])
        return (name, np.asarray(xy, float), z, HALF)

    def deck(name, prev):
        assert name in decks, "no deck %s on the island" % name
        line = np.asarray(decks[name]["line"], float)
        if np.hypot(*(line[0, :2] - prev)) > np.hypot(*(line[-1, :2] - prev)):
            line = line[::-1]
        return (name, line[:, :2], line[:, 2], decks[name]["half"])

    top = top_line()
    sx, sy = start_line()
    k = int(np.argmin(np.hypot(top[:, 0] - sx, top[:, 1] - sy)))
    if top[k, 0] < sx:
        k -= 1
    straight = np.vstack([[sx, sy], top[k + 1:]])
    tail = np.vstack([top[:k + 1], [sx, sy]])
    out = [ground("straight", straight)]
    out.append(deck("labo-acces", out[-1][1][-1]))
    out.append(deck("labo-spirale", out[-1][1][-1]))
    out.append(ground("exit", exit_line()))
    out.append(deck("labo-passerelle", out[-1][1][-1]))
    a, b = out[-1][1][-1], None
    laser = deck("labo-laser", a)
    b = laser[1][0]
    t = np.linspace(0, 1, 9)[:, None]
    out.append(("flight", a + (b - a) * t,
                out[-1][2][-1] + (laser[2][0] - out[-1][2][-1]) * t[:, 0], HALF))
    out.append(laser)
    out.append(ground("foot", foot_line()))
    full, _ = WALL_FOLD.line(fold)
    xy = full[::4]
    if not np.allclose(xy[-1], full[-1]):
        xy = np.vstack([xy, full[-1]])
    out.append(("wall", xy, np.full(len(xy), float(fold["base"])), WALL_FOLD.half))
    out.append(ground("top", tail))
    return out, fold, info


def _chained(parts):
    """Des tronçons bout à bout (gorge_race.py _chain), l'indice du premier point de
    chacun"""
    from gorge_race import _chain
    starts, done, prev = [], 0, None
    for points, _, _ in parts:
        joined = prev is not None and np.hypot(*(np.asarray(points[0], float) -
                                                 prev)) < 1.5
        starts.append(done - 1 if joined else done)
        done += len(points) - (1 if joined else 0)
        prev = np.asarray(points[-1], float)
    xy, half, z = _chain(parts)
    return xy, half, z, starts


def axis(base):
    """L'axe du tracé depuis la ligne de départ, DÉPLIÉ à la couture du haut de la
    paroi (le haut et la suite reculés de son déplacement : le tour finit alors un
    déplacement avant son début). Un dict : `xy`, `half`, `z`, `s`, `legs` (le premier
    et le dernier px de chaque tronçon), `foot`, `top`, `move`, `fold`, `info`,
    `start`, `flight`"""
    laid, fold, info = _legs(base)
    names = [n for n, _, _, _ in laid]
    cut = names.index("wall")
    a_parts = [(xy, h, z) for _, xy, z, h in laid[:cut + 1]]
    b_parts = [(xy, h, z) for _, xy, z, h in laid[cut + 1:]]
    a_xy, a_half, a_z, a_from = _chained(a_parts)
    b_xy, b_half, b_z, b_from = _chained(b_parts)
    _, move = WALL_FOLD.line(fold)
    move = np.array(move, float)
    assert np.hypot(*(a_xy[-1] + move - b_xy[0])) < 2.0, "the wall's top does not meet"
    xy = np.vstack([a_xy, (b_xy - move)[1:]])
    s = _along(xy)
    starts = list(zip(names[:cut + 1], a_from)) + \
        [(name, len(a_xy) - 1 + k) for name, k in zip(names[cut + 1:], b_from)]
    spans = {}
    for (name, k), nxt in zip(starts, starts[1:] + [(None, len(xy) - 1)]):
        spans[name] = (float(s[min(max(k, 0), len(s) - 1)]), float(s[nxt[1]]))
    return {"xy": xy, "half": np.concatenate([a_half, b_half[1:]]),
            "z": np.concatenate([a_z, b_z[1:]]), "s": s, "legs": spans,
            "foot": spans["wall"][0], "top": spans["wall"][1], "move": move,
            "fold": fold, "info": info, "start": start_line(),
            "flight": spans["flight"]}


def racing_line(base):
    """La ligne de course dépliée (voir `axis`) : un dict `line`, `at`, `off`,
    `length` et ceux de l'axe"""
    from gorge_race import SPACINGS, _curvature, racing_offsets
    ax = axis(base)
    total = ax["s"][-1]
    n = int(round(total / STEP / SPACINGS[0])) * SPACINGS[0]
    at = (np.arange(n) + 0.5) * total / n
    centre = np.stack([np.interp(at, ax["s"], ax["xy"][:, 0]),
                       np.interp(at, ax["s"], ax["xy"][:, 1])], 1)
    k = np.clip(np.searchsorted(ax["s"], at, side="right") - 1, 0, len(ax["s"]) - 2)
    half = ax["half"][k + 1]
    shift = -ax["move"]
    ahead = np.vstack([centre[1:], centre[:1] + shift])
    behind = np.vstack([centre[-1:] - shift, centre[:-1]])
    way = ahead - behind
    way /= np.hypot(*way.T)[:, None]
    normal = np.stack([-way[:, 1], way[:, 0]], 1)
    limit = np.maximum(half - EDGE, SEAM_LANE)
    limit = np.where((at > ax["top"] - SEAM_NEAR) & (at < ax["top"] + SEAM_PAST),
                     SEAM_LANE, limit)
    f0, f1 = ax["flight"]
    jump = (at > f0 - FLIGHT_NEAR) & (at < f1 + 20.0)
    limit = np.where(jump, SEAM_LANE, limit)
    low, high = -limit, limit.copy()
    span = 4

    def lap_at(index):
        return centre[index % n] + (index // n)[:, None] * shift[None, :]

    every = np.arange(n)
    bend = _curvature(lap_at(every - span), centre, lap_at(every + span))
    turn = np.where(np.abs(bend) > 1 / BEND, np.sign(bend), 0)
    reach = int(round(BEND_NEAR / (total / n)))
    for j in range(1, reach + 1):
        for moved in (np.roll(turn, j), np.roll(turn, -j)):
            turn = np.where((turn == 0) & (np.abs(bend) <= 1 / BEND), moved, turn)
    on_deck = np.zeros(n, bool)
    for name, (s0, s1) in ax["legs"].items():
        if name.startswith("labo-"):
            on_deck |= (at >= s0) & (at <= s1)
    out = np.where(on_deck, -DECK_INSIDE, OUTSIDE)
    high = np.where(turn < 0, np.minimum(high, out), high)
    low = np.where(turn > 0, np.maximum(low, -out), low)
    low, high = np.minimum(low, limit), np.maximum(high, -limit)
    low, high = np.maximum(low, -limit), np.minimum(high, limit)
    high = np.maximum(high, low)
    for _ in range(2):
        for j in range(1, 2 * n):
            i, h = j % n, (j - 1) % n
            high[i] = min(high[i], high[h] + EASE)
            low[i] = max(low[i], low[h] - EASE)
        for j in range(2 * n - 1, 0, -1):
            i, h = (j - 1) % n, j % n
            high[i] = min(high[i], high[h] + EASE)
            low[i] = max(low[i], low[h] - EASE)
    high = np.maximum(high, low)
    d = racing_offsets(centre, normal, low, high, shift)
    line = centre + d[:, None] * normal
    loop = np.vstack([line, line[:1] + shift])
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


def overs(line, z, sheet, near=OVER_NEAR, rise=OVER_RISE):
    """Les tronçons de la ligne au-dessus d'un autre (le mini-plan `over` ; la feuille
    de la paroi laissée : dessinée où on la voit)"""
    from scipy.spatial import cKDTree
    over = np.zeros(len(line), bool)
    for i, j in cKDTree(line).query_pairs(near):
        if sheet[0] <= i <= sheet[1] or sheet[0] <= j <= sheet[1]:
            continue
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
    """Le dôme : le bunker moins DOME_IN px, sans la rampe de l'entrée (au-delà de
    DOME_EAST)"""
    x0, y0, x1, y1 = X0 + DOME_IN, Y0 + DOME_IN, X1 - DOME_IN, Y1 - DOME_IN
    e = X0 + DOME_EAST
    r0, r1 = Y0 + RAMP_V[0] - 8, Y0 + RAMP_V[1] + 8
    return [[x0, y0], [x1, y0], [x1, r0], [e, r0], [e, r1], [x1, r1], [x1, y1],
            [x0, y1]]


_CACHE = {}


def race_data(base):
    """L'entrée de races.json de la course (px de l'île)"""
    from gorge_race import _cross
    key = tuple(os.path.getmtime(os.path.join(base, f))
                for f in ("island.json", "features.json"))
    if _CACHE.get("key") == (base, key):
        return json.loads(_CACHE["entry"])
    r = racing_line(base)
    fold, move = r["fold"], r["move"]
    unrolled = r["line"]
    count = len(unrolled)
    at = r["at"]
    past = at > r["top"] + 1e-6
    cut = int(np.argmax(past))
    line = unrolled + np.where(past[:, None], move[None, :], 0.0)
    on_wall = np.flatnonzero((at >= r["foot"] - 1e-6) & ~past)
    sheet = (int(on_wall[0]), cut - 1)
    k = np.clip(np.searchsorted(r["s"], at, side="right") - 1, 0, len(r["s"]) - 2)
    half = r["half"][k + 1]
    z = np.interp(at, r["s"], r["z"])
    z[sheet[0]:cut] = float(fold["base"])
    axis_xy = np.stack([np.interp(at, r["s"], r["xy"][:, 0]),
                        np.interp(at, r["s"], r["xy"][:, 1])], 1)
    axis_real = axis_xy + np.where(past[:, None], move[None, :], 0.0)
    room = half - np.abs(r["off"]) - MARGIN
    t_, d_ = WALL_FOLD.frame(line[sheet[0]:cut, 0], line[sheet[0]:cut, 1])
    seen = WALL_FOLD.drawn(np.stack([t_, d_], 1), fold["rise"])[:, :2]

    def way_at(i):
        j, h = min(i + 1, count - 1), max(i - 1, 0)
        w = axis_xy[j] - axis_xy[h]
        return w / np.hypot(*w)

    def gate(i):
        w = way_at(i)
        nrm = np.array([-w[1], w[0]]) * (half[i] + PAST)
        mid = axis_real[i] + w * STEP / 2
        return [round(float(v), 1) for v in (*(mid - nrm), *(mid + nrm))]

    def index_past(g, after):
        a, b = g[:2], g[2:]
        for i in range(max(after, 1), count):
            if i == cut:
                continue
            if _cross(line[i - 1], line[i], a, b):
                return i
        raise AssertionError("the line misses a checkpoint: %s" % (g,))

    def at_leg(name, share):
        s0, s1 = r["legs"][name]
        return s0 + (s1 - s0) * share

    gates, marks, levels = [], [], []
    for mark in MARKS:
        after = marks[-1] if marks else 0
        if mark[0] == "top":
            i = cut + TOP_AFTER
        elif mark[0] == "foot":
            i = int(np.argmin(np.abs(at - (r["foot"] - FOOT_BEFORE))))
        else:
            i = int(np.argmin(np.abs(at - at_leg(*mark))))
        g = gate(i)
        i = index_past(g, cut if mark[0] == "top" else after)
        gates.append(g)
        marks.append(i)
        levels.append(round(float(z[i]), 1))
    sx, sy = r["start"]
    h0 = half[0] + PAST
    gates.append([sx, sy - h0, sx, sy + h0])
    marks.append(0)
    levels.append(round(float(z[0]), 1))
    boxes, box_levels = [], []
    for name, share in ROWS:
        i = int(np.argmin(np.abs(at - at_leg(name, share))))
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
        # (la place de la pole GRID_FIRST px derrière la ligne, plein ouest :
        # hub-race-data.ts direction 270)
        "start": {"x": sx + GRID_FIRST, "y": sy, "direction": 270},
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
        "over": overs(line, z, sheet),
        "seams": [[cut, round(float(move[0]), 2), round(float(move[1]), 2)]],
        "sheets": [{"from": sheet[0], "to": sheet[1], "h": float(fold["base"]),
                    "seen": [round(float(v), 1) for v in seen.ravel()]}],
    }
    _CACHE["key"] = (base, key)
    _CACHE["entry"] = json.dumps(entry)
    _CACHE["offsets"] = (float(np.abs(r["off"]).max()), r["length"], float(r["s"][-1]))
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
    cut, dx, dy = entry["seams"][0]
    steps = np.hypot(*(np.roll(line, -1, axis=0) - line).T)
    steps[cut - 1] = np.hypot(*(line[cut] - (dx, dy) - line[cut - 1]))
    if steps.max() > STEP + 1.5:
        problems.append("%s: a step of its line of %.1f px" % (ID, steps.max()))
    marks = entry["checkpointIndexes"]
    if marks[-1] != 0 or any(b <= a for a, b in zip(marks[:-2], marks[1:-1])):
        problems.append("%s: its checkpoints' indexes not in lap order" % ID)
    sheet = entry["sheets"][0]
    if any(sheet["from"] - 3 <= m <= sheet["to"] for m in marks):
        problems.append("%s: a checkpoint on the wall's sheet" % ID)
    for k, (g, m) in enumerate(zip(entry["checkpoints"], marks)):
        if not _cross(line[m - 1], line[m], g[:2], g[2:]):
            problems.append("%s: checkpoint %d not crossed at its index" % (ID, k))
        for i in range(1, n):
            if i != cut and abs(i - m) > 30 and n - abs(i - m) > 30 and \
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
    edges = np.array(outline + outline[:1], float)

    def to_dome(p):
        a, b = edges[:-1], edges[1:]
        d = b - a
        t = np.clip(((p[0] - a[:, 0]) * d[:, 0] + (p[1] - a[:, 1]) * d[:, 1]) /
                    np.maximum((d ** 2).sum(1), 1e-9), 0, 1)
        return float(np.hypot(a[:, 0] + t * d[:, 0] - p[0],
                              a[:, 1] + t * d[:, 1] - p[1]).min())

    tight = [p for p in line[::4] if not inside(outline, p[0], p[1])
             or to_dome(p) < DOME_ROOM]
    if tight:
        problems.append("%s: %d points of its line out of its dome or against it" % (
            ID, len(tight)))
    for x, y in entry["grid"] + entry["boxes"]:
        if not inside(outline, x, y):
            problems.append("%s: a grid's place or an item box out of its dome" % ID)
            break
    if len(entry["boxes"]) != len(ROWS) * BOXES:
        problems.append("%s: %d item boxes" % (ID, len(entry["boxes"])))
    door = P(RAMP_TOP_U, sum(RAMP_V) / 2)
    if inside(outline, *door):
        problems.append("%s: its door inside its dome" % ID)
    off, length, total = _CACHE["offsets"]
    report = "%s: %d line points (%.0f px, the axis %.0f; up to %.0f px off it), %d " \
        "checkpoints, %d item boxes, %d stretches over another; between two " \
        "checkpoints the line %.0f px over itself at most; %d traps" % (
            ID, n, length, total, off, len(marks), len(entry["boxes"]),
            len(entry["over"]), worst, len(traps()))
    return problems, report


def view(base, out):
    """La ligne sur le bunker (ses points de passage, boîtes, pièges, dôme), sur le
    relief"""
    from PIL import Image, ImageDraw
    from check_island import load
    info, heights, attrs, _, _ = load(base)
    cell = info["cell"]
    entry = race_data(base)
    scale = 0.6
    j0, j1 = int(Y0 // cell) - 2, int(Y1 // cell) + 3
    i0, i1 = int(X0 // cell) - 2, int((X0 + RAMP_TOP_U) // cell) + 8
    sub = heights[j0:j1, i0:i1]
    lava = (attrs[j0:j1, i0:i1] & A_LAVA) > 0
    g = np.clip((sub - POISON) / (SURF - POISON + 20), 0, 1)
    rgb = np.stack([40 + 160 * g, 40 + 160 * g, 46 + 160 * g], -1)
    rgb[lava] = (60, 200, 60)
    img = Image.fromarray(rgb.astype(np.uint8)).resize(
        (int((i1 - i0) * cell * scale), int((j1 - j0) * cell * scale)), Image.NEAREST)
    draw = ImageDraw.Draw(img)

    def at(p):
        return ((p[0] - i0 * cell) * scale, (p[1] - j0 * cell) * scale)

    for d in info.get("decks", []):
        if d["id"].startswith("labo-"):
            pts = [at(p[:2]) for p in d["line"]]
            draw.line(pts, fill=(150, 150, 220), width=int(2 * d["half"] * scale))
    line = np.array(entry["line"]).reshape(-1, 2)
    over = np.zeros(len(line), bool)
    for a, b in entry["over"]:
        over[a:b + 1] = True
    for k, (a, b) in enumerate(zip(line[:-1], line[1:])):
        if np.hypot(*(b - a)) < 60:
            draw.line([at(a), at(b)], fill=(255, 255, 255) if over[k] else
                      (255, 210, 60), width=2)
    for g_ in entry["checkpoints"]:
        draw.line([at(g_[:2]), at(g_[2:])], fill=(90, 220, 255), width=2)
    for x, y in entry["boxes"]:
        draw.rectangle([at((x - 3, y - 3)), at((x + 3, y + 3))], fill=(255, 90, 160))
    for trap in traps():
        rr = trap["radius"]
        x, y = trap["x"], trap["y"]
        draw.ellipse([at((x - rr, y - rr)), at((x + rr, y + rr))], outline=(255, 80, 80))
    dome_ = np.array(entry["dome"]).reshape(-1, 2)
    draw.polygon([at(p) for p in dome_], outline=(200, 80, 200))
    img.save(out)


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if "--texture" in sys.argv:
        print("wrote %s" % WALL_FOLD.write_texture(RISE))
        sys.exit(0)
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


def check_wall(info, heights, props, groups):
    """check_island.py's : la paroi du puits (wall_fold.py check : son pied et son
    rebord de niveau, sa voie dans sa feuille, rien sur son chemin), le poison teint
    dans island.json, la fosse sans mer : (problèmes, compte rendu)"""
    fold = group_fold(groups)
    types = info["propTypes"]
    problems, report = WALL_FOLD.check(fold, heights, info["cell"], props, types)
    if fold is not None and (abs(fold["base"] - LOW) > 0.5 or abs(fold["rise"] - RISE) >
                             0.5):
        problems.append("%s: the wall from %.1f up %.1f (not %.0f, %.0f)" % (
            ID, fold["base"], fold["rise"], LOW, RISE))
    if lava_tint() not in info.get("lavaTints", []):
        problems.append("%s: its poison's tint not in island.json" % ID)
    if pit() not in info.get("pits", []):
        problems.append("%s: its pit not in island.json's pits" % ID)
    if entrance_box() not in info.get("siteBoxes", []):
        problems.append("%s: its entrance's ramp not in island.json's siteBoxes (the "
                        "HUD would name it after the biome)" % ID)
    return problems, "; ".join(report.values())
