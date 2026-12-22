"""
La Soirée de Gala (« Soirée de Gala », id `gala`) : le deuxième circuit INTÉGRÉ À
L'ÎLE dans un bâtiment (cadrage du joueur, docs/nuit/backlog.md section 4.2 ; son
illustration docs/nuit/circuits-references/gala.png). Il remplace la carte à part du
même nom (ses records et ses coupes gardent l'id).

- **Le domaine** (`BOX`, 1 200 x 1 320 px) dans le pré au nord-est de la route, où
  était l'ancien palais (`galapalace`, encore posé par race_buildings.py puis retiré
  ici avec l'ancien jardin, pour que les décors tirés au hasard ailleurs ne bougent
  pas) : son sol aplani à FLOOR_H (un anneau le raccorde au terrain).
- **Le palais** au sud du domaine : deux ailes de 480 x 420 px (murs de pierre crème,
  fenêtres hautes allumées la nuit, toit à la Mansard et ses lucarnes, des pavillons
  aux coins) de part et d'autre de la cour d'honneur (240 px) ouverte au sud sur
  l'allée qui vient de la route (`way`). L'aile ouest : la salle de bal (son damier,
  ses lustres, sa verrière, son grand escalier, les danseurs) ; l'aile est : la
  grande salle de banquet (ses longues tables) et la galerie des glaces. Des portes
  monumentales (deux sections : 120 px) laissent passer la piste.
- **Le jardin à la française** au nord : parterres de broderie autour du grand
  bassin, deux bassins au bord de la terrasse, la colonnade au nord, le labyrinthe de
  haies et les gloriettes sous leurs guirlandes à l'est, des ifs taillés, des
  statues, des lanternes.
- **Le tracé** (`TRACK`) : une boucle fermée de 3 878 px, demi-largeur HALF. Le
  départ plein est sur le tapis rouge de la cour, entre les deux tribunes ; l'aile
  est (la salle de banquet vers l'est, le demi-tour, la galerie vers l'ouest) ; la
  sortie au nord dans le jardin, la ligne droite du labyrinthe, la chicane autour de
  la fontaine d'Apollon devant la colonnade, la ligne droite de l'ouest ; l'entrée
  dans la salle de bal par le nord, son S autour de la piste de danse, la sortie à
  l'est sur le tapis rouge.
- **La course** (`race_data`, races.json : circuit_races.py `island_only`) : faite de
  l'île exportée comme celle de l'usine (sa ligne K1999, ses points de passage, ses
  boîtes, son dôme : le domaine, qui ferme la cour et le jardin pendant la course).

Tout est fait EN DERNIER de l'export (`build`, après l'usine) : rien d'autre ne bouge
que le domaine, son allée et l'ancien jardin retiré. Le site de la course est mis
sur sa ligne de départ (`site`) dans island.json seulement (SITES garde l'ancien
point : les routes, les panneaux et les plateaux ne bougent pas).

Ses nombres au hasard : SEED + 9800.

usage : .venv/bin/python tools/hub/gala_palace.py [dossier de l'île] [--view out.png]
"""

import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from decks import centre_line  # noqa: E402

SEED = 1987 + 9800
ID = "gala"
NAME = "Soirée de Gala"
A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 0x10, 0x20, 0x40, 0x80
#: Un px de carte par unité de modèle à l'échelle 100 (island1_map.py HUB_PROP_SCALE)
UNIT = 1.5

#: Le domaine (px de carte : x0, y0, x1, y1) ; l'anneau où le terrain rejoint son sol
#: (px) ; la marge autour où les décors de l'île sont retirés (px)
BOX = (8900.0, 13960.0, 10100.0, 15280.0)
X0, Y0, X1, Y1 = BOX
RING = 96.0
CLEAR = 24.0
#: Une section de mur (px) ; le palais : la profondeur de ses ailes (px, au sud du
#: domaine), la largeur d'une aile (px) ; la cour d'honneur entre elles
SECTION = 60.0
WING_DEEP = 420.0
WING_WIDE = 480.0
PALACE_V = Y1 - Y0 - WING_DEEP
WEST_WING = (0.0, PALACE_V, WING_WIDE, Y1 - Y0)
EAST_WING = (X1 - X0 - WING_WIDE, PALACE_V, X1 - X0, Y1 - Y0)
COURT = (WING_WIDE, PALACE_V, X1 - X0 - WING_WIDE, Y1 - Y0)
#: La cloison de l'aile est entre la salle de banquet (au sud) et la galerie (au nord)
#: (v, de u à u) ; les garde-corps dorés de la salle de bal (px de la salle : leurs
#: segments, de part et d'autre de la piste de danse)
PARTITION = (1100.0, 720.0, 950.0)

#: Le bout de route de la route de l'île à la cour (sa demi-largeur ; il entre dans la
#: cour de WAY_IN px) ; la grille de la cour, au sud, ouverte au milieu
WAY_HALF = 26
WAY_IN = 70.0
DOOR = (X0 + 600.0, Y1)


def P(u, v, r=None):
    """Un point du domaine (u vers l'est, v vers le sud, px depuis son coin nord-ouest)
    en px de carte, son rayon d'arrondi"""
    return (X0 + u, Y0 + v) + ((float(r),) if r else ())


#: Le tracé : une boucle fermée depuis la ligne de départ (plein est sur le tapis rouge)
HALF = 40.0
CARPET_V = 1200.0
TRACK = [P(600, CARPET_V),
         # (l'aile est : la salle de banquet vers l'est, le demi-tour, la galerie vers
         # l'ouest, la porte du nord)
         P(1110, CARPET_V, 100), P(1110, 1000, 100), P(840, 1000, 70),
         # (le jardin : la ligne droite du labyrinthe, la chicane devant la colonnade
         # autour de la fontaine d'Apollon, la ligne droite de l'ouest)
         P(840, 170, 100), P(680, 170, 70), P(610, 280, 70), P(470, 280, 70),
         P(400, 170, 70), P(240, 170, 100),
         # (la salle de bal : la porte du nord, le S autour de la piste de danse, la
         # porte de l'est)
         P(240, 990, 65), P(100, 990, 70), P(100, CARPET_V, 80),
         P(600, CARPET_V)]
#: Les portes que la piste traverse (deux sections ouvertes : leur milieu, u ou v
#: selon le mur) : le mur ouest de l'aile est, le mur nord de l'aile est, le mur nord
#: de l'aile ouest, le mur est de l'aile ouest
DOORS = {"east-west": CARPET_V, "east-north": 840.0, "west-north": 240.0,
         "west-east": CARPET_V}
#: L'ouverture d'une porte (px, entre ses jambages ; hub-props.ts PALAIS.door.half :
#: 2 x 17 unités x 1,5) : ~6 karts, la ligne de course (à HALF - EDGE de l'axe au plus)
#: y passe avec sa marge ; 120 px avant le 2026-12-22 (deux sections ouvertes)
DOOR_OPEN = 51.0
#: La ligne de départ (u), la grille (race.service.ts getGrid : 8 places, deux
#: colonnes, la pole au nord)
START_U = 650.0
GRID_FIRST = 16.0
GRID_ROW = 20.0
GRID_OFFSET = 10.0
GRID_SIDE = 22.0


def track_line():
    """L'axe du tracé (px de carte, un point tous les 16 px au plus), un tour depuis
    la ligne de départ"""
    pts = list(TRACK)
    pts[0] = P(START_U, CARPET_V)
    pts[-1] = P(START_U, CARPET_V)
    return centre_line(pts)


def _along(xy):
    return np.r_[0, np.cumsum(np.hypot(*np.diff(xy, axis=0).T))]


def start_line():
    """Le milieu de la ligne de départ (px de carte) ; la course part plein est"""
    return (X0 + START_U, Y0 + CARPET_V)


def grid_places():
    """Les 8 places de la grille derrière la ligne (la pole au nord, à gauche)"""
    lx, ly = start_line()
    return [(lx - GRID_FIRST - (k // 2) * GRID_ROW - (k % 2) * GRID_OFFSET,
             ly + (-GRID_SIDE if k % 2 == 0 else GRID_SIDE)) for k in range(8)]


def site(h=None, cell=16):
    """L'entrée island.json de la course : son arche sur la ligne de départ"""
    x, y = start_line()
    return {"id": ID, "name": NAME, "kind": "race", "x": int(x), "y": int(y),
            "h": FLOOR_H}


#: Le sol du domaine (px) : la médiane du terrain sous lui (posé par `build`, gardé
#: ici pour les contrôles)
FLOOR_H = 67.0


# ---- Le domaine sur le terrain : son sol, l'allée, l'ancien jardin retiré ----

#: L'ancien palais (race_buildings.py, encore posé) : le rayon autour de lui où
#: l'ancien jardin (gala_gardens.py) est retiré : ses haies, sa fontaine (`tourplace`
#: 2), ses pièces (`galaprop`, toutes à lui) ; ses décalques et sa lumière remplacés
OLD_GARDEN = 720.0
#: Les plantes et petites choses retirées du domaine et de l'allée (toutes : le
#: domaine est entièrement dessiné)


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


def way_line(roads):
    """L'allée de la route de l'île la plus proche jusque dans la cour par sa grille
    (px de carte, un point tous les 16 px au plus)"""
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
    outside = (DOOR[0], Y1 + 90.0)
    inside = (DOOR[0], Y1 - WAY_IN)
    return centre_line([tuple(start), outside + (80.0,), inside])


def lay_floor(h, attrs, biomes, cell, names, roads):
    """Le domaine sur le terrain : son sol plat à FLOOR_H, l'anneau qui le rejoint en
    douceur (RING ; ni sur une route ni dans l'eau, ni à moins de 48 px d'une route),
    le sol de la ville dessous (le décalque le peint) ; l'allée jusqu'à la cour, en
    pente douce de la route au sol. Renvoie l'allée et les points changés"""
    from scipy import ndimage
    from scipy.spatial import cKDTree
    rows, cols = h.shape
    yy, xx = np.mgrid[0:rows, 0:cols]
    x, y = xx * float(cell), yy * float(cell)
    d = _distance_to_box(x, y)
    road = (attrs & A_ROAD) > 0
    water = (attrs & (A_WATER | A_LAVA | A_BRIDGE)) > 0
    near = (d < RING) & ~water
    near &= ndimage.distance_transform_edt(~road) * cell > 48
    t = np.clip(d / RING, 0, 1)
    ease = t * t * (3 - 2 * t)
    before = h.copy()
    h[near] = FLOOR_H + (h[near] - FLOOR_H) * ease[near]
    inside = d <= 0
    biomes[inside] = names.index("city")
    attrs[inside] &= ~np.uint8(A_WATER | A_LAVA | A_BRIDGE | A_ROAD)
    # L'allée : de la route à la cour, sa pente adoucie
    way = way_line(roads)
    s = _along(way)
    z0 = float(before[int(round(way[0][1] / cell)), int(round(way[0][0] / cell))])
    span = max(1.0, s[-1] - WAY_IN)
    profile = np.where(s < span, z0 + (FLOOR_H - z0) * np.clip(s / span, 0, 1),
                       FLOOR_H)
    pts = np.stack([x.ravel(), y.ravel()], 1)
    box = (x.ravel() > way[:, 0].min() - 80) & (x.ravel() < way[:, 0].max() + 80) & \
        (y.ravel() > way[:, 1].min() - 80) & (y.ravel() < way[:, 1].max() + 80)
    idx = np.flatnonzero(box)
    dist, k = cKDTree(way).query(pts[idx])
    flat = dist < WAY_HALF + 10
    blend = (dist >= WAY_HALF + 10) & (dist < WAY_HALF + 48)
    hv = h.ravel()
    hv[idx[flat]] = profile[k[flat]]
    w = (dist[blend] - WAY_HALF - 10) / 38.0
    w = w * w * (3 - 2 * w)
    hv[idx[blend]] = profile[k[blend]] + (hv[idx[blend]] - profile[k[blend]]) * w
    on_way = idx[(dist < WAY_HALF) & ~inside.ravel()[idx]]
    av = attrs.ravel()
    av[on_way] |= np.uint8(A_ROAD)
    changed = np.abs(h - before) > 0.05
    return way, changed


def flag_track(attrs, cell):
    """Le drapeau de route sous le tracé (sa demi-largeur : la course sait qu'on est
    sur la piste, hub-race.ts isRoad ; pas de ruban de route, le décalque le peint)"""
    from scipy.spatial import cKDTree
    j0, j1 = int(Y0 // cell), int(Y1 // cell) + 1
    i0, i1 = int(X0 // cell), int(X1 // cell) + 1
    jj, ii = np.mgrid[j0:j1, i0:i1]
    pts = np.stack([ii.ravel() * float(cell), jj.ravel() * float(cell)], 1)
    line = track_line()
    dense = np.vstack([np.linspace(a, b, 9)[:-1] for a, b in zip(line[:-1], line[1:])] +
                      [line[-1:]])
    dist, _ = cKDTree(dense).query(pts)
    on = dist <= HALF
    attrs[jj.ravel()[on], ii.ravel()[on]] |= np.uint8(A_ROAD)


# ---- Les pièces : le palais, le jardin, le décor ----

def facing(dx, dy):
    """Comme island1_map.facing : la rotation qui tourne l'avant d'un modèle vers
    (dx, dy) (degrés)"""
    return math.degrees(math.atan2(-dx, -dy)) % 360


def along(dx, dy):
    """La rotation qui couche l'axe x d'un modèle le long de (dx, dy) (degrés)"""
    return math.degrees(math.atan2(-dy, dx)) % 360


#: Les pièces du palais (`palaisprop`, hub-props.ts PALAIS : une variante chacune)
WALL, DOORWAY, CORNER, ROOF, GLASS, CHANDELIER, TABLE, RAIL = 1, 2, 4, 8, 16, 32, 64, 128
STAIR, GLORIETTE, COLONNADE, GARLAND, BASIN, PARTITION_WALL = 256, 512, 1024, 2048, 4096, 8192
WAITER, DANCERS = 16384, 32768
#: Une travée du toit (px), les travées vitrées de la verrière (u, v de leur milieu)
BAY = (120.0, 105.0)
#: Un garde-corps doré (px : la section du modèle à l'échelle 100)
RAIL_PX = 60.0
#: galaprop (gala_gardens.py), tourplace (sa fontaine)
STATUE, YEW, ORANGE, LANTERN, POOL, URN = 1, 2, 4, 8, 16, 32
FOUNTAIN = 2


def _walls(pal, wing, doors):
    """Les murs d'une aile (u0, v0, u1, v1 du domaine), leurs portes : {côté: milieu
    de la porte} ; une porte prend la place de deux sections (sa pièce, deux sections
    de large, son ouverture resserrée par ses jambages : DOOR_OPEN px) ; les pavillons
    de ses coins"""
    u0, v0, u1, v1 = wing
    out = []
    nx = int(round((u1 - u0) / SECTION))
    ny = int(round((v1 - v0) / SECTION))

    def open_at(side, mid):
        m = doors.get(side)
        return m is not None and abs(mid - m) < SECTION

    for k in range(nx):
        u = u0 + SECTION * (k + 0.5)
        if not open_at("north", u):
            out.append([pal, X0 + u, Y0 + v0, 100, 0, WALL])
        if not open_at("south", u):
            out.append([pal, X0 + u, Y0 + v1, 100, 180, WALL])
    for k in range(ny):
        v = v0 + SECTION * (k + 0.5)
        if not open_at("west", v):
            out.append([pal, X0 + u0, Y0 + v, 100, 90, WALL])
        if not open_at("east", v):
            out.append([pal, X0 + u1, Y0 + v, 100, 270, WALL])
    for side, m in doors.items():
        u, v, rot = {"north": (m, v0, 0), "south": (m, v1, 180),
                     "west": (u0, m, 90), "east": (u1, m, 270)}[side]
        out.append([pal, X0 + u, Y0 + v, 100, rot, DOORWAY])
    for u, v in ((u0, v0), (u1, v0), (u1, v1), (u0, v1)):
        out.append([pal, X0 + u, Y0 + v, 100, 0, CORNER])
    # (le toit : ses travées, la verrière au-dessus de la salle de bal)
    for i in range(int(round((u1 - u0) / BAY[0]))):
        for j in range(int(round((v1 - v0) / BAY[1]))):
            u, v = u0 + BAY[0] * (i + 0.5), v0 + BAY[1] * (j + 0.5)
            glass = wing is WEST_WING and 1 <= i <= 2 and 1 <= j <= 2
            out.append([pal, X0 + u, Y0 + v, 100, 0, GLASS if glass else ROOF])
    return out


def palace_pieces(prop_types):
    """Les murs, les portes, les pavillons, les toits, la cloison de l'aile est :
    [type, x, y, échelle, rotation, variante]"""
    pal = prop_types.index("palaisprop")
    out = _walls(pal, WEST_WING, {"north": DOORS["west-north"],
                                  "east": DOORS["west-east"]})
    out += _walls(pal, EAST_WING, {"north": DOORS["east-north"],
                                   "west": DOORS["east-west"]})
    # (la cloison entre la salle de banquet et la galerie)
    v, a, b = PARTITION
    n = int(round((b - a) / SECTION))
    for k in range(n):
        out.append([pal, X0 + a + SECTION * (k + 0.5), Y0 + v, 100, 0, PARTITION_WALL])
    return [[p[0], int(round(p[1])), int(round(p[2])), *p[3:]] for p in out]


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


def inner_edge(s0, s1, off):
    """La ligne à `off` px de l'axe du tracé, du côté de l'intérieur de la boucle
    (la gauche de son sens), de s0 à s1 px le long (px de carte)"""
    xy = track_line()
    s = _along(xy)
    way = np.gradient(xy, axis=0)
    way /= np.hypot(*way.T)[:, None]
    left = np.stack([way[:, 1], -way[:, 0]], 1)
    keep = (s >= s0) & (s <= s1)
    line = (xy + left * off)[keep]
    # (un point tous les ~40 px)
    a = _along(line)
    n = max(2, int(math.ceil(a[-1] / 40)) + 1)
    t = np.linspace(0, a[-1], n)
    return np.stack([np.interp(t, a, line[:, 0]), np.interp(t, a, line[:, 1])], 1)


def _s_at(u, v):
    """La distance le long du tracé (px) de son point le plus proche de (u, v)"""
    xy = track_line()
    k = int(np.argmin(np.hypot(xy[:, 0] - X0 - u, xy[:, 1] - Y0 - v)))
    return float(_along(xy)[k])


def barriers(prop_types):
    """Ce qui ferme les raccourcis : les haies taillées le long du bord intérieur du
    tracé dans le jardin (des portes nord de l'aile est à celle de l'aile ouest,
    jusqu'à leurs jambages), le garde-corps doré de la piste de danse, la balustrade
    entre la cour et le jardin, la grille de la cour (ouverte sur l'allée)"""
    hedge = prop_types.index("hedge")
    pal = prop_types.index("palaisprop")
    out = []
    # (le jardin : de la porte nord de l'aile est à celle de l'aile ouest)
    s0 = _s_at(840, PALACE_V - 10)
    s1 = _s_at(240, PALACE_V - 10)
    edge = inner_edge(s0, s1, HALF + 7)
    a_jamb = P(DOORS["east-north"] - SECTION, PALACE_V - 2)
    b_jamb = P(DOORS["west-north"] + SECTION, PALACE_V - 2)
    line = np.vstack([[a_jamb], edge, [b_jamb]])
    out += _line_pieces(hedge, None, line, 30.0, 16 * UNIT, 70, 160)
    # (la piste de danse : le garde-corps au nord du tapis rouge, jusqu'au jambage de
    # la porte est de la salle de bal)
    v = CARPET_V - HALF - 5
    out += _line_pieces(pal, RAIL, [P(100 + HALF + 2, v),
                                    P(WING_WIDE - 14, v),
                                    P(WING_WIDE - 2, DOORS["west-east"] - SECTION)],
                        RAIL_PX, RAIL_PX)
    # (la balustrade de la terrasse, entre la cour et le jardin)
    out += _line_pieces(pal, RAIL, [P(WING_WIDE, PALACE_V + 4),
                                    P(X1 - X0 - WING_WIDE, PALACE_V + 4)],
                        RAIL_PX, RAIL_PX)
    # (la grille de la cour au sud, ouverte sur l'allée)
    for a, b in ((WING_WIDE, DOOR[0] - X0 - WAY_HALF - 8),
                 (DOOR[0] - X0 + WAY_HALF + 8, X1 - X0 - WING_WIDE)):
        out += _line_pieces(pal, RAIL, [P(a, Y1 - Y0 - 3), P(b, Y1 - Y0 - 3)],
                            RAIL_PX, RAIL_PX)
    return out


def maze_hedges(prop_types, rng):
    """Le labyrinthe de haies à l'est du jardin : CELLS x CELLS_V cases de MAZE_CELL
    px, creusé au hasard (un parcours en profondeur), ses entrées à l'ouest et au sud"""
    hedge = prop_types.index("hedge")
    u0, v0 = MAZE[0], MAZE[1]
    nx, ny = MAZE[2], MAZE[3]
    c = MAZE_CELL
    walls_h = np.ones((ny + 1, nx), bool)   # (au nord de la case j, i)
    walls_v = np.ones((ny, nx + 1), bool)   # (à l'ouest de la case j, i)
    seen = np.zeros((ny, nx), bool)
    stack = [(0, 0)]
    seen[0, 0] = True
    while stack:
        j, i = stack[-1]
        nbrs = [(j + dj, i + di) for dj, di in ((1, 0), (-1, 0), (0, 1), (0, -1))
                if 0 <= j + dj < ny and 0 <= i + di < nx and not seen[j + dj, i + di]]
        if not nbrs:
            stack.pop()
            continue
        nj, ni = nbrs[int(rng.integers(len(nbrs)))]
        if nj != j:
            walls_h[max(j, nj), i] = False
        else:
            walls_v[j, max(i, ni)] = False
        seen[nj, ni] = True
        stack.append((nj, ni))
    # (ses entrées : à l'ouest de la case du milieu, au sud de la dernière)
    walls_v[ny // 2, 0] = False
    walls_h[ny, nx - 1] = False
    walls_h[0, nx // 2] = False
    out = []
    for j in range(ny + 1):
        for i in range(nx):
            if walls_h[j, i]:
                out += _line_pieces(hedge, None, [P(u0 + i * c, v0 + j * c),
                                                  P(u0 + (i + 1) * c, v0 + j * c)],
                                    36.0, 16 * UNIT, 70, 160)
    for j in range(ny):
        for i in range(nx + 1):
            if walls_v[j, i]:
                out += _line_pieces(hedge, None, [P(u0 + i * c, v0 + j * c),
                                                  P(u0 + i * c, v0 + (j + 1) * c)],
                                    36.0, 16 * UNIT, 70, 160)
    return out


#: Le labyrinthe (u, v de son coin nord-ouest, cases en u, en v) ; sa case (px)
MAZE = (920.0, 420.0, 4, 6)
MAZE_CELL = 66.0
#: La fontaine d'Apollon (u, v ; son échelle), devant la colonnade
APOLLO = (540.0, 150.0, 250)
#: Le grand bassin au milieu des parterres (u, v ; son échelle)
GRAND_POOL = (540.0, 560.0, 260)
#: Les parterres de broderie autour du grand bassin (u0, u1, v0, v1)
PARTERRES = [(310.0, 500.0, 360.0, 530.0), (580.0, 770.0, 360.0, 530.0),
             (310.0, 500.0, 590.0, 760.0), (580.0, 770.0, 590.0, 760.0)]
#: Les gloriettes sous leurs guirlandes (u, v)
GLORIETTES = [(985.0, 150.0), (1110.0, 270.0)]


def decor(prop_types, rng):
    """Le décor du domaine : tribunes, drapeaux, lustres, tables, escalier, danseurs,
    serveurs ; bassins, fontaines, parterres, statues, ifs, orangers, lanternes,
    colonnade, gloriettes et guirlandes"""
    out = []

    def add(kind, variant, u, v, scale, rot):
        x, y = X0 + u, Y0 + v
        if isinstance(rot, tuple):
            rot = facing(*rot)
        out.append([prop_types.index(kind), int(round(x)), int(round(y)), int(scale),
                    int(round(rot)) % 360] + ([] if variant is None else [variant]))

    # --- La cour d'honneur : les tribunes de part et d'autre du tapis rouge, les
    # drapeaux à damier, la tour de chronométrage
    add("tinastand", 1, 600, CARPET_V - 100, 105, 0)
    add("tinastand", 4, 528, CARPET_V + 88, 80, 180)
    add("tinastand", 4, 672, CARPET_V + 88, 80, 180)
    add("tinaprop", 4, 520, CARPET_V - 56, 100, 0)
    add("tinaprop", 4, 520, CARPET_V + 56, 100, 0)
    add("galaprop", LANTERN, 700, CARPET_V - 52, 125, 0)
    add("galaprop", LANTERN, 700, CARPET_V + 52, 125, 0)
    for u in (500, 700):
        add("galaprop", YEW, u, PALACE_V + 22, 110, 0)
    # --- La salle de bal (aile ouest) : les lustres sous la verrière et au-dessus de
    # la piste, le grand escalier contre le mur nord, les danseurs sur la piste de
    # danse, les buffets, les serveurs
    for u, v in ((150, 960), (330, 1095), (210, 1095), (440, 1095), (300, 1200),
                 (100, 1110), (420, 960)):
        add("palaisprop", CHANDELIER, u, v, 100, 0)
    add("palaisprop", STAIR, 390, PALACE_V + 34, 100, 180)
    for k, (u, v) in enumerate(((190, 1070), (250, 1110), (320, 1060), (380, 1115),
                                (430, 1065), (290, 1130))):
        add("palaisprop", DANCERS, u, v, 100, int(rng.integers(0, 360)))
    add("palaisprop", TABLE, 32, 1100, 70, 90)
    add("palaisprop", TABLE, 300, PALACE_V + 22, 80, 0)
    for u, v in ((40, 1290), (200, 1290), (360, 1290), (40, 930), (300, 960)):
        add("palaisprop", WAITER, u, v, 100, (0, -1) if v > 1100 else (0, 1))
    # --- L'aile est : la grande salle de banquet (ses longues tables le long du mur
    # sud), la galerie (ses orangers, ses serveurs), les lustres
    for u in (790, 900, 1010):
        add("palaisprop", TABLE, u, 1284, 100, 0)
    for u in (790, 900):
        add("palaisprop", TABLE, u, 1130, 80, 0)
    for u, v in ((790, 1200), (930, 1200), (1060, 1200), (1110, 1100), (940, 1000),
                 (1060, 1000), (790, 1050)):
        add("palaisprop", CHANDELIER, u, v, 100, 0)
    for u in (760, 900, 1020):
        add("galaprop", ORANGE, u, PALACE_V + 22, 115, 0)
    # (ceux de la salle de banquet : des serveurs qui la traversent, `walkers` ; le
    # tirage gardé, les autres décors du domaine ne bougent pas)
    for u, v in ((850, 1250), (960, 1252), (1170, 1290), (1170, 960), (740, 1060)):
        rot = int(rng.integers(0, 360))
        if (u, v) not in ((850, 1250), (960, 1252)):
            add("palaisprop", WAITER, u, v, 100, rot)
    # --- Le jardin : la terrasse et ses deux bassins, le grand bassin et ses
    # parterres, la fontaine d'Apollon devant la colonnade
    for u in (390, 690):
        add("palaisprop", BASIN, u, PALACE_V - 46, 100, 0)
    add("galaprop", POOL, GRAND_POOL[0], GRAND_POOL[1], GRAND_POOL[2], 0)
    add("tourplace", FOUNTAIN, APOLLO[0], APOLLO[1], APOLLO[2], 0)
    for k in range(5):
        u = 400 + k * 70
        add("palaisprop", COLONNADE, u, 52, 100, 0)
    for u0, u1, v0, v1 in PARTERRES:
        uc, vc = (u0 + u1) / 2, (v0 + v1) / 2
        for du, dv in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            add("galaprop", YEW, uc + du * ((u1 - u0) / 2 - 8),
                vc + dv * ((v1 - v0) / 2 - 8), 110, 0)
        add("galaprop", URN, uc, vc, 130, 0)
    # (les statues autour du grand bassin, face à lui ; les lanternes aux allées)
    gu, gv = GRAND_POOL[:2]
    for k in range(4):
        a = math.radians(45 + 90 * k)
        du, dv = math.sin(a) * 64, math.cos(a) * 64
        add("galaprop", STATUE, gu + du, gv + dv, 130, (-du, -dv))
    for u, v in ((540, 350), (540, 790), (300, 560), (780, 560)):
        add("galaprop", LANTERN, u, v, 130, 0)
    # (le long des lignes droites, dehors : lanternes et ifs en alternance ; à
    # l'ouest, une allée d'orangers)
    for k, v in enumerate(range(260, 880, 62)):
        add("galaprop", LANTERN if k % 2 else YEW, 840 + HALF + 14, v, 125 if k % 2
            else 115, 0)
        add("galaprop", LANTERN if k % 2 else ORANGE, 240 - HALF - 14, v, 125, 0)
    for v in range(280, 880, 80):
        add("galaprop", YEW, 70, v, 120, 0)
        add("galaprop", STATUE if v % 160 == 120 else URN, 130, v + 40, 120,
            (1, 0))
    # (les ifs du nord, le long de la colonnade)
    for u in list(range(60, 380, 50)) + list(range(720, 1180, 50)):
        add("galaprop", YEW, u, 40, 115, 0)
    # (les gloriettes et leurs guirlandes, à l'est, au nord du labyrinthe)
    for u, v in GLORIETTES:
        add("palaisprop", GLORIETTE, u, v, 100, 0)
    for (u, v, rot) in ((1050, 90, 0), (1050, 210, 0), (930, 230, 90), (1170, 160, 90),
                        (1050, 340, 0), (930, 330, 90)):
        add("palaisprop", GARLAND, u, v, 100, rot)
    # (des guirlandes le long du tapis rouge, au-dessus des tribunes)
    add("palaisprop", GARLAND, 600, PALACE_V + 14, 100, 0)
    return out


def build(fin, hq, attrs, biomes, props, prop_types, names, roads, cell, height_unit,
          seed=SEED):
    """Le domaine, son palais, son jardin et son décor sur l'île exportée (en
    dernier). Renvoie un dict : hq, attrs, biomes, props, ways ([(points px,
    demi-largeur, style)]), map (le tracé pour la carte), door (l'allée), site,
    halls, decals (fin["gala_decals"] remplacés), changed"""
    from road_surface import even_roads
    from scipy.spatial import cKDTree
    h = hq * height_unit
    attrs = attrs.copy()
    biomes = biomes.copy()
    # L'ancien palais et l'ancien jardin retirés (ses pièces, ses haies, sa fontaine)
    old = next((p for p in props if p[0] == prop_types.index("galapalace")), None)
    gone = {prop_types.index(t) for t in ("galapalace", "galaprop")}
    near_old = {prop_types.index(t) for t in ("hedge", "tourplace")}
    way, changed = lay_floor(h, attrs, biomes, cell, names, roads)
    flag_track(attrs, cell)
    tree = cKDTree(way)
    kept = []
    removed = 0
    for p in props:
        x, y = p[1], p[2]
        if p[0] in gone or (old is not None and p[0] in near_old and
                            math.hypot(x - old[1], y - old[2]) < OLD_GARDEN) or \
                _distance_to_box(np.array(x), np.array(y)) < CLEAR or \
                tree.query((x, y))[0] < WAY_HALF + 16:
            removed += 1
            continue
        kept.append(p)
    props = kept
    even_roads(h, attrs, cell, [way.tolist()], [WAY_HALF], ["road"], props, prop_types)
    rng = np.random.default_rng(seed + 1)
    props = props + palace_pieces(prop_types) + barriers(prop_types) + \
        maze_hedges(prop_types, rng) + decor(prop_types, rng)
    fin["h"] = np.where(np.isfinite(h), fin["h"] + (h - hq * height_unit), fin["h"]) \
        if fin["h"].shape == h.shape else fin["h"]
    inside = _box_mask(h.shape, cell) & (biomes == names.index("city"))
    fin["biome"] = np.where(inside, biomes, fin["biome"]).astype(fin["biome"].dtype)
    fin["attrs"] = attrs
    # (l'ancien jardin peint : remplacé par les décalques du domaine, `decals`)
    fin["gala_decals"] = []
    hq = np.round(h / height_unit).astype(np.int16)
    line = track_line()
    ways = [([[round(float(a), 1), round(float(b), 1)] for a, b in way], WAY_HALF,
             "road")]
    print("gala: domaine (%d, %d)-(%d, %d) à %.0f px, %d décors retirés (l'ancien "
          "jardin compris), tracé %.0f px, %d pièces" % (
              X0, Y0, X1, Y1, FLOOR_H, removed, _along(line)[-1],
              len(props) - len(kept)))
    return {"hq": hq, "attrs": attrs, "biomes": biomes, "props": props, "ways": ways,
            "map": [[[round(float(a), 1), round(float(b), 1)] for a, b in line]],
            "door": ways[0][0], "site": site(), "changed": changed,
            "halls": halls(), "hidden": [carpet()]}


#: Les serveurs qui traversent la salle de banquet et la galerie (traps.ts `walker`,
#: obstacles doux) : (u, de v, à v, décalage (ms)) ; un aller-retour en WALK_PERIOD ms,
#: WALK_PAUSE ms à chaque bout (près des tables) ; ~22 px/s
WALKERS = [(845.0, 1145.0, 1262.0, 0), (955.0, 1262.0, 1148.0, 4400),
           (990.0, 948.0, 1056.0, 8800)]
WALK_PERIOD = 13400
WALK_PAUSE = 1500


def walkers():
    """Les serveurs qui traversent la piste sur leur trajet fixe (traps.ts `walker`)"""
    return [{"type": "walker", "a": [X0 + u, Y0 + va], "b": [X0 + u, Y0 + vb],
             "period": WALK_PERIOD, "pause": WALK_PAUSE, "phase": phase,
             "figure": "waiter"} for u, va, vb, phase in WALKERS]


def group():
    """features.json's group of the gala (circuit_features.write_features `more`) : ses
    serveurs qui circulent"""
    return {"id": ID, "name": NAME, "box": [int(X0), int(Y0), int(X1), int(Y1)],
            "traps": walkers(), "conveyors": []}


def carpet():
    """La ligne droite du tapis rouge, d'une porte à l'autre de la cour (px de carte,
    un point tous les 16 px) : une route large dont le ruban n'est pas dessiné"""
    pts = centre_line([P(WING_WIDE - 20, CARPET_V), P(X1 - X0 - WING_WIDE + 20, CARPET_V)])
    return [[round(float(a), 1), round(float(b), 1)] for a, b in pts]


def length(pts):
    """La longueur d'une ligne brisée (px)"""
    return round(float(_along(np.asarray(pts, float))[-1]) + 1.0, 1)


def halls():
    """Les ailes du palais sous leur toit (island.json `halls` : x0, y0, x1, y1)"""
    return [[int(X0 + w[0]), int(Y0 + w[1]), int(X0 + w[2]), int(Y0 + w[3])]
            for w in (WEST_WING, EAST_WING)]


# ---- Le sol peint (décalques) ----

#: Les décalques : TILES x TILES carreaux de TILE_TEXELS texels (comme l'ancien jardin :
#: ils tiennent dans la bande libre de la première page de l'atlas), qui se
#: recouvrent de OVERLAP texels, TEXEL px le texel : le domaine entier
TILES = 2
TILE_TEXELS = 256
OVERLAP = 8
TEXEL = 2.625
#: Les couleurs : le damier de la salle de bal, le parquet de l'aile est, la piste
#: dedans (marbre clair, son filet doré), le tapis rouge (son galon), le gravier de la
#: cour et des allées (son bord), la piste du jardin (sable), la pelouse, les buis, la
#: brique pilée, les dalles de l'allée
CHECK_LIGHT = (238, 228, 206)
CHECK_DARK = (96, 64, 44)
CHECK_PX = 12.0
PARQUET = (170, 112, 62)
PARQUET_DARK = (142, 90, 48)
MARBLE = (246, 240, 226)
GILT = (214, 168, 64)
CARPET = (178, 30, 40)
CARPET_DARK = (140, 20, 32)
GRAVEL = (224, 214, 190)
GRAVEL_EDGE = (190, 178, 152)
SAND = (232, 216, 178)
SAND_EDGE = (200, 180, 140)
LAWN = (98, 150, 66)
LAWN_STRIPE = (108, 160, 72)
BOX_GREEN = (46, 92, 40)
BRICK = (178, 98, 74)
SLAB = (236, 230, 216)
SLAB_JOINT = (196, 188, 170)
#: La ligne de départ et la grille (comme l'usine)
CHEQUER = 4.0
GRID_BOX = (11.0, 10.0, 10.0, 2.0)
PAINT = (240, 236, 226)


def decals():
    """Le sol du domaine peint : (image RGBA, entrée du décalque) par carreau"""
    from PIL import Image
    from gala_gardens import _broderie
    from scipy.spatial import cKDTree
    step = TILE_TEXELS - OVERLAP
    res = step * (TILES - 1) + TILE_TEXELS
    side = res * TEXEL
    x0 = (X0 + X1) / 2 - side / 2
    y0 = (Y0 + Y1) / 2 - side / 2
    rng = np.random.default_rng(SEED + 7)
    X, Y = np.meshgrid(x0 + (np.arange(res) + 0.5) * TEXEL,
                       y0 + (np.arange(res) + 0.5) * TEXEL)
    U, V = X - X0, Y - Y0
    noise = rng.uniform(-1, 1, (res, res)).astype(np.float32)

    def box(u0, u1, v0, v1):
        return (U >= u0) & (U <= u1) & (V >= v0) & (V <= v1)

    def col(c):
        return np.array(c, np.float32)

    inside = box(0, X1 - X0, 0, Y1 - Y0)
    rgb = np.zeros((res, res, 3), np.float32)
    # (le jardin : la pelouse rayée)
    stripe = np.mod(U, 24) < 12
    rgb[:] = np.where(stripe[..., None], col(LAWN_STRIPE), col(LAWN))
    # (les allées de gravier autour du grand bassin, la terrasse, les abords des
    # gloriettes et du labyrinthe, l'allée de l'ouest)
    gu, gv = GRAND_POOL[:2]
    gravel = box(280, 800, PALACE_V - 90, PALACE_V) | box(gu - 22, gu + 22, 230, PALACE_V)
    gravel |= box(280, 800, gv - 22, gv + 22) | (np.hypot(U - gu, V - gv) < 90)
    gravel |= box(890, 1200, 0, 400) | box(MAZE[0] - 10, MAZE[0] + MAZE[2] * MAZE_CELL + 10,
                                          MAZE[1] - 10, MAZE[1] + MAZE[3] * MAZE_CELL + 10)
    gravel |= box(330, 750, 0, 120) | box(0, 200, 230, PALACE_V)
    gravel |= box(WING_WIDE, X1 - X0 - WING_WIDE, PALACE_V, Y1 - Y0)
    edge = gravel & ~(np.roll(gravel, 2, 0) & np.roll(gravel, -2, 0) &
                      np.roll(gravel, 2, 1) & np.roll(gravel, -2, 1))
    rgb = np.where(gravel[..., None], np.where(edge[..., None], col(GRAVEL_EDGE),
                                               col(GRAVEL)), rgb)
    # (les parterres de broderie)
    for u0, u1, v0, v1 in PARTERRES:
        m = box(u0 + 3, u1 - 3, v0 + 3, v1 - 3)
        a = (U - (u0 + u1) / 2) / ((u1 - u0) / 2 - 3)
        b = (V - (v0 + v1) / 2) / ((v1 - v0) / 2 - 3)
        pattern = _broderie(a, b)
        colour = np.where((pattern == 1)[..., None], col(BOX_GREEN),
                          np.where((pattern == 2)[..., None], col(BRICK), rgb))
        rgb = np.where(m[..., None], colour, rgb)
    # (le palais : le damier de la salle de bal, le parquet de l'aile est)
    west = box(*_ub(WEST_WING))
    east = box(*_ub(EAST_WING))
    chequer = (np.floor(U / CHECK_PX) + np.floor(V / CHECK_PX)) % 2 > 0
    rgb = np.where(west[..., None], np.where(chequer[..., None], col(CHECK_DARK),
                                             col(CHECK_LIGHT)), rgb)
    row = np.floor(V / 10.5)
    plank = (np.mod(V, 10.5) < TEXEL) | (np.mod(U + 31 * row, 63) < TEXEL)
    tone = (1 + 0.06 * np.sin(row * 2.3 + np.floor((U + 31 * row) / 63) * 1.7))[..., None]
    rgb = np.where(east[..., None], np.where(plank[..., None], col(PARQUET_DARK),
                                             col(PARQUET) * tone), rgb)
    # (la piste : du sable dans le jardin, du marbre filé d'or dans le palais, le
    # tapis rouge dans la cour)
    line = track_line()
    dense = np.vstack([np.linspace(a, b, 5)[:-1] for a, b in zip(line[:-1], line[1:])] +
                      [line[-1:]])
    dist, _ = cKDTree(dense).query(np.stack([X.ravel(), Y.ravel()], 1))
    dist = dist.reshape(res, res)
    palace = west | east
    court = box(WING_WIDE, X1 - X0 - WING_WIDE, PALACE_V, Y1 - Y0)
    on = dist <= HALF
    rim = on & (dist > HALF - 3)
    garden_track = on & ~palace & ~court
    rgb = np.where(garden_track[..., None], np.where(rim[..., None], col(SAND_EDGE),
                                                     col(SAND)), rgb)
    inner = on & palace
    rgb = np.where(inner[..., None], np.where(rim[..., None], col(GILT), col(MARBLE)),
                   rgb)
    carpet = on & court
    rgb = np.where(carpet[..., None], np.where((dist > HALF - 4)[..., None],
                                               col(GILT), col(CARPET)), rgb)
    rgb = np.where((carpet & (dist > HALF - 7) & (dist <= HALF - 4))[..., None],
                   col(CARPET_DARK), rgb)
    # (l'allée de la cour : des dalles)
    drive = box(DOOR[0] - X0 - WAY_HALF, DOOR[0] - X0 + WAY_HALF, CARPET_V + HALF,
                Y1 - Y0)
    joint = (np.mod(V, 9) < 1.2) | (np.mod(U + (np.floor(V / 9) % 2) * 4.5, 14) < 1.2)
    rgb = np.where(drive[..., None], np.where(joint[..., None], col(SLAB_JOINT),
                                              col(SLAB)), rgb)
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
    img = np.dstack([np.clip(np.round(rgb), 0, 255),
                     np.where(inside, 255, 0)]).astype(np.uint8)
    out = []
    tile_px = TILE_TEXELS * TEXEL
    for tj in range(TILES):
        for ti in range(TILES):
            r0, c0 = tj * step, ti * step
            tile = img[r0:r0 + TILE_TEXELS, c0:c0 + TILE_TEXELS]
            if tile[..., 3].any():
                out.append((Image.fromarray(tile), {
                    "x": int(round(x0 + c0 * TEXEL)), "y": int(round(y0 + r0 * TEXEL)),
                    "size": int(round(tile_px)), "fade": 2, "bare": True,
                    "smooth": True, "crisp": True}))
    return out


def _ub(wing):
    u0, v0, u1, v1 = wing
    return (u0, u1, v0, v1)


# ---- La course (races.json) ----

MUSIC = "assets/m4a/pixel-speedster.m4a"
MUSIC_VOLUME = 0.5
#: Le pas de la ligne (px) ; la ligne à cette distance du bord au moins (px) ; dans un
#: virage (BEND, BEND_NEAR) pas plus de OUTSIDE px à l'extérieur de l'axe ; la marge d'un point (px) ; sa
#: dérive au plus d'un pas au suivant (px) (lava_race.py)
STEP = 6.0
EDGE = 22.0
BEND = 500.0
BEND_NEAR = 60.0
OUTSIDE = 4.0
MARGIN = 6.0
EASE = 1.5
#: Les points de passage : leur part du tour depuis la ligne de départ (la ligne de
#: départ la dernière, ajoutée) ; la ligne au-delà du bord (px) ; le dôme : la halle moins DOME_IN px
MARKS = (0.1, 0.22, 0.34, 0.46, 0.58, 0.7, 0.82, 0.92)
PAST = 10.0
DOME_IN = 6.0
#: Les rangées de boîtes : leur part du tour ; BOXES par rangée, SPACING px
ROWS = (0.06, 0.3, 0.52, 0.76)
BOXES = 4
SPACING = 9.0
#: Le mini-plan : un point à plus de OVER_RISE px au-dessus d'un autre à OVER_NEAR px
OVER_RISE = 40.0
OVER_NEAR = 40.0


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
    """Le dôme : le domaine (il ferme la cour et le jardin pendant la course)"""
    x0, y0, x1, y1 = X0 + DOME_IN, Y0 + DOME_IN, X1 - DOME_IN, Y1 - DOME_IN
    return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]


_CACHE = {}


# (le tracé tout entier au sol, à plat : l'entrée écrite sans les hauteurs par
# point de passage — sans elles, la course prend le sol de l'île comme pour Tina ;
# avec, un essai à plat (hub-race.spec.ts) croit les karts sous leur niveau)
FLAT_KEYS = ("levels", "heights", "boxLevels", "over")


def race_data(base):
    """L'entrée de races.json de la course (px de l'île), sans les hauteurs : un seul
    niveau"""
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
    total = r["s"][-1]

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
    # (l'allée : sa grille au bord du dôme, l'allée dehors)
    if inside(outline, DOOR[0], DOOR[1] + 20):
        problems.append("%s: its drive inside its dome" % ID)
    off, length, total = _CACHE["offsets"]
    report = "%s: %d line points (%.0f px, the axis %.0f; up to %.0f px off it), %d " \
        "checkpoints, %d item boxes, %d stretches over another; between two " \
        "checkpoints the line %.0f px over itself at most" % (
            ID, n, length, total, off, len(marks), len(entry["boxes"]),
            len(entry["over"]), worst)
    return problems, report


def view(base, out):
    """La ligne sur la halle (ses points de passage, boîtes, pièges)"""
    from PIL import Image, ImageDraw
    entry = race_full(base)
    r = racing_line(base)
    scale = 0.6
    image = Image.new("RGB", (int((X1 - X0) * scale), int((Y1 - Y0) * scale)),
                      (24, 26, 30))
    draw = ImageDraw.Draw(image)

    def at(p):
        return ((p[0] - X0) * scale, (p[1] - Y0) * scale)

    xy = r["xy"]
    way = np.gradient(xy, axis=0)
    way /= np.maximum(np.hypot(*way.T), 1e-9)[:, None]
    nrm = np.stack([-way[:, 1], way[:, 0]], 1)
    for side in (-1, 1):
        edge = xy + side * nrm * r["half"][:, None]
        for a, b in zip(edge[:-1], edge[1:]):
            draw.line([at(a), at(b)], fill=(120, 120, 130))
    line = np.array(entry["line"]).reshape(-1, 2)
    over = np.zeros(len(line), bool)
    for a, b in entry["over"]:
        over[a:b + 1] = True
    for k, (a, b) in enumerate(zip(line[:-1], line[1:])):
        draw.line([at(a), at(b)], fill=(255, 255, 255) if over[k] else (255, 210, 60),
                  width=2)
    for g in entry["checkpoints"]:
        draw.line([at(g[:2]), at(g[2:])], fill=(90, 220, 255), width=2)
    for x, y in entry["boxes"]:
        draw.rectangle([at((x - 3, y - 3)), at((x + 3, y + 3))], fill=(255, 90, 160))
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

#: Les lanternes du jardin (comme l'ancien : gala_gardens.py), les lustres, les
#: guirlandes et les gloriettes : (couleur, force avant l'exposition, étalement en
#: cases) ; la boîte de GLOW_PAD cases autour
LIGHTS = {("galaprop", LANTERN): ((255, 212, 122), 1.2, 1.8),
          ("palaisprop", CHANDELIER): ((255, 220, 150), 1.6, 2.6),
          ("palaisprop", GARLAND): ((255, 200, 120), 0.9, 1.6),
          ("palaisprop", GLORIETTE): ((255, 205, 130), 1.4, 2.2)}
GLOW_PAD = 4


def light(props, prop_types, cell, exposure, strongest):
    """La lumière que les lanternes, lustres, guirlandes et gloriettes du domaine
    répandent autour d'eux la nuit (comme gala_gardens.gala_light) et sa boîte"""
    from neon_rooftop import splash_light
    kinds = {(prop_types.index(t), bit): v for (t, bit), v in LIGHTS.items()}
    spots = []
    for p in props:
        if len(p) > 5 and (p[0], p[5]) in kinds and \
                _distance_to_box(np.array(p[1]), np.array(p[2])) <= 0:
            colour, power, spread = kinds[(p[0], p[5])]
            spots.append((p[1], p[2], colour, power, spread))
    return splash_light(spots, cell, exposure, strongest, GLOW_PAD)
