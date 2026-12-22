"""
Le vocabulaire commun des rues de la ville : une seule ville, trois accents (la grille
générale, city_streets.py ; Retro City, le quartier à la New York, retro_city.py ; la
Visite Urbaine, le quartier parisien, visite_urbaine.py). Les couleurs, les largeurs,
les marquages et la hauteur des trottoirs ne sont écrits qu'ici ; les générateurs les
lisent, city_sidewalks.py en fait les trottoirs en relief et les lignes nettes.

La hiérarchie :
- le BOULEVARD (une route de l'île dans la ville, demi-largeur 26 px) : ligne médiane en
  longs tirets, lignes de rive, passages piétons, trottoirs larges ;
- la RUE (demi-largeur 16 px) : tirets courts, passages piétons, lignes d'arrêt ;
- la RUELLE (demi-largeur 11 px) : pavée, sans ligne, ses trottoirs plus larges.

Pour savoir si un point est sur un trottoir (et à quelle hauteur) :
`sidewalk_height(x, y)` sur l'île exportée, ou `Streets(données).height(x, y)`.
"""

import json
import math
import os

import numpy as np

#: px : le dessus d'un trottoir au-dessus de la chaussée ; le même à un bateau (devant
#: un passage piéton)
SIDEWALK_HEIGHT = 1.2
DROPPED_HEIGHT = 0.2
#: Un bateau : sa demi-largeur, ses deux joues en pente, sa profondeur (px)
DROP_HALF = 8.0
DROP_SIDE = 3.0
DROP_DEPTH = 6.0

#: Les demi-largeurs de chaussée (px), le bord extérieur du trottoir d'une rue (depuis
#: son axe), la largeur du trottoir d'un boulevard, d'une allée d'un quartier
STREET_HALF, ALLEY_HALF, AVENUE_HALF = 16, 11, 26
STREET_WALK = 28
AVENUE_WALK, WAY_WALK = 26, 16
#: Les angles des trottoirs aux carrefours (rayon, px) : entre rues, contre un
#: boulevard, dans un quartier
CORNER, CORNER_AVENUE, CORNER_QUARTER = 7.0, 10.0, 14.0

#: Le mobilier à l'échelle de l'île (3,5 px le mètre) : l'échelle (%) d'un réverbère
#: sur un boulevard (26 px), dans une rue ou un square (18 px), d'un feu (14 px)
LAMP_AVENUE, LAMP_STREET, SIGNAL = 65, 45, 61

#: Les couleurs (sRGB) : la chaussée, celle d'une ruelle, le caniveau, les lignes
ASPHALT = (72, 74, 82)
ALLEY = (92, 94, 104)
GUTTER = (56, 57, 64)
#: Les pavés de Paris : un rang (px), leurs joints
SETT = 14.0
SETT_JOINT = (88, 84, 81)
LINE = (232, 230, 220)
YELLOW = (232, 190, 70)
#: Le trottoir (deux teintes de dalles proches), sa bordure (dessus), sa face, et la
#: cour d'un bloc bâti : la ville, New York (un béton plus froid), Paris (la pierre
#: calcaire, plus chaude)
STYLES = {
    "city": {"slabs": ((182, 179, 172), (174, 171, 165)), "curb": (214, 211, 203),
             "face": (138, 136, 132), "court": (163, 159, 158)},
    "newyork": {"slabs": ((176, 177, 176), (168, 169, 169)), "curb": (206, 207, 206),
                "face": (128, 130, 132), "court": (158, 158, 160)},
    "paris": {"slabs": ((196, 187, 168), (188, 179, 161)), "curb": (216, 208, 192),
              "face": (146, 138, 124), "court": (172, 163, 147)},
}
#: La couverture de pierre au bord des quais (promenade.py)
COPING = (214, 209, 197)
STYLE_NAMES = tuple(STYLES)
#: La pelouse d'un square (un bloc sans bâtiment) ; plus claire que 125 de moyenne : la
#: chaussée se reconnaît à sa teinte sur le décalque (check_streets.py, city_life.py)
LAWN = (132, 168, 96)
PAVEMENT = STYLES["city"]["slabs"][0]

#: Les lignes (px) : la largeur d'un tiret, sa longueur et sa période dans une rue, sur
#: un boulevard ; la ligne de rive (largeur, distance à la bordure)
LINE_WIDTH = 1.4
DASH = (14.0, 32.0)
AVENUE_DASH = (20.0, 40.0)
EDGE_WIDTH, EDGE_IN = 1.0, 3.5
#: Un passage piéton : sa longueur le long de la rue, la période et la largeur de ses
#: bandes ; la ligne d'arrêt (sa largeur, son retrait)
ZEBRA_LEN, ZEBRA_PERIOD, ZEBRA_WHITE = 14.0, 8.0, 4.0
STOP_WIDTH, STOP_BACK = 2.0, 4.0


def drop_share(x, y, drop):
    """La part d'un bateau (x, y au milieu de la bordure, nx, ny vers le trottoir) en un
    point : 1 au plus bas, 0 hors de lui"""
    cx, cy, nx, ny = drop
    u = (x - cx) * nx + (y - cy) * ny
    t = abs((x - cx) * -ny + (y - cy) * nx)
    across = min(1.0, max(0.0, (DROP_HALF + DROP_SIDE - t) / DROP_SIDE))
    along = min(1.0, max(0.0, 1 - u / DROP_DEPTH)) if u > -4 else 0.0
    return across * along


class Streets:
    """Les trottoirs exportés (streets.json) : `height(x, y)`, la hauteur du dessus du
    trottoir au-dessus du sol (px ; 0 hors d'un trottoir)"""

    def __init__(self, data):
        self.data = data
        self.k = 1 / data["unit"]
        self.blocks = []
        for block in data["blocks"]:
            rings = [np.array(r, float).reshape(-1, 2) * self.k for r in block["r"]]
            lo, hi = rings[0].min(0), rings[0].max(0)
            self.blocks.append((lo, hi, rings))
        self.lo = np.array([b[0] for b in self.blocks])
        self.hi = np.array([b[1] for b in self.blocks])

    def block_at(self, x, y):
        """Le bloc de trottoir sous un point (son rang), -1 : aucun"""
        inside = np.nonzero((self.lo[:, 0] <= x) & (self.hi[:, 0] >= x) &
                            (self.lo[:, 1] <= y) & (self.hi[:, 1] >= y))[0]
        for n in inside:
            odd = False
            for ring in self.blocks[n][2]:
                a, b = ring, np.roll(ring, -1, axis=0)
                cross = (a[:, 1] > y) != (b[:, 1] > y)
                if cross.any():
                    p, q = a[cross], b[cross]
                    at = p[:, 0] + (y - p[:, 1]) / (q[:, 1] - p[:, 1]) * (q[:, 0] - p[:, 0])
                    odd ^= bool(np.count_nonzero(at > x) % 2)
            if odd:
                return int(n)
        return -1

    def edge(self, x, y):
        """La distance (px) d'un point au bord de trottoir le plus proche"""
        best = math.inf
        near = np.nonzero((self.lo[:, 0] <= x + 40) & (self.hi[:, 0] >= x - 40) &
                          (self.lo[:, 1] <= y + 40) & (self.hi[:, 1] >= y - 40))[0]
        for n in near:
            for a in self.blocks[n][2]:
                d = np.roll(a, -1, axis=0) - a
                t = np.clip(((x - a[:, 0]) * d[:, 0] + (y - a[:, 1]) * d[:, 1]) /
                            np.maximum((d ** 2).sum(1), 1e-9), 0, 1)
                best = min(best, float(np.hypot(a[:, 0] + d[:, 0] * t - x,
                                                a[:, 1] + d[:, 1] * t - y).min()))
        return best

    def height(self, x, y):
        if self.block_at(x, y) < 0:
            return 0.0
        dip = max((drop_share(x, y, d) for d in self.data["drops"]
                   if abs(d[0] - x) < 16 and abs(d[1] - y) < 16), default=0.0)
        return SIDEWALK_HEIGHT + (DROPPED_HEIGHT - SIDEWALK_HEIGHT) * dip


_LOADED = {}


def load_streets(base=None):
    base = base or os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..",
                                "src", "assets", "hub", "island1")
    path = os.path.join(base, "streets.json")
    key = (path, os.path.getmtime(path))
    if key not in _LOADED:
        _LOADED[key] = Streets(json.load(open(path)))
    return _LOADED[key]


def sidewalk_height(x, y, base=None):
    """La hauteur du trottoir en un point de l'île exportée (px au-dessus de la
    chaussée ; 0 : pas de trottoir là)"""
    return load_streets(base).height(x, y)
