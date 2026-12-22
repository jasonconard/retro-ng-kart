"""
L'usine de robots (« Usine de robots », id `robot-factory`) : le premier circuit
INTÉGRÉ À L'ÎLE dans un bâtiment (cadrage du joueur, docs/nuit/backlog.md section 4.1 ;
son illustration docs/nuit/circuits-references/usine-robots.png). Il remplace la carte
à part du même nom (ses records et sa coupe gardent l'id).

- **La halle** (`HALL`) : une grande halle de 1 560 x 900 px au nord-est de l'ancien
  site (le pré au nord de la base Tharsis), son sol plat à FLOOR_H, ses murs d'acier
  (une rangée de hautes fenêtres allumées la nuit), son toit en sheds (verrières vers le
  nord), sa charpente, ses lampes, deux ponts roulants ; sa grande porte à l'ouest
  (DOOR) face à la route de la Visite Urbaine, un bout de route (`way`) de la route à la
  porte. On y entre et on y roule librement hors course ; pendant la course le dôme
  ferme la porte.
- **Le tracé** (`POLY`) : un huit fermé de ~3 700 px. Le départ au sol, plein est, sur
  la ligne droite du sud entre deux tribunes ; la diagonale au sol vers le nord-est
  (la chaîne de montage et ses bras robotisés), la boucle est (au sol puis la rampe qui
  monte le long du mur est) ; le tablier en fer sur pilotis (`DECK`) : la diagonale
  nord-ouest qui passe AU-DESSUS de la diagonale au sol au milieu de la halle, le
  portique de scan, la ligne droite haute du nord-ouest et ses tapis roulants, puis la
  descente le long du mur ouest jusqu'à la ligne droite des tribunes.
- **Les pièges** (`group`, features.json) : deux bras robotisés qui frappent la route
  à intervalle régulier (traps.ts `crusher`, leur dessin `arm` : un bras orange dont la
  tête de marteau tombe sur une moitié de la route, l'autre libre), deux postes de
  soudure dont les étincelles ralentissent (`arc`, `slow`) ; les tapis roulants du
  tablier (decks.py `belts` : une voie pousse, l'autre freine, elles s'échangent).
- **La course** (`race_data`, races.json : circuit_races.py `island_only`) : faite de
  l'île exportée comme celles de Lava Works et de Gorge rouage (sa ligne de course
  K1999, ses points de passage par niveau, ses boîtes, son dôme).

Tout est fait EN DERNIER de l'export (`build`, après l'île du prélude) : rien d'autre ne
bouge que la halle, sa porte et son bout de route. Le site de la course est mis sur sa
ligne de départ (`site`) dans island.json seulement (SITES garde l'ancien point : les
routes, les panneaux et les plateaux ne bougent pas).

Ses nombres au hasard : SEED + 9700 (les piliers du tablier, les ouvriers).

usage : .venv/bin/python tools/hub/robot_factory.py [dossier de l'île] [--view out.png]
"""

import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from decks import centre_line  # noqa: E402

SEED = 1987 + 9700
ID = "robot-factory"
NAME = "Usine de robots"
A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 0x10, 0x20, 0x40, 0x80
#: Un px de carte par unité de modèle à l'échelle 100 (island1_map.py HUB_PROP_SCALE)
UNIT = 1.5

#: La halle (px de carte : x0, y0, x1, y1), son sol, l'anneau où le terrain rejoint
#: le sol (px), la marge autour où les décors de l'île sont retirés (px)
#: (au nord du contre-la-montre du sud, Base Tharsis -> Palais de la Soirée de Gala,
#: challenge-courses.data.ts : son tracé passe à 130 px au sud de la halle)
HALL = (6160.0, 15020.0, 7720.0, 15920.0)
X0, Y0, X1, Y1 = HALL
FLOOR_H = 76.0
RING = 112.0
CLEAR = 40.0
#: Une section de mur (px), une travée du toit (px), la porte : les sections du mur
#: ouest (comptées du nord) qui sont ouvertes
SECTION = 60.0
BAY = (120.0, 150.0)
DOOR_SECTIONS = (12, 13)
DOOR = (X0, Y0 + 780.0)
#: Le bout de route de la route de l'île à la porte : sa demi-largeur, jusqu'où il
#: entre dans la halle (px)
WAY_HALF = 26
WAY_IN = 60.0


def P(u, v, r=None):
    """Un point de la halle (u vers l'est, v vers le sud, px depuis son coin nord-ouest)
    en px de carte, son rayon d'arrondi"""
    return (X0 + u, Y0 + v) + ((float(r),) if r else ())


#: Le tracé : un huit, le départ plein est sur la ligne droite du sud ; la diagonale au
#: sol (B -> C) et celle du tablier (F -> G) se croisent au milieu de la halle
HALF = 40.0
GROUND = [P(340, 690), P(740, 690, 100), P(1260, 170, 100), P(1420, 170, 110),
          P(1420, 290)]
DECK_LINE = [P(1420, 290), P(1420, 690, 110), P(1260, 690, 100), P(740, 170, 120),
             P(190, 170, 140), P(190, 690, 140), P(340, 690)]
#: Le tablier : son haut au-dessus du sol (px ; 40 au moins au-dessus de la route qu'il
#: croise), où sa montée commence et finit, où sa descente commence (px le long)
TOP = 52.0
RISE = (40.0, 740.0)
FALL = 1640.0
#: Ses tapis roulants (decks.py belts : de, à (px le long), la voie rapide d'abord, le
#: décalage (s)) : la ligne droite haute du nord-ouest, le pied de la rampe est
BELTS = [(1300.0, 1600.0, "left", 0.0), (60.0, 270.0, "right", 3.0)]
DECK = {"id": "usine-tablier", "style": "iron", "half": HALF, "line": DECK_LINE,
        "belts": BELTS}
#: La ligne de départ (px le long de la ligne droite du sud depuis son ouest), la
#: grille (race.service.ts getGrid : 8 places, deux colonnes, la pole au nord)
START_U = 600.0
GRID_FIRST = 16.0
GRID_ROW = 20.0
GRID_OFFSET = 10.0
GRID_SIDE = 22.0
#: Le portique de scan (px le long du tablier)
PORTAL_AT = 1010.0


def deck_spec():
    """Le tablier (decks.py DECKS) : son profil sur la longueur de sa ligne"""
    xy = centre_line(DECK_LINE)
    length = float(np.r_[0, np.cumsum(np.hypot(*np.diff(xy, axis=0).T))][-1])
    return {**DECK, "profile": [(0, "ground"), (RISE[0], "ground"),
                                (RISE[1], FLOOR_H + TOP), (FALL, FLOOR_H + TOP),
                                (-60, "ground"), (-1, "ground")],
            "length": length}


def deck_specs():
    spec = dict(deck_spec())
    spec.pop("length")
    return [spec]


def _along(xy):
    return np.r_[0, np.cumsum(np.hypot(*np.diff(xy, axis=0).T))]


def ground_line():
    """La partie au sol du tracé (px de carte, un point tous les 16 px au plus), du
    pied de la descente ouest au pied de la rampe est, par la ligne de départ"""
    return centre_line(GROUND)


def start_line():
    """Le milieu de la ligne de départ (px de carte) ; la course part plein est"""
    return (X0 + START_U, Y0 + 690.0)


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


# ---- La halle : le sol, la porte, le bout de route ----


def _hall_mask(shape, cell, margin=0.0):
    """Les points de la halle (et `margin` px autour)"""
    rows, cols = shape
    j0, j1 = int(math.floor((Y0 - margin) / cell)), int(math.ceil((Y1 + margin) / cell))
    i0, i1 = int(math.floor((X0 - margin) / cell)), int(math.ceil((X1 + margin) / cell))
    mask = np.zeros(shape, bool)
    mask[max(0, j0):min(rows, j1 + 1), max(0, i0):min(cols, i1 + 1)] = True
    return mask


def _distance_to_hall(x, y):
    """La distance (px) d'un point au rectangle de la halle (0 dedans)"""
    dx = np.maximum(np.maximum(X0 - x, x - X1), 0)
    dy = np.maximum(np.maximum(Y0 - y, y - Y1), 0)
    return np.hypot(dx, dy)


def way_line(roads):
    """Le bout de route de la route de l'île la plus proche jusque dans la halle par sa
    porte (px de carte, un point tous les 16 px au plus)"""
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
    outside = (X0 - 80.0, DOOR[1])
    inside = (X0 + WAY_IN, DOOR[1])
    return centre_line([tuple(start), outside, inside])


def lay_floor(h, attrs, biomes, cell, names, roads):
    """La halle sur le terrain : son sol plat à FLOOR_H, l'anneau qui le rejoint en
    douceur (RING), le sol de la ville (gris) dessous ; le bout de route jusqu'à la
    porte, en pente douce de la route au sol. Renvoie le bout de route et les points
    changés"""
    rows, cols = h.shape
    yy, xx = np.mgrid[0:rows, 0:cols]
    x, y = xx * float(cell), yy * float(cell)
    d = _distance_to_hall(x, y)
    near = d < RING
    t = np.clip(d / RING, 0, 1)
    ease = t * t * (3 - 2 * t)
    before = h.copy()
    h[near] = FLOOR_H + (h[near] - FLOOR_H) * ease[near]
    inside = d <= 0
    biomes[inside] = names.index("city")
    attrs[inside] &= ~np.uint8(A_WATER | A_LAVA | A_BRIDGE | A_ROAD)
    # Le bout de route : de la route à la porte, sa pente adoucie
    way = way_line(roads)
    s = _along(way)
    z0 = float(before[int(round(way[0][1] / cell)), int(round(way[0][0] / cell))])
    span = max(1.0, s[-1] - WAY_IN)
    profile = np.where(s < span, z0 + (FLOOR_H - z0) * np.clip(s / span, 0, 1),
                       FLOOR_H)
    from scipy.spatial import cKDTree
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
    road = idx[dist < WAY_HALF]
    av = attrs.ravel()
    av[road] |= np.uint8(A_ROAD)
    changed = np.abs(h - before) > 0.05
    return way, changed


def flag_track(attrs, cell):
    """Le drapeau de route sous la partie au sol du tracé (sa demi-largeur)"""
    from scipy.spatial import cKDTree
    line = ground_line()
    rows, cols = attrs.shape
    j0, j1 = int(Y0 // cell), int(Y1 // cell) + 1
    i0, i1 = int(X0 // cell), int(X1 // cell) + 1
    jj, ii = np.mgrid[j0:j1, i0:i1]
    pts = np.stack([ii.ravel() * float(cell), jj.ravel() * float(cell)], 1)
    dense = centre_line(GROUND)
    dense = np.vstack([np.linspace(a, b, 9)[:-1] for a, b in zip(dense[:-1], dense[1:])] +
                      [dense[-1:]])
    dist, _ = cKDTree(dense).query(pts)
    on = dist <= HALF
    attrs[jj.ravel()[on], ii.ravel()[on]] |= np.uint8(A_ROAD)
    return line


# ---- La halle : ses murs, son toit, sa charpente ; le décor ----


def facing(dx, dy):
    """Comme island1_map.facing : la rotation qui tourne l'avant d'un modèle vers
    (dx, dy) (degrés)"""
    return math.degrees(math.atan2(-dx, -dy)) % 360


def hall_pieces(prop_types):
    """Les murs (la porte), les colonnes, les travées du toit, les ponts roulants :
    [type, x, y, échelle, rotation, variante]"""
    usine = prop_types.index("usineprop")
    wall, door, column, roof, crane = 1, 2, 4, 8, 16
    out = []
    n_x = int(round((X1 - X0) / SECTION))
    n_y = int(round((Y1 - Y0) / SECTION))
    for k in range(n_x):
        x = X0 + SECTION * (k + 0.5)
        out.append([usine, round(x), round(Y0), 100, 0, wall])
        out.append([usine, round(x), round(Y1), 100, 180, wall])
    for k in range(n_y):
        y = Y0 + SECTION * (k + 0.5)
        out.append([usine, round(X0), round(y), 100, 90,
                    door if k in DOOR_SECTIONS else wall])
        out.append([usine, round(X1), round(y), 100, 270, wall])
    # (les colonnes contre l'intérieur des murs, aux limites des travées du toit)
    inset = 1.5
    for k in range(1, int(round((X1 - X0) / BAY[0]))):
        x = X0 + BAY[0] * k
        out.append([usine, round(x), round(Y0 + inset), 100, 0, column])
        out.append([usine, round(x), round(Y1 - inset), 100, 180, column])
    for k in range(1, int(round((Y1 - Y0) / BAY[1]))):
        y = Y0 + BAY[1] * k
        if not any(abs(y - (Y0 + SECTION * (d + 0.5))) < SECTION for d in DOOR_SECTIONS):
            out.append([usine, round(X0 + inset), round(y), 100, 90, column])
        out.append([usine, round(X1 - inset), round(y), 100, 270, column])
    # (le toit en sheds, ses verrières vers le nord)
    for i in range(int(round((X1 - X0) / BAY[0]))):
        for j in range(int(round((Y1 - Y0) / BAY[1]))):
            out.append([usine, round(X0 + BAY[0] * (i + 0.5)),
                        round(Y0 + BAY[1] * (j + 0.5)), 100, 0, roof])
    # (deux ponts roulants d'un mur à l'autre, nord-sud)
    for u in (520.0, 1120.0):
        out.append([usine, round(X0 + u), round((Y0 + Y1) / 2), 100, 90, crane])
    return out


#: Le décor de la halle (px de la halle u, v ; échelle ; rotation : un angle (degrés)
#: ou un point vers lequel l'avant est tourné) : (type, variante, u, v, échelle, rot)
TINA_STAND, TINA_TIMING = 1, 2
TYRES = 2
WORKER, WELDER = 32, 8
STEAM_SPARKS = 16384
BILLBOARD, FLAG = 16, 4
LINE = 64
PORTAL = 32
DECOR = [
    # Les deux tribunes du départ, de part et d'autre de la ligne droite du sud
    ("tinastand", TINA_STAND, 560, 795, 110, 0),
    ("tinastand", TINA_STAND, 540, 588, 110, 180),
    # La tour de chronométrage dans le triangle du sud, face à la ligne
    ("tinastand", TINA_TIMING, 760, 790, 60, 0),
    # Des piles de pneus aux virages au sol (dehors), des panneaux
    ("tinaprop", TYRES, 860, 760, 100, 0),
    ("tinaprop", TYRES, 930, 740, 100, 315),
    ("tinaprop", TYRES, 1300, 92, 100, 0),
    ("tinaprop", TYRES, 1380, 100, 100, 45),
    ("tinaprop", TYRES, 1495, 210, 100, 90),
    ("tinaprop", TYRES, 1495, 280, 100, 90),
    ("tinaprop", BILLBOARD, 820, 770, 100, (-1, -1)),
    ("tinaprop", BILLBOARD, 1290, 96, 100, (-1, 1)),
    ("tinaprop", BILLBOARD, 1496, 150, 100, (-1, 0)),
    # Les drapeaux à damier de part et d'autre de la grille (hors du passage de
    # l'arche du départ : arches.py, 48 px avant et après, 80 px de part et d'autre)
    ("tinaprop", FLAG, 540, 634, 100, 0),
    ("tinaprop", FLAG, 540, 746, 100, 0),
]
#: La diagonale au sol (B -> C : px de la halle), son sens et sa gauche (le nord-ouest)
DIAG_A, DIAG_B = (740.0, 690.0), (1260.0, 170.0)
#: La chaîne de montage : des sections le long de la diagonale au sol, à sa gauche
#: (px le long de la diagonale depuis B : son début, sa fin ; px de son axe)
LINE_T = (40.0, 300.0)
LINE_OFF = 82.0


def diagonal(t, across=0.0):
    """Un point de la diagonale au sol (px de la halle) : `t` px le long depuis B,
    `across` px à sa droite (le sud-est ; négatif : à sa gauche, le nord-ouest)"""
    a, b = np.array(DIAG_A), np.array(DIAG_B)
    way = (b - a) / np.hypot(*(b - a))
    right = np.array([-way[1], way[0]])
    return a + way * t + right * across


def _pose(rot, x, y):
    if isinstance(rot, tuple):
        return int(round(facing(*rot))) % 360
    return int(round(rot)) % 360


def decor(prop_types, rng, piers):
    """Le décor de la halle : tribunes, pneus, panneaux, drapeaux, chaîne de montage, robots
    soudeurs et leurs étincelles, ouvriers, caisses, tonneaux, portique de scan.
    Rien sur la route ni au pied d'un pilier du tablier"""
    out = []

    def add(kind, variant, u, v, scale, rot):
        x, y = X0 + u, Y0 + v
        out.append([prop_types.index(kind), int(round(x)), int(round(y)), int(scale),
                    _pose(rot, x, y), variant])

    for kind, variant, u, v, scale, rot in DECOR:
        add(kind, variant, u, v, scale, rot)
    # La chaîne de montage, ses robots soudeurs face à elle, leurs étincelles, deux
    # ouvriers
    a, b = diagonal(LINE_T[0], -LINE_OFF), diagonal(LINE_T[1], -LINE_OFF)
    way = (b - a) / np.hypot(*(b - a))
    length = np.hypot(*(b - a))
    n = int(length // SECTION)
    rot_line = (math.degrees(math.atan2(way[1], way[0])))
    # (le modèle a son long côté sur x : x tourné de `rot` donne (cos r, -sin r))
    line_rot = int(round(-rot_line)) % 360
    for k in range(n):
        c = a + way * SECTION * (k + 0.5)
        add("usineprop", LINE, c[0], c[1], 100, line_rot)
    normal = np.array([way[1], -way[0]])
    for k, share in enumerate((0.2, 0.5, 0.8)):
        c = a + way * length * share + normal * 34
        add("lavaprop", WELDER, c[0], c[1], 120, (-normal[0], -normal[1]))
        add("gorgesteam", STEAM_SPARKS, c[0], c[1], 120, (-normal[0], -normal[1]))
    for share in (0.35, 0.65):
        c = a + way * length * share + normal * 62
        add("lavaprop", WORKER, c[0], c[1], 80, (-normal[0], -normal[1]))
    # Le portique de scan sur le tablier
    spec = deck_spec()
    xy = centre_line(DECK_LINE)
    s = _along(xy)
    px = float(np.interp(PORTAL_AT, s, xy[:, 0]))
    py = float(np.interp(PORTAL_AT, s, xy[:, 1]))
    k = int(np.searchsorted(s, PORTAL_AT))
    d = xy[min(k + 1, len(xy) - 1)] - xy[max(k - 1, 0)]
    out.append([prop_types.index("usineprop"), int(round(px)), int(round(py)), 100,
                int(round(facing(d[0], d[1]))) % 360, PORTAL])
    del spec
    # Les ouvriers : près de la porte, des tribunes, du triangle du sud
    for u, v in ((80, 700), (90, 860), (680, 860), (1000, 820), (1120, 840),
                 (300, 860), (1500, 860), (460, 60), (1500, 400)):
        add("lavaprop", WORKER, u, v, 80, int(rng.integers(0, 360)))
    # Les caisses et tonneaux dans les coins et le long des murs
    for u, v, kind in ((40, 40, "crate"), (70, 40, "crate"), (40, 70, "barrel"),
                       (1520, 860, "crate"), (1490, 860, "barrel"),
                       (1520, 40, "crate"), (40, 640, "crate"), (40, 610, "barrel"),
                       (620, 40, "crate"), (650, 40, "crate"), (880, 40, "barrel"),
                       (1140, 40, "crate"), (980, 860, "crate"), (1220, 860, "barrel"),
                       (1260, 860, "crate"), (220, 860, "crate"), (250, 860, "barrel"),
                       (1060, 640, "crate"), (1040, 700, "crate"), (960, 620, "barrel"),
                       (400, 300, "crate"), (430, 300, "crate"), (400, 330, "barrel"),
                       (1300, 420, "crate"), (1330, 450, "barrel"), (1300, 480, "crate")):
        add(kind, 0, u, v, 100, int(rng.integers(0, 360)))
    # Rien au pied d'un pilier du tablier (22 px), rien sur la route
    kept = []
    for p in out:
        if any(math.hypot(p[1] - q[k], p[2] - q[k + 1]) < 24
               for q in piers for k in (3, 6)):
            continue
        kept.append(p)
    return kept


def build(fin, hq, attrs, biomes, props, prop_types, names, roads, cell, height_unit,
          seed=SEED):
    """La halle, son tracé, son tablier et son décor sur l'île exportée (en dernier).
    Renvoie un dict : hq, attrs, biomes, props, ways ([(points px, demi-largeur,
    style)]), decks (island.json), site"""
    from decks import lay_decks
    from road_surface import even_roads
    h = hq * height_unit
    attrs = attrs.copy()
    biomes = biomes.copy()
    way, changed = lay_floor(h, attrs, biomes, cell, names, roads)
    line = flag_track(attrs, cell)
    # Les décors de l'île dans la halle et sur le bout de route retirés (l'ancien
    # bâtiment de l'usine n'y est plus : race_buildings.py)
    from scipy.spatial import cKDTree
    tree = cKDTree(way)
    kept = []
    removed = 0
    factory = prop_types.index("factory")
    for p in props:
        x, y = p[1], p[2]
        if p[0] == factory or _distance_to_hall(np.array(x), np.array(y)) < CLEAR or \
                tree.query((x, y))[0] < WAY_HALF + 20:
            removed += 1
            continue
        kept.append(p)
    props = kept
    props, decks = lay_decks(props, prop_types, h, attrs, cell, seed, decks=deck_specs())
    even_roads(h, attrs, cell, [way.tolist()], [WAY_HALF], ["road"], props, prop_types)
    rng = np.random.default_rng(seed + 1)
    props = props + hall_pieces(prop_types) + decor(prop_types, rng, decks[0]["piers"])
    fin["h"] = np.where(np.isfinite(h), fin["h"] + (h - hq * height_unit), fin["h"]) \
        if fin["h"].shape == h.shape else fin["h"]
    # (les cartes : le sol de la halle, ses drapeaux)
    inside = _hall_mask(h.shape, cell) & (biomes == names.index("city"))
    fin["biome"] = np.where(inside, biomes, fin["biome"]).astype(fin["biome"].dtype)
    fin["attrs"] = attrs
    hq = np.round(h / height_unit).astype(np.int16)
    ways = [([[round(float(a), 1), round(float(b), 1)] for a, b in line], int(HALF),
             "road"),
            ([[round(float(a), 1), round(float(b), 1)] for a, b in way], WAY_HALF,
             "road")]
    print("usine: halle (%d, %d)-(%d, %d) à %.0f px, %d décors de l'île retirés, "
          "tablier %d px, %d piliers, tracé %.0f px" % (
              X0, Y0, X1, Y1, FLOOR_H, removed,
              _along(np.asarray(decks[0]["line"])[:, :2])[-1], len(decks[0]["piers"]),
              _along(line)[-1] + _along(np.asarray(decks[0]["line"])[:, :2])[-1]))
    track = [[round(float(a), 1), round(float(b), 1)]
             for a, b in np.asarray(decks[0]["line"])[:, :2]]
    return {"hq": hq, "attrs": attrs, "biomes": biomes, "props": props, "ways": ways,
            "map": [ways[0][0], track], "door": ways[1][0],
            "decks": decks, "site": site(), "changed": changed}


# ---- La ligne de départ et la grille (un décalque) ----

#: Le décalque : un carré de DECAL_SIZE px (un texel par px) sur la ligne de départ
#: et la grille ; ses damiers (px), la case d'une place (lava_track.py GRID_BOX : sa
#: demi-largeur, devant, derrière, son trait), la peinture
DECAL_SIZE = 256
CHEQUER = 4.0
GRID_BOX = (11.0, 10.0, 10.0, 2.0)
PAINT = (240, 236, 226)


def decal():
    """La ligne de départ (deux rangées de damiers en travers de la route) et les cases
    de la grille, peintes sur le sol de la halle : (image RGBA, entrée du décalque)"""
    from PIL import Image
    lx, ly = start_line()
    x0, y0 = int(lx - DECAL_SIZE + 72), int(ly - DECAL_SIZE / 2)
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
        front = inside & (x <= bx + ahead) & (x > bx + ahead - wide)
        sides = inside & (np.abs(y - by) > half - wide) & (x <= bx + ahead) & \
            (x > bx + ahead - back)
        paint = front | sides
        rgb = np.where(paint[..., None], np.array(PAINT, float), rgb)
        alpha = np.where(paint, 235.0, alpha)
    out = np.concatenate([rgb, alpha[..., None]], 2)
    image = Image.fromarray(np.clip(np.round(out), 0, 255).astype(np.uint8), "RGBA")
    return image, {"x": x0, "y": y0, "size": DECAL_SIZE, "fade": 0, "bare": True,
                   "smooth": True, "crisp": True}


# ---- Les pièges (features.json) ----

#: Les bras robotisés : (px le long de la diagonale depuis B, px de son axe (à gauche :
#: négatif), leur décalage (ms)) ; leur tête (px), leur période, leur temps en bas
#: (ms) ; leur colonne à cette distance de leur tête, du côté de la chaîne de montage
ARMS = [(110.0, -18.0, 0), (270.0, -18.0, 1200)]
ARM_SIZE = 30
ARM_PERIOD = 2400
ARM_DOWN = 450
ARM_REACH = 36.0
#: Les postes de soudure : (px le long, px de l'axe, décalage (ms)) ; leur rayon (px),
#: leur période, leur temps d'étincelles (ms) ; leur frein (la vitesse fois ce facteur
#: à chaque pas, traps.ts ARC_SLOW_FLOOR au moins), leur couleur
SPARKS = [(190.0, 16.0, 0), (450.0, 16.0, 1600)]
SPARK_RADIUS = 20
SPARK_PERIOD = 3200
SPARK_ON = 1300
SPARK_SLOW = 0.9
SPARK_COLOR = "#ffa030"


def traps():
    """Les pièges de la diagonale au sol (traps.ts : `crusher` dessinés en bras
    robotisés, `arc` en étincelles de soudure qui freinent)"""
    out = []
    a, b = np.array(DIAG_A), np.array(DIAG_B)
    way = (b - a) / np.hypot(*(b - a))
    left = np.array([way[1], -way[0]])
    for t, across, phase in ARMS:
        u, v = diagonal(t, across)
        out.append({"type": "crusher", "x": round(X0 + float(u), 1),
                    "y": round(Y0 + float(v), 1), "width": ARM_SIZE,
                    "depth": ARM_SIZE, "period": ARM_PERIOD, "phase": phase,
                    "down": ARM_DOWN, "color": "#3c4148",
                    "arm": {"dx": round(float(left[0]), 4),
                            "dy": round(float(left[1]), 4), "reach": ARM_REACH}})
    for t, across, phase in SPARKS:
        u, v = diagonal(t, across)
        out.append({"type": "arc", "x": round(X0 + float(u), 1),
                    "y": round(Y0 + float(v), 1), "radius": SPARK_RADIUS,
                    "period": SPARK_PERIOD, "on": SPARK_ON, "phase": phase,
                    "color": SPARK_COLOR, "slow": SPARK_SLOW})
    return out


def group():
    """features.json's group of the factory (circuit_features.write_features `more`)"""
    return {"id": ID, "name": NAME, "box": [int(X0), int(Y0), int(X1), int(Y1)],
            "traps": traps(), "conveyors": []}


# ---- La course (races.json) ----

MUSIC = "assets/m4a/pixel-speedster.m4a"
MUSIC_VOLUME = 0.5
#: Le pas de la ligne (px) ; la ligne à cette distance du bord au moins (px) ; dans un
#: virage (BEND, BEND_NEAR) pas plus de OUTSIDE px à l'extérieur de l'axe, DECK_INSIDE
#: px à l'intérieur sur le tablier (ses garde-corps) ; la marge d'un point (px) ; sa
#: dérive au plus d'un pas au suivant (px) (lava_race.py)
STEP = 6.0
EDGE = 22.0
BEND = 500.0
BEND_NEAR = 60.0
OUTSIDE = 4.0
DECK_INSIDE = 10.0
MARGIN = 6.0
EASE = 1.5
#: Aux bras robotisés (ARM_NEAR px avant et après), la ligne à droite de l'axe (au
#: moins ARM_SIDE px : leur moitié de route libre)
ARM_NEAR = 40.0
ARM_SIDE = 8.0
#: Les points de passage : leur part du tour depuis la ligne de départ (la ligne de
#: départ la dernière, ajoutée) : les deux passages au croisement dans deux tronçons
#: différents ; la ligne au-delà du bord (px) ; le dôme : la halle moins DOME_IN px
MARKS = (0.1, 0.22, 0.35, 0.47, 0.6, 0.72, 0.86)
PAST = 10.0
DOME_IN = 6.0
#: Les rangées de boîtes : leur part du tour ; BOXES par rangée, SPACING px
ROWS = (0.04, 0.3, 0.5, 0.8)
BOXES = 4
SPACING = 9.0
#: Le mini-plan : un point à plus de OVER_RISE px au-dessus d'un autre à OVER_NEAR px
OVER_RISE = 40.0
OVER_NEAR = 40.0


def axis(base):
    """L'axe du tracé depuis la ligne de départ, un tour : un dict `xy`, `z`, `half`,
    `s` (px le long), `deck` (px le long : le début et la fin du tablier), `info`"""
    from check_island import height_at, load
    from gorge_race import _chain
    info, heights, _, _, _ = load(base)
    cell = info["cell"]
    deck = next((d for d in info.get("decks", []) if d["id"] == DECK["id"]), None)
    assert deck is not None, "no deck %s on the island" % DECK["id"]
    ground = ground_line()
    sx, sy = start_line()
    k = int(np.searchsorted(ground[:, 0] - X0, START_U))
    head = np.vstack([[sx, sy], ground[k:]])
    tail = np.vstack([ground[:k], [sx, sy]])
    line = np.asarray(deck["line"], float)
    if np.hypot(*(line[0, :2] - head[-1])) > np.hypot(*(line[-1, :2] - head[-1])):
        line = line[::-1]

    def on_ground(xy):
        return np.array([height_at(heights, cell, x, y) for x, y in xy])

    parts = [(head, HALF, on_ground(head)), (line[:, :2], deck["half"], line[:, 2]),
             (tail, HALF, on_ground(tail))]
    xy, half, z = _chain(parts)
    s = _along(xy)
    d0 = float(_along(head)[-1])
    d1 = d0 + float(_along(line[:, :2])[-1])
    return {"xy": xy, "z": z, "half": half, "s": s, "deck": (d0, d1), "info": info,
            "start": (sx, sy)}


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
    on_deck = (at >= ax["deck"][0]) & (at <= ax["deck"][1])
    out = np.where(on_deck, -DECK_INSIDE, OUTSIDE)
    high = np.where(turn < 0, np.minimum(high, out), high)
    low = np.where(turn > 0, np.maximum(low, -out), low)
    # (les bras robotisés : leur moitié libre, à droite)
    for t, _, _ in ARMS:
        u, v = diagonal(t)
        d = np.hypot(centre[:, 0] - X0 - u, centre[:, 1] - Y0 - v)
        near = (d < ARM_NEAR) & ~on_deck
        low = np.where(near, np.maximum(low, ARM_SIDE), low)
        high = np.where(near, np.maximum(high, low), high)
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
    """Le dôme : la halle (ses murs ferment la course ; sa porte aussi, pendant)"""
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
    # (l'axe : la porte, hors du dôme ; les pièges, sur la route au sol)
    if inside(outline, *DOOR):
        problems.append("%s: its door inside its dome" % ID)
    off, length, total = _CACHE["offsets"]
    report = "%s: %d line points (%.0f px, the axis %.0f; up to %.0f px off it), %d " \
        "checkpoints, %d item boxes, %d stretches over another; between two " \
        "checkpoints the line %.0f px over itself at most; %d traps" % (
            ID, n, length, total, off, len(marks), len(entry["boxes"]),
            len(entry["over"]), worst, len(traps()))
    return problems, report


def view(base, out):
    """La ligne sur la halle (ses points de passage, boîtes, pièges)"""
    from PIL import Image, ImageDraw
    entry = race_data(base)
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
    for trap in traps():
        x, y = trap["x"], trap["y"]
        if trap["type"] == "crusher":
            w = trap["width"] / 2
            draw.rectangle([at((x - w, y - w)), at((x + w, y + w))], outline=(255, 80, 60))
        else:
            rr = trap["radius"]
            draw.ellipse([at((x - rr, y - rr)), at((x + rr, y + rr))],
                         outline=(255, 160, 40))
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
