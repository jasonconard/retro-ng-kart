"""
Le Vaisseau alien (« Vaisseau alien », id `alien-ship`) : le sixième circuit INTÉGRÉ À
L'ÎLE, tout entier DANS LE CIEL (cadrage du joueur, docs/nuit/backlog.md section 4.6).
Il remplace la carte à part du même nom (ses records et sa coupe gardent l'id) ; son
tracé reprend celui de l'ancien circuit (des couloirs droits sur trois niveaux, la
salle du générateur traversée deux fois au-dessus de son puits d'énergie, la grande
baie du cockpit), réadapté au volume du vaisseau.

- **Le vaisseau mère** plane à Z0 px au-dessus du SITE DU CRASH du désert (il est venu
  chercher l'épave) : une soucoupe de HULL px de rayon dont le centre est au-dessus du
  cratère (près de l'épave). Rien n'en est dans la carte de hauteurs : sa coque, son
  intérieur et son décor sont dessinés par le jeu depuis island.json `mothership`
  (hub-mothership.ts : un modèle proche, un modèle de loin, les matériaux des
  tabliers) ; ses sols sont des tabliers (decks.py, style « alien », sans pile : tout
  en l'air) et des plates-formes (hub-platforms.ts : le hangar).
- **Le rayon tracteur** : un cercle lumineux au sol (un « rebond guidé » de la Forêt
  des Champignons, world/bouncers.ts, option `beam` : n'importe quel sens, n'importe
  quelle vitesse, une montée lente en ligne droite) dans le cratère, à l'ouest de
  l'épave, hors du contre-la-montre qui descend dans le cratère ; le kart qui y entre
  est aspiré jusqu'au HANGAR ; une plaque ronde dans le sol du hangar (l'iris, juste
  au-dessus du cercle) le redescend à côté du cercle. Accès LIBRE hors course ; en
  course les deux sont coupés (hub-features.ts).
- **Le hangar** (la salle d'arrivée) : une plate-forme large (une bande de
  hub-platforms.ts, ses bords des murs) au sud du vaisseau, ses deux bouts fermés par
  des « murs » (des bandes WALL_RISE px au-dessus du sol du hangar : trop hautes pour y
  monter, trop basses pour passer dessous) sauf les portes où le tablier du circuit
  arrive ; la ligne de départ et son arche, l'iris de la descente, le SOCLE DU
  TÉLÉPORTEUR (éteint : la Station orbitale, prochain chantier ; sa place dans
  island.json `mothership.teleporter`).
- **Le tracé** : une boucle fermée, d'un bout à l'autre du hangar par un seul tablier
  bordé de murets lumineux des deux côtés (personne ne tombe) : l'est, la montée au
  niveau 1, la traversée sud de la salle du générateur (au-dessus du puits), la montée
  au niveau 2, la traversée nord, la descente, la grande rangée du cockpit le long de
  sa baie (une chicane), le flanc ouest (une bosse) et retour au hangar.
- **La course** (`race_data`, races.json : circuit_races.py `island_only`) : sa ligne
  K1999, ses points de passage, ses boîtes, ses hauteurs (tout au-dessus de Z0), son
  dôme (le carré du vaisseau) ; au sol, seul le cercle du rayon est réservé
  (`groundBox` : course-ground.ts, aucun défi dedans).

Tout est fait EN DERNIER de l'export (`build`, après la Mine de cristaux) : rien
d'autre ne bouge au sol que les débris retirés autour du cercle et de sa sortie. Le
site de la course est mis sur sa ligne de départ, en l'air (island.json seulement :
SITES garde l'ancien point au bord du cratère, ses routes et ses panneaux).

usage : .venv/bin/python tools/hub/alien_mothership.py [dossier de l'île] [--view out.png]
"""

import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from decks import centre_line  # noqa: E402

SEED = 1987 + 10200
ID = "alien-ship"
NAME = "Vaisseau alien"

#: Le cercle du rayon tracteur au sol (px de carte : dans le cratère, à l'ouest de
#: l'épave (19 210, 14 540), à 200 px du contre-la-montre qui descend en x 19 165) ; son
#: rayon de déclenchement, celui du disque dessiné (hub-markers.ts PAD_RADIUS)
BEAM = (18960.0, 14760.0)
BEAM_R = 40.0
#: Le vaisseau : le carré de son circuit (S px de côté) posé pour que l'iris du hangar
#: (IRIS, px depuis son coin nord-ouest) soit juste au-dessus du cercle
S = 1152.0
IRIS = (480.0, 1085.0)
X0, Y0 = BEAM[0] - IRIS[0], BEAM[1] - IRIS[1]
X1, Y1 = X0 + S, Y0 + S
#: Le niveau 0 du circuit (px au-dessus de la mer) ; les deux autres au-dessus
Z0 = 1500.0
LEVELS = (0.0, 26.0, 52.0)
#: La coque (px, autour du milieu du carré) : le rayon du sol de l'intérieur, de la
#: coque ; le profil de la coque (rayon, hauteur au-dessus de Z0), du dessous au
#: sommet (hub-mothership.ts le tourne) ; le sol de l'intérieur (px sous Z0)
FLOOR_R = 735.0
HULL = 790.0
FLOOR_DROP = 30.0
PROFILE = [(0.0, -160.0), (240.0, -160.0), (380.0, -140.0), (560.0, -100.0),
           (700.0, -50.0), (770.0, -10.0), (790.0, 30.0), (790.0, 70.0),
           (770.0, 150.0), (600.0, 210.0), (380.0, 260.0), (150.0, 295.0),
           (0.0, 300.0)]
#: Les hublots (tous les PORTHOLE_EVERY secteurs de la coque, entre ces hauteurs) et la
#: grande baie du cockpit (son milieu, sa demi-ouverture en degrés, angle de carte : 0
#: est, 90 sud), au bout de la rangée du cockpit
SECTORS = 96
PORTHOLE_EVERY = 4
PORTHOLE_Z = (30.0, 110.0)
WINDOW = (205.0, 18.0)
WINDOW_Z = (-10.0, 150.0)


def P(u, v, r=None):
    """Un point du vaisseau (u vers l'est, v vers le sud, px depuis le coin nord-ouest
    de son carré) en px de carte, son rayon d'arrondi"""
    return (X0 + u, Y0 + v) + ((float(r),) if r else ())


#: Le milieu de la coque (celui du tracé, au sud du milieu du carré)
CENTRE = P(575.0, 670.0)
#: Le hangar : sa bande (de l'ouest à l'est, sur V_HANGAR), sa demi-largeur, ses
#: murs ; la porte de chaque bout (la demi-largeur du tablier et de ses murets)
V_HANGAR = 1000.0
HANGAR_U = (300.0, 820.0)
HANGAR_HALF = 120.0
HANGAR_RIM = 8.0
#: Un mur du hangar : une bande à WALL_RISE px au-dessus de son sol, WALL_HALF px de
#: demi-épaisseur, juste au-delà de son bout (hub-platforms.ts PLATFORM_STEP 6,
#: PLATFORM_HEADROOM 14 : ni marche ni passage dessous)
WALL_RISE = 10.0
WALL_HALF = 6.0
#: Le tracé : sa demi-largeur, le rayon de ses virages
HALF = 40.0
RIM = 8.0
TURN = 100.0
DOOR = HALF + RIM
#: La ligne de départ (u, sur V_HANGAR ; la course part plein est), le socle du
#: téléporteur (u, v), l'arrivée du rayon dans le hangar (u, v), la sortie de la descente
#: au sol (px de carte à côté du cercle)
START_U = 640.0
TELEPORTER = (420.0, 915.0)
ARRIVAL = (IRIS[0], V_HANGAR - 4.0)
GROUND_OUT = (BEAM[0] + 112.0, BEAM[1])
#: La montée et la descente (ms) ; le rayon de l'iris (px)
LIFT_TIME = 3800
DROP_TIME = 3000
#: La descente en deux temps : tout droit dans le tube jusque sous la coque (sa part
#: du temps, sa marge sous le ventre en px), puis en biais jusqu'à côté du cercle
DROP_SHAFT = 0.35
#: La montée en deux temps aussi : droit dans le tube jusqu'au-dessus de l'iris (sa
#: part du temps, sa hauteur au-dessus du sol du hangar), puis posé à l'arrivée
LIFT_SHAFT = 0.85
LIFT_OVER = 10.0
DROP_CLEAR = 50.0
IRIS_R = 34.0
#: Le générateur entre les deux traversées (u, v), son puits (rayon px)
GENERATOR = (640.0, 607.0)
WELL_R = 175.0

#: Les points du tablier (u, v, rayon) de la porte est du hangar à sa porte ouest
LINE = [(HANGAR_U[1], V_HANGAR), (1040.0, V_HANGAR, TURN), (1040.0, 744.0, TURN),
        (240.0, 744.0, TURN), (240.0, 470.0, TURN), (1040.0, 470.0, TURN),
        (1040.0, 220.0, TURN), (720.0, 220.0, 90.0), (620.0, 300.0, 90.0),
        (440.0, 300.0, 90.0), (340.0, 220.0, 90.0), (110.0, 220.0, TURN),
        (110.0, V_HANGAR, TURN), (HANGAR_U[0], V_HANGAR)]


def deck_line():
    """Le tablier tel que dessiné (px de carte, un point tous les 16 px)"""
    return centre_line([P(*p) for p in LINE])


def _along(xy):
    return np.r_[0, np.cumsum(np.hypot(*np.diff(np.asarray(xy, float), axis=0).T))]


def _s_at(xy, s, u, v):
    """La distance le long du tablier au point le plus proche de (u, v)"""
    x, y = P(u, v)
    return float(s[int(np.argmin(np.hypot(xy[:, 0] - x, xy[:, 1] - y)))])


def deck_specs():
    """Le tablier du tracé (decks.py), son profil : les montées et la descente sur les
    côtés est et ouest, une bosse sur le flanc ouest"""
    xy = deck_line()
    s = _along(xy)
    L0, L1, L2 = (Z0 + v for v in LEVELS)
    a = _s_at(xy, s, 960, V_HANGAR)
    b = _s_at(xy, s, 980, 744)
    c = _s_at(xy, s, 330, 744)
    d = _s_at(xy, s, 330, 470)
    e = _s_at(xy, s, 980, 470)
    f = _s_at(xy, s, 900, 220)
    g = _s_at(xy, s, 110, 520)
    m = _s_at(xy, s, 110, 620)
    n = _s_at(xy, s, 110, 720)
    profile = [(0, L0), (a, L0), (b, L1), (c, L1), (d, L2), (e, L2), (f, L0),
               (g, L0), (m, L0 + 12.0), (n, L0), (-1, L0)]
    return [{"id": "vaisseau-circuit", "style": "alien", "half": HALF, "rim": RIM,
             "line": [P(*p) for p in LINE], "profile": profile, "ease": 90.0,
             "bare": [(0, 99999)]}]


def platforms():
    """island.json's `platforms` du hangar : son sol (une bande, ses bords des murs) et
    les murs de ses deux bouts (des bandes à WALL_RISE px), hors des portes"""
    x0, y = P(HANGAR_U[0], V_HANGAR)
    x1, _ = P(HANGAR_U[1], V_HANGAR)
    out = [{"a": [round(x0, 1), round(y, 1), Z0], "b": [round(x1, 1), round(y, 1), Z0],
            "half": HANGAR_HALF, "rims": [HANGAR_RIM, HANGAR_RIM]}]
    top = HANGAR_HALF + HANGAR_RIM
    for x, out_x in ((x0, -WALL_HALF), (x1, WALL_HALF)):
        wx = round(x + out_x, 1)
        for v0, v1 in ((-top, -DOOR), (DOOR, top)):
            out.append({"a": [wx, round(y + v0, 1), Z0 + WALL_RISE],
                        "b": [wx, round(y + v1, 1), Z0 + WALL_RISE],
                        "half": WALL_HALF})
    return out


def start_line():
    """Le milieu de la ligne de départ (px de carte) ; la course part plein est"""
    return P(START_U, V_HANGAR)


#: La demi-largeur de l'arche du départ : ses piliers DANS le hangar, hors de la piste
#: marquée (à HANGAR_HALF + 10, ils étaient dans les murs : pas de départ visible)
ARCH_HALF = 88.0
#: La grille (race.service.ts getGrid : 8 places, deux colonnes, la pole au nord)
GRID_FIRST = 16.0
GRID_ROW = 20.0
GRID_OFFSET = 10.0
GRID_SIDE = 22.0


def grid_places():
    lx, ly = start_line()
    return [(lx - GRID_FIRST - (k // 2) * GRID_ROW - (k % 2) * GRID_OFFSET,
             ly + (-GRID_SIDE if k % 2 == 0 else GRID_SIDE)) for k in range(8)]


def site():
    """L'entrée island.json de la course : sur sa ligne de départ, EN L'AIR (h : le sol
    du hangar ; hub-markers.ts y pose l'arche, l'invite ne vient qu'à cette hauteur),
    l'arche le long du hangar (`archWay` : son sens, sa demi-largeur)"""
    x, y = start_line()
    return {"id": ID, "name": NAME, "kind": "race", "x": int(x), "y": int(y),
            "h": Z0, "archWay": [1, 0, ARCH_HALF], "quiet": True}


# ---- Les dangers, les planches de vitesse, le décor (retour du joueur, 2026-12-22) ----

#: Les portes électriques : (u, v, le sens de la route (degrés), niveau) ; deux plaques
#: côte à côte (ARC_SIDE px de l'axe) qui s'allument TOUR À TOUR : une moitié de la
#: route est toujours libre (jamais les deux, l'avertissement compris)
ARCS = [(520.0, 744.0, 180.0, 1), (790.0, 470.0, 0.0, 2), (530.0, 300.0, 180.0, 0)]
ARC_SIDE, ARC_R = 22.0, 15.0
ARC_PERIOD, ARC_ON, ARC_WARN = 4200, 1200, 700
ARC_SLOW = 0.9
ARC_COLOR = "#b56bff"
#: Les planches de vitesse, sur les lignes droites : (u, v, sens, niveau) ; 40 px de
#: long, 28 px de large (hub-boost.ts) : le tiers de la route, à côté de l'axe
BOOSTS = [(400.0, V_HANGAR - 20.0, 0.0, 0), (850.0, 744.0 + 18.0, 180.0, 1),
          (440.0, 470.0 - 18.0, 0.0, 2)]
#: Le décor : la place gardée autour du tablier (px du bord de ses murets)
DECOR_ROOM = 8.0


def traps():
    """features.json : les plaques électriques (`arc`, `level` : la hauteur du tablier,
    un kart sous le vaisseau ou à un autre étage n'y est pas)"""
    assert ARC_ON + ARC_WARN < ARC_PERIOD / 2
    out = []
    for n, (u, v, way, level) in enumerate(ARCS):
        a = math.radians(way)
        for k, side in enumerate((-1, 1)):
            x, y = P(u - math.sin(a) * ARC_SIDE * side, v + math.cos(a) * ARC_SIDE * side)
            out.append({"type": "arc", "x": round(x, 1), "y": round(y, 1),
                        "radius": ARC_R, "period": ARC_PERIOD, "on": ARC_ON,
                        "phase": (n * 700 + k * ARC_PERIOD // 2) % ARC_PERIOD,
                        "color": ARC_COLOR, "slow": ARC_SLOW,
                        "level": Z0 + LEVELS[level]})
    return out


def boosts():
    """island.json `mothership.boosts` : [x, y, sens (degrés), hauteur derrière, devant]"""
    return [[*(round(c, 1) for c in P(u, v)), way, Z0 + LEVELS[k], Z0 + LEVELS[k]]
            for u, v, way, k in BOOSTS]


def dangers():
    """features.json's group du circuit en l'air (le groupe `ID` n'a que le rayon : sa
    boîte est au sol)"""
    return {"id": ID + "-dangers", "name": NAME,
            "box": [int(X0), int(Y0), int(math.ceil(X1)), int(math.ceil(Y1))],
            "groundBox": ground_box(), "traps": traps(), "conveyors": []}


def decor():
    """island.json `mothership.decor` : [genre, x, y, cap (degrés), taille] ; posé sur le
    sol de l'intérieur, jamais sur le tablier ni le puits ni le hangar"""
    from scipy.spatial import cKDTree
    track = cKDTree(deck_line())
    rng = np.random.default_rng(SEED + 40)
    out, taken = [], []
    hx0, hx1 = HANGAR_U[0] - 30, HANGAR_U[1] + 30
    hv0, hv1 = V_HANGAR - HANGAR_HALF - 30, V_HANGAR + HANGAR_HALF + 30

    def put(kind, u, v, rot, size, r):
        x, y = P(u, v)
        if track.query((x, y))[0] < HALF + RIM + DECOR_ROOM + r or \
                math.hypot(x - CENTRE[0], y - CENTRE[1]) > FLOOR_R - 70 - r or \
                math.hypot(u - GENERATOR[0], v - GENERATOR[1]) < WELL_R + 14 + r or \
                (hx0 - r < u < hx1 + r and hv0 - r < v < hv1 + r) or \
                any(math.hypot(u - a, v - b) < r + q + 6 for a, b, q in taken):
            return False
        taken.append((u, v, r))
        out.append([kind, round(x, 1), round(y, 1), int(rot) % 360, size])
        return True

    # (une bobine de chaque côté de chaque porte électrique : on la voit de loin)
    for u, v, way, _ in ARCS:
        a = math.radians(way)
        for side in (-1, 1):
            for off in (66.0, 74.0, 84.0):
                if put("coil", u - math.sin(a) * off * side, v + math.cos(a) * off * side,
                       0, 1.0, 9.0):
                    break
    # (des cuves à spécimens, des caisses, des soucoupes au repos, des cristaux
    # d'énergie, en grappes)
    for kind, count, r in (("saucer", 5, 34.0), ("tank", 26, 13.0), ("crystal", 14, 14.0),
                           ("crate", 26, 14.0)):
        done = 0
        for _ in range(4000):
            if done >= count:
                break
            u, v = rng.uniform(-150, 1300), rng.uniform(-60, 1400)
            size = round(float(rng.uniform(0.85, 1.25)), 2)
            done += put(kind, u, v, rng.integers(0, 360), size, r)
    return out


def hull_under(r):
    """La hauteur (px au-dessus de Z0) du dessous de la coque à r px du milieu"""
    lower = [(rr, z) for rr, z in PROFILE[:7]]
    rs, zs = zip(*lower)
    return float(np.interp(r, rs, zs))


def mothership(ground_beam, ground_out):
    """island.json `mothership` : tout ce que hub-mothership.ts dessine et ce dont le
    jeu a besoin (px de carte, hauteurs absolues)"""
    cx, cy = CENTRE
    ix, iy = P(*IRIS)
    under = Z0 + hull_under(math.hypot(ix - cx, iy - cy))
    hx0, hy0 = P(HANGAR_U[0], V_HANGAR - HANGAR_HALF - HANGAR_RIM)
    hx1, hy1 = P(HANGAR_U[1], V_HANGAR + HANGAR_HALF + HANGAR_RIM)
    tx, ty = P(*TELEPORTER)
    gx, gy = P(*GENERATOR)
    return {
        "x": round(cx, 1), "y": round(cy, 1), "z": Z0,
        "box": [round(X0, 1), round(Y0, 1), round(X1, 1), round(Y1, 1)],
        "floor": FLOOR_R, "drop": FLOOR_DROP, "hull": HULL,
        "profile": [[r, z] for r, z in PROFILE],
        "sectors": SECTORS, "portholes": [PORTHOLE_EVERY, *PORTHOLE_Z],
        "window": [*WINDOW, *WINDOW_Z],
        "hangar": [round(hx0, 1), round(hy0, 1), round(hx1, 1), round(hy1, 1)],
        "doors": DOOR,
        # (le rayon : son cercle au sol (x, y, le sol), le dessous de la coque au-dessus)
        "beam": [BEAM[0], BEAM[1], round(ground_beam, 1), round(under, 1)],
        "iris": [round(ix, 1), round(iy, 1), Z0],
        "out": [GROUND_OUT[0], GROUND_OUT[1], round(ground_out, 1)],
        # (le téléporteur vers la Station orbitale : éteint, son socle ; le chantier
        # suivant y branche son départ)
        "teleporter": [round(tx, 1), round(ty, 1), Z0],
        "generator": [round(gx, 1), round(gy, 1), WELL_R],
        # (la ligne de départ peinte : x, y, sa demi-largeur ; la grille)
        "start": [*(round(c, 1) for c in start_line()), 60.0],
        "grid": [[round(x, 1), round(y, 1)] for x, y in grid_places()],
        "boosts": boosts(),
        "decor": decor(),
    }


def bouncers(ground_beam, ground_out):
    """features.json `bouncers` : le rayon (le cercle au sol jusqu'au hangar) et la
    descente (l'iris jusqu'à côté du cercle), `beam` (world/bouncers.ts)"""
    ax, ay = P(*ARRIVAL)
    ix, iy = P(*IRIS)
    cx, cy = CENTRE
    shaft = round(Z0 + hull_under(math.hypot(ix - cx, iy - cy)) - DROP_CLEAR, 1)
    return [
        # (la montée : droit dans le tube jusqu'au-dessus de l'iris…)
        {"x": BEAM[0], "y": BEAM[1], "z": round(ground_beam, 1), "r": BEAM_R,
         "ground": True, "to": [round(ix, 1), round(iy, 1), Z0 + LIFT_OVER],
         "peak": 0, "time": round(LIFT_TIME * LIFT_SHAFT), "next": 3, "steer": 0,
         "beam": True},
        # (la descente : tout droit dans le tube, jusque sous le ventre…)
        {"x": round(ix, 1), "y": round(iy, 1), "z": Z0, "r": IRIS_R,
         "ground": True, "to": [round(ix, 1), round(iy, 1), shaft],
         "peak": 0, "time": round(DROP_TIME * DROP_SHAFT), "next": 2, "steer": 0,
         "beam": True},
        # (… puis en biais, hors de la coque, jusqu'à côté du cercle)
        {"x": round(ix, 1), "y": round(iy, 1), "z": shaft, "r": IRIS_R,
         "ground": False, "to": [GROUND_OUT[0], GROUND_OUT[1], round(ground_out, 1)],
         "peak": 0, "time": round(DROP_TIME * (1 - DROP_SHAFT)), "next": -1,
         "steer": 0, "beam": True},
        # (… puis posé à l'arrivée du hangar, hors de l'iris)
        {"x": round(ix, 1), "y": round(iy, 1), "z": Z0 + LIFT_OVER, "r": IRIS_R,
         "ground": False, "to": [round(ax, 1), round(ay, 1), Z0], "peak": 0,
         "time": round(LIFT_TIME * (1 - LIFT_SHAFT)), "next": -1, "steer": 0,
         "beam": True},
    ]


#: Le carré réservé au sol autour du cercle et de la sortie (px)
GROUND_ROOM = 70.0


def ground_box():
    """Le seul morceau du domaine au sol : le cercle du rayon et la sortie"""
    xs = (BEAM[0], GROUND_OUT[0])
    ys = (BEAM[1], GROUND_OUT[1])
    return [int(min(xs) - GROUND_ROOM), int(min(ys) - GROUND_ROOM),
            int(math.ceil(max(xs) + GROUND_ROOM)), int(math.ceil(max(ys) + GROUND_ROOM))]


def group(heights, cell):
    """features.json's group du vaisseau (circuit_features.write_features `more`) : le
    rayon et la descente ; sa boîte : le cercle au sol (l'iris est juste au-dessus)"""
    from check_island import height_at
    gb = float(height_at(heights, cell, *BEAM))
    go = float(height_at(heights, cell, *GROUND_OUT))
    # (le téléporteur du hangar vers la Station orbitale : orbital_station.py)
    from orbital_station import teleports
    go_up, _ = teleports(mothership(gb, go)["teleporter"], teleporter_back())
    return {"id": ID, "name": NAME, "box": ground_box(), "traps": [], "conveyors": [],
            "bouncers": bouncers(gb, go) + [go_up]}


def teleporter_back():
    """Le retour de la Station orbitale dans le hangar : à côté du socle, vers l'est
    (x, y, z, cap en degrés)"""
    tx, ty = P(TELEPORTER[0] + 80.0, TELEPORTER[1] + 45.0)
    return [round(tx, 1), round(ty, 1), Z0, 90]


# ---- L'export ----

def build(fin, hq, attrs, props, prop_types, cell, height_unit, seed=SEED):
    """Le vaisseau sur l'île exportée (en dernier). Renvoie un dict : props (les débris
    autour du cercle et de la sortie retirés), decks, platforms, site, map (le tracé
    pour la carte), mothership (island.json)"""
    from decks import lay_decks
    from check_island import height_at
    h = hq * height_unit
    kept, gone = [], 0
    for p in props:
        if min(math.hypot(p[1] - BEAM[0], p[2] - BEAM[1]),
               math.hypot(p[1] - GROUND_OUT[0], p[2] - GROUND_OUT[1])) < GROUND_ROOM:
            gone += 1
            continue
        kept.append(p)
    props, decks = lay_decks(kept, prop_types, h, attrs, cell, seed, decks=deck_specs())
    gb = float(height_at(h, cell, *BEAM))
    go = float(height_at(h, cell, *GROUND_OUT))
    ship = mothership(gb, go)
    total = sum(_along(np.asarray(d["line"])[:, :2])[-1] for d in decks) + \
        (HANGAR_U[1] - HANGAR_U[0])
    print("vaisseau: (%d, %d)-(%d, %d) à %.0f px, coque de %.0f px de rayon, cercle du "
          "rayon (%d, %d) au sol à %.0f px, %d décors retirés, tracé %.0f px" % (
              X0, Y0, X1, Y1, Z0, HULL, BEAM[0], BEAM[1], gb, gone, total))
    lines = [[[round(float(a), 1), round(float(b), 1)] for a, b in
              np.asarray(d["line"])[:, :2]] for d in decks]
    x0, y = P(HANGAR_U[0], V_HANGAR)
    x1, _ = P(HANGAR_U[1], V_HANGAR)
    lines.append([[round(x0, 1), round(y, 1)], [round(x1, 1), round(y, 1)]])
    return {"props": props, "decks": decks, "platforms": platforms(), "site": site(),
            "map": lines, "mothership": ship}


# ---- La course (races.json) ----

MUSIC = "assets/m4a/pixel-speedster.m4a"
MUSIC_VOLUME = 0.5
STEP = 6.0
EDGE = 22.0
BEND = 500.0
BEND_NEAR = 60.0
OUTSIDE = 4.0
DECK_INSIDE = 10.0
MARGIN = 6.0
EASE_LINE = 1.5
#: Dans le hangar, la ligne pas plus loin que ça de l'axe (px : loin de l'iris et du
#: socle du téléporteur)
HANGAR_LINE = 60.0
#: Les points de passage (leur part du tour), les rangées de boîtes
MARKS = (0.12, 0.25, 0.37, 0.5, 0.62, 0.75, 0.87)
PAST = 10.0
DOME_IN = 6.0
ROWS = (0.05, 0.3, 0.55, 0.8)
BOXES = 4
SPACING = 9.0
OVER_RISE = 40.0
OVER_NEAR = 40.0


def axis(base):
    """L'axe du tracé depuis la ligne de départ, un tour : `xy`, `z`, `half`, `s`,
    `hangar` (px le long : les deux morceaux du hangar), `info`, `start`"""
    from check_island import load
    from gorge_race import _chain
    info, _, _, _, _ = load(base)
    laid = {d["id"]: d for d in info.get("decks", [])}
    assert "vaisseau-circuit" in laid, "no deck vaisseau-circuit on the island"
    line = np.asarray(laid["vaisseau-circuit"]["line"], float)
    sx, sy = start_line()
    ex, _ = P(HANGAR_U[1], V_HANGAR)
    wx, _ = P(HANGAR_U[0], V_HANGAR)
    n1 = max(2, int(math.ceil((ex - sx) / 8)))
    n2 = max(2, int(math.ceil((sx - wx) / 8)))
    head = np.stack([np.linspace(sx, ex, n1 + 1), np.full(n1 + 1, sy)], 1)
    tail = np.stack([np.linspace(wx, sx, n2 + 1), np.full(n2 + 1, sy)], 1)
    parts = [(head, HANGAR_LINE + EDGE, np.full(len(head), Z0)),
             (line[:, :2], laid["vaisseau-circuit"]["half"], line[:, 2]),
             (tail, HANGAR_LINE + EDGE, np.full(len(tail), Z0))]
    xy, half, z = _chain(parts)
    s = _along(xy)
    h0 = float(s[len(head) - 1])
    h1 = float(s[-len(tail)])
    return {"xy": xy, "z": z, "half": half, "s": s, "hangar": (h0, h1),
            "info": info, "start": (sx, sy)}


def racing_line(base):
    """La ligne de course (K1999, gorge_race.py racing_offsets), comme celle de la Mine
    de cristaux"""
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
    h0, h1 = ax["hangar"]
    on_deck = (at >= h0) & (at <= h1)
    out = np.where(on_deck, -DECK_INSIDE, OUTSIDE)
    high = np.where(turn < 0, np.minimum(high, out), high)
    low = np.where(turn > 0, np.maximum(low, -out), low)
    low, high = np.maximum(low, -limit), np.minimum(high, limit)
    high = np.maximum(high, low)
    for _ in range(2):
        for j in range(1, 2 * n):
            i, hh = j % n, (j - 1) % n
            high[i] = max(low[i], min(high[i], high[hh] + EASE_LINE))
            low[i] = min(high[i], max(low[i], low[hh] - EASE_LINE))
        for j in range(2 * n - 1, 0, -1):
            i, hh = (j - 1) % n, j % n
            high[i] = max(low[i], min(high[i], high[hh] + EASE_LINE))
            low[i] = min(high[i], max(low[i], low[hh] - EASE_LINE))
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
    """Le dôme : le carré du vaisseau (le rayon de descente coupé pendant la course)"""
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
    h0 = HANGAR_HALF + PAST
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
        # (au sol, seul le cercle du rayon est du domaine : course-ground.ts)
        "groundBox": ground_box(),
        "over": overs(line, z),
    }
    _CACHE["key"] = (base, key)
    _CACHE["entry"] = json.dumps(entry)
    _CACHE["offsets"] = (float(np.abs(r["off"]).max()), r["length"], float(total))
    return entry


DOME_ROOM = 40.0
GATE_LEVELS = 30.0


def check(base):
    """check_island.py's (circuit_races.py `check`) : l'entrée écrite (races.json) est
    celle d'aujourd'hui et elle tient ; le vaisseau, le rayon et le hangar écrits
    (island.json, features.json) : (problèmes, compte rendu)"""
    from circuit_races import inside
    from gorge_race import _cross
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
        if abs(entry["levels"][k] - z[m]) > GATE_LEVELS:
            problems.append("%s: checkpoint %d's level off its line's" % (ID, k))
    if z.min() < Z0 - 1:
        problems.append("%s: its line under the ship's floor (%.0f px)" % (ID, z.min()))
    outline = [tuple(p) for p in np.array(entry["dome"]).reshape(-1, 2)]
    x0, y0 = np.min(outline, axis=0)
    x1, y1 = np.max(outline, axis=0)
    tight = [p for p in line if min(p[0] - x0, x1 - p[0], p[1] - y0, y1 - p[1]) <
             DOME_ROOM]
    if tight:
        problems.append("%s: %d points of its line against its dome" % (ID, len(tight)))
    for x, y in entry["grid"] + entry["boxes"]:
        if not inside(outline, x, y):
            problems.append("%s: a grid's place or an item box out of its dome" % ID)
            break
    # (le vaisseau dans island.json, le rayon dans features.json)
    info = json.load(open(os.path.join(base, "island.json")))
    ship = info.get("mothership")
    if not ship:
        problems.append("%s: no mothership in island.json" % ID)
    else:
        bx, by = ship["beam"][:2]
        ix, iy = ship["iris"][:2]
        if math.hypot(bx - ix, by - iy) > 1:
            problems.append("%s: the iris is not over the beam's circle" % ID)
        if len(ship.get("teleporter", [])) != 3:
            problems.append("%s: no teleporter's place" % ID)
    fpath = os.path.join(base, "features.json")
    groups = json.load(open(fpath)).get("circuits", []) if os.path.exists(fpath) else []
    mine = next((g for g in groups if g.get("id") == ID), None)
    # (the beam and the way down, each in two stretches: two from the ground)
    if not mine or len([b for b in mine.get("bouncers", [])
                        if b.get("beam") and b.get("ground") and
                        not b.get("teleport")]) != 2:
        problems.append("%s: its beam and its way down not in features.json" % ID)
    off, length_px, total = _CACHE["offsets"]
    report = "%s: %d line points (%.0f px, the axis %.0f; up to %.0f px off it), %d " \
        "checkpoints, %d item boxes, %d stretches over another" % (
            ID, n, length_px, total, off, len(marks), len(entry["boxes"]),
            len(entry["over"]))
    return problems, report


def view(base, out):
    """Le tracé de haut : le carré, la coque, le hangar, le tablier, la ligne"""
    from PIL import Image, ImageDraw
    scale = 0.6
    pad = 300
    W = int((S + 2 * pad) * scale)
    im = Image.new("RGB", (W, W), (24, 26, 34))
    d = ImageDraw.Draw(im)

    def px(x, y):
        return ((x - X0 + pad) * scale, (y - Y0 + pad) * scale)
    cx, cy = CENTRE
    c = px(cx, cy)
    d.ellipse([c[0] - HULL * scale, c[1] - HULL * scale, c[0] + HULL * scale,
               c[1] + HULL * scale], outline=(120, 130, 150), width=2)
    g = px(*P(*GENERATOR))
    d.ellipse([g[0] - WELL_R * scale, g[1] - WELL_R * scale, g[0] + WELL_R * scale,
               g[1] + WELL_R * scale], outline=(80, 220, 255), width=2)
    info = json.load(open(os.path.join(base, "island.json")))
    for deck in info.get("decks", []):
        if deck["id"].startswith("vaisseau-"):
            d.line([px(p[0], p[1]) for p in deck["line"]], fill=(110, 110, 160),
                   width=int(2 * HALF * scale))
    for p in info.get("mothership", {}) and platforms():
        a, b = px(*p["a"][:2]), px(*p["b"][:2])
        d.line([a, b], fill=(150, 150, 90) if p["half"] > 10 else (255, 80, 80),
               width=max(2, int(2 * p["half"] * scale)))
    try:
        entry = race_data(base)
        line = np.array(entry["line"]).reshape(-1, 2)
        d.line([px(*p) for p in line], fill=(255, 60, 60), width=2)
        for gt in entry["checkpoints"]:
            d.line([px(gt[0], gt[1]), px(gt[2], gt[3])], fill=(60, 255, 60), width=2)
        for b in entry["boxes"]:
            q = px(*b)
            d.ellipse([q[0] - 3, q[1] - 3, q[0] + 3, q[1] + 3], fill=(255, 220, 0))
    except AssertionError as error:
        print("view: no race line (%s)" % error)
    for (x, y), col in ((P(*IRIS), (90, 255, 210)), (P(*TELEPORTER), (200, 120, 255))):
        q = px(x, y)
        d.ellipse([q[0] - 8, q[1] - 8, q[0] + 8, q[1] + 8], outline=col, width=2)
    im.save(out)
    print("view:", out)


def main():
    argv = sys.argv[1:]
    out = None
    if "--view" in argv:
        k = argv.index("--view")
        out = argv[k + 1]
        argv = argv[:k] + argv[k + 2:]
    base = argv[0] if argv else os.path.join(HERE, "..", "..", "src", "assets", "hub",
                                             "island1")
    if out:
        view(base, out)
        return
    problems, report = check(base)
    print(report)
    for p in problems:
        print("  ", p)


if __name__ == "__main__":
    main()
