"""
La ville vivante : ses commerces, ses immeubles et ses lieux (demande du joueur du
2026-12-22 : « rendre la ville cohérente et homogène, rajouter des commerces, de la
diversité »). Remplace les bâtiments génériques de la ville (`tower`, `block`, `shop`,
`warehouse`... : un par lot de 150 px, chacun sa propre échelle d'étage) par de vrais
ÎLOTS, à l'échelle de Retro City et de la Visite Urbaine (3,5 px le mètre).

- **L'îlot** : les 94 px entre les trottoirs d'un lot (CITY_LOT). Quatre modules (34 x 22
  unités, 51 x 33 px) y tournent en moulinet autour d'une courette : une façade et un
  pignon d'angle sur chacune des quatre rues (`SLOTS`). Un module sur une route, dans
  l'eau, sur une pente ou un décor à garder n'est pas posé ; il laisse un jardin.
- **Les quartiers** (`district`), pour une transition lisible : `midtown` (autour de Retro
  City et du grand carrefour : des tours, qui baissent en s'éloignant), `paris` (autour
  de la Visite Urbaine : immeubles haussmanniens), `port` (Neon Harbour et la côte :
  lofts, enseignes au néon, quelques entrepôts), `faubourg` (la lisière : maisons
  mitoyennes, jardins), `centre` (le reste, mélangé). `MIX` : leurs immeubles.
- **Les commerces** (`shopprop`, 16 : hub-props/city-shops.ts CITY.shops) : tirés d'un sac
  mélangé, jamais deux fois le même à moins de SHOP_APART px, d'abord le long des
  avenues ; le cinéma, le garage et la station-service prennent un îlot.
- **Les lieux** (`SPECIALS`) : école, caserne, marché couvert, terrain de basket,
  chantier, placettes (fontaine ou kiosque, bancs, arbres), parkings plantés.
- **La rue** : des voitures et des camionnettes garées le long du trottoir (jamais près
  d'un carrefour ni sur une route de l'île : `park_cars`), des vélos.

Fait EN DERNIER de l'export, une fois les quartiers posés (island1_map.py) : le terrain,
les rues, le décalque et le mobilier des trottoirs ne changent pas ; seuls partent les
bâtiments génériques et ce qui se trouve SOUS un module (LOOSE). Les tracés des défis
de la ville (src/app/engine/hub/challenges/*.data.ts) restent dégagés.

Ses nombres au hasard : par lot (local_random.py), SEED + 12100.

usage : .venv/bin/python tools/hub/city_life.py [dossier de l'île]
        (sur une île exportée : remplace ses décors et ses types sans tout regénérer)
"""

import collections
import json
import math
import os
import re
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import retro_city  # noqa: E402
import visite_urbaine  # noqa: E402
from city_streets import line_kind  # noqa: E402
from local_random import local_rng  # noqa: E402

SEED = 1987 + 12100
#: px entre deux lots (island1_map.py CITY_LOT) ; px par unité à l'échelle 100
LOT = 150.0
UNIT = 1.5
A_WET, A_ROAD = 0x10 | 0x40 | 0x80, 0x20

# ---- Les pièces (src/app/engine/hub/props/city-shops.ts CITY) ----

_CREAM, _BRICK, _BLUE, _MUSTARD, _BLUSH, _NIGHT = (1 << k for k in range(16, 22))
#: Les commerces d'un module (nom : variante) et ceux d'un îlot
SHOPS = {"bakery": 1 | _CREAM, "cafe": 2 | _BRICK, "pizzeria": 4 | _CREAM,
         "grocer": 8 | _MUSTARD, "florist": 16 | _BLUSH, "books": 32 | _BLUE,
         "records": 64 | _BRICK, "arcade": 128 | _NIGHT, "barber": 256 | _BLUE,
         "pharmacy": 512 | _CREAM, "laundry": 1024 | _BLUSH, "toys": 2048 | _MUSTARD,
         "karts": 4096 | _BLUE}
CINEMA, GARAGE, STATION = 8192, 16384, 32768
HOMES = {"walkup": 1, "balcony": 2, "office": 4, "midrise": 8, "rowhouse": 16,
         "loft": 32, "hauss": 2048, "cat": 4096}
CARS = (64, 128, 256)
VAN, BIKES = 512, 1024
SCHOOL, FIRE, MARKET, COURT, SITE = 1, 2, 4, 8, 16
TYPES = ("shopprop", "homeprop", "cityprop")

#: Un module : ses demi-côtés (unités : le long de la rue, en profondeur)
MODULE = (17.0, 11.0)
#: Les quatre places d'un îlot : (dx, dy en unités depuis son milieu, l'avant)
SLOTS = ((-11, -17, (0, -1)), (17, -11, (1, 0)), (11, 17, (0, 1)), (-17, 11, (-1, 0)))

#: Les bâtiments génériques remplacés ; ceux des lots où rien ne tient partent aussi
GENERIC = ("tower", "tower2", "block", "block2", "shop", "warehouse", "house2")
#: Ce qu'un module peut retirer de sous lui (le reste le chasse)
LOOSE = {"birch", "bush", "oak", "pine", "hedge", "flowers", "grass", "pebbles",
         "deadwood", "log", "rock", "crate", "barrel", "streetprop", "pigeon", "fern",
         "woodland", "busstop", "butterflies", "birds", "firefly", "mushroom", "reeds"}

#: px : d'un module à l'axe d'une route (son trottoir : city_streets.py ROAD_SIDEWALK),
#: au tracé d'un défi ; la pente admise sous un module 
ROAD_CLEAR = 53.0
COURSE_CLEAR = 34.0
SLOPE = 4.0
#: Les grosses choses gardées : leur demi-côté (px ; 6 px les autres)
BIG = {"tourplace": 44, "rooftower": 36, "portcrane": 40, "lighthouse": 24, "pier": 20}
#: Les intérieurs bâtis sur un sol de ville : tout leur domaine laissé, à DOMAIN px
DOMAINS, DOMAIN = ("usineprop", "palaisprop", "laboprop"), 70.0
#: Deux mêmes commerces à cette distance l'un de l'autre au moins (px)
SHOP_APART = 520.0
#: La portée de midtown autour du grand carrefour et de Retro City, de paris autour de la
#: Visite Urbaine, du port, de la lisière (px)
CROSSROADS = (3727.0, 11878.0)
MIDTOWN, MIDTOWN_RING, PARIS_RING, EDGE = 1000.0, 330.0, 340.0, 420.0
PORT_BOX = (0.0, 0.0, 4000.0, 10900.0)
COAST = 330.0

#: Les immeubles de chaque quartier (leur part), la part des modules commerçants et des
#: jardins
MIX = {
    "midtown": ({"walkup": 3, "midrise": 4, "office": 4, "balcony": 1}, 0.5, 0.04),
    "paris": ({"hauss": 9, "balcony": 1}, 0.42, 0.04),
    "port": ({"loft": 2, "cat": 2, "walkup": 3, "balcony": 3}, 0.4, 0.14),
    "centre": ({"walkup": 3, "balcony": 3, "midrise": 1, "office": 1, "hauss": 1}, 0.45,
               0.1),
    "faubourg": ({"rowhouse": 8, "balcony": 1}, 0.2, 0.3),
}
#: Une tour de Retro City (retro_city.py) sur tout l'îlot, à l'échelle TOWER_SCALE : la
#: part des lots de midtown, selon la distance au carrefour
TOWER_SCALE = 86
TOWER_SHARE = 0.4
#: Les commerces au néon vont d'abord au port et à midtown
NEON = {"arcade", "records", "laundry", "karts"}
#: Les lieux : (nom, combien, quartiers, à cette distance d'un autre du même nom (px))
SPECIALS = (
    ("station", 4, ("centre", "faubourg", "port"), 1500),
    ("cinema", 3, ("midtown", "paris", "centre"), 1300),
    ("market", 2, ("paris", "centre"), 1500),
    ("garage", 3, ("centre", "port", "faubourg"), 1500),
    ("school", 2, ("centre", "faubourg", "paris"), 1800),
    ("fire", 2, ("midtown", "centre"), 1800),
    ("court", 4, ("centre", "port", "midtown"), 1100),
    ("site", 2, ("midtown", "port", "centre"), 2000),
    ("square", 9, ("paris", "midtown", "centre", "faubourg"), 700),
    ("parking", 5, ("port", "centre", "faubourg", "midtown"), 1000),
)
#: Les voitures : la part des bords de trottoir libres, px de l'axe de la rue, px du
#: carrefour au moins, demi-longueur ; px d'une route
CAR_SHARE, CAR_OFF, CAR_ALONG, CAR_HALF, CAR_ROAD = 0.17, 11.6, 27.0, 8.0, 74.0


def facing(dx, dy):
    """La rotation qui tourne l'avant d'un modèle (+y) vers (dx, dy) (degrés)"""
    return int(round(math.degrees(math.atan2(-dx, -dy)))) % 360


def course_points():
    """Les points des tracés, départs, portes et personnages des défis (px de carte)"""
    base = os.path.join(HERE, "..", "..", "src", "app", "engine", "hub", "challenges")
    out = []
    for name in ("challenge-courses.data.ts", "theme-courses.data.ts"):
        path = os.path.join(base, name)
        if not os.path.exists(path):
            continue
        text = open(path, encoding="utf-8").read()
        num = r"(-?\d+(?:\.\d+)?)"
        out += re.findall(r"\[%s,%s\]" % (num, num), text)
        out += re.findall(r'"x":%s,"y":%s' % (num, num), text)
        # (les deux poteaux d'une porte, `half` px de part et d'autre)
        for gate in re.findall(r'"x":%s,"y":%s,"z":%s,"rotation":%s,"half":%s' % (
                (num,) * 5), text):
            x, y, _, turn, half = map(float, gate)
            a = math.radians(turn)
            out += [(x + s * half * math.cos(a), y - s * half * math.sin(a))
                    for s in (-1, 1)]
    return np.array(out, float).reshape(-1, 2)


def road_points(roads, step=10.0):
    """Les axes des routes de l'île, un point tous les `step` px au plus"""
    out = []
    for pts in roads:
        p = np.asarray(pts, float)
        for a, b in zip(p[:-1], p[1:]):
            n = max(1, int(np.hypot(*(b - a)) // step))
            out.append(a + (b - a) * np.linspace(0, 1, n, endpoint=False)[:, None])
    return np.vstack(out)


class City:
    """Le terrain, les routes, les décors en place : où une pièce tient"""

    def __init__(self, h, attrs, biomes, names, props, types, roads, cell, boxes, street):
        from scipy import ndimage
        from scipy.spatial import cKDTree
        self.h, self.attrs, self.biomes = h, attrs, biomes
        self.city = names.index("city")
        self.cell, self.types, self.street = cell, types, street
        self.boxes = list(boxes)
        for name in DOMAINS:
            at = np.array([p[1:3] for p in props if types[p[0]] == name], float)
            if len(at):
                self.boxes.append((*(at.min(axis=0) - DOMAIN), *(at.max(axis=0) + DOMAIN)))
        self.roads = cKDTree(road_points(roads))
        points = course_points()
        self.courses = cKDTree(points) if len(points) else None
        self.kept = {}
        self.generic = {types.index(t) for t in GENERIC}
        loose = {types.index(t) for t in LOOSE if t in types}
        # (les choses gardées, par case de LOT : leurs places ; un kiosque de rue
        # (busstop 1, un abribus) et le mobilier des trottoirs restent où ils sont)
        for p in props:
            if p[0] in self.generic or p[0] in loose:
                continue
            self.kept.setdefault((int(p[1] // LOT), int(p[2] // LOT)), []).append(
                (p[1], p[2], BIG.get(types[p[0]], 6)))
        # (la distance à l'eau, à la campagne : px)
        box = (slice(0, h.shape[0], 2), slice(0, 400, 2))
        wet = (attrs[box] & 0x10) > 0
        land = (biomes[box] != self.city) & ~wet
        self.wet = ndimage.distance_transform_edt(~wet) * cell * 2
        self.land = ndimage.distance_transform_edt(~land) * cell * 2

    def at(self, grid, x, y):
        return float(grid[min(grid.shape[0] - 1, int(y // (2 * self.cell))),
                          min(grid.shape[1] - 1, int(x // (2 * self.cell)))])

    def height(self, x, y):
        from check_island import height_at
        return height_at(self.h, self.cell, x, y)

    def in_boxes(self, x, y, margin):
        return any(x0 - margin < x < x1 + margin and y0 - margin < y < y1 + margin
                   for x0, y0, x1, y1 in self.boxes)

    def road(self, x, y):
        return float(self.roads.query((x, y))[0])

    def fits(self, x, y, hx, hy, slope=SLOPE):
        """Un rectangle (px, demi-côtés hx, hy) tient : la ville sèche, hors des
        domaines, des routes, des défis et des choses gardées, sur un sol plat"""
        if self.in_boxes(x, y, 14 + max(hx, hy)):
            return False
        c = self.cell
        j0, j1 = int((y - hy) // c), int((y + hy) // c) + 2
        i0, i1 = int((x - hx) // c), int((x + hx) // c) + 2
        if j0 < 0 or i0 < 0 or (self.biomes[j0:j1, i0:i1] != self.city).any() or \
                (self.attrs[j0:j1, i0:i1] & (A_WET | A_ROAD)).any():
            return False
        xs = np.linspace(x - hx, x + hx, 5)
        ys = np.linspace(y - hy, y + hy, 5)
        grid = np.array([(a, b) for a in xs for b in ys])
        if (self.roads.query(grid)[0] < ROAD_CLEAR).any():
            return False
        if self.courses is not None and (
                self.courses.query(grid)[0] < COURSE_CLEAR).any():
            return False
        zs = [self.height(a, b) for a, b in grid]
        if max(zs) - min(zs) > slope:
            return False
        li, lj = int(x // LOT), int(y // LOT)
        for di in (-1, 0, 1):
            for dj in (-1, 0, 1):
                for px, py, r in self.kept.get((li + di, lj + dj), ()):
                    if abs(px - x) < hx + r and abs(py - y) < hy + r:
                        return False
        return True


def _box_distance(q, x, y):
    dx = max(q.x0 - x, x - q.x1, 0.0)
    dy = max(q.y0 - y, y - q.y1, 0.0)
    return math.hypot(dx, dy)


def district(city, x, y):
    """Le quartier d'un lot (`MIX`)"""
    if _box_distance(visite_urbaine.QUARTER, x, y) < PARIS_RING:
        return "paris"
    x0, y0, x1, y1 = PORT_BOX
    if x0 <= x <= x1 and y0 <= y <= y1:
        return "port"
    if math.hypot(x - CROSSROADS[0], y - CROSSROADS[1]) < MIDTOWN or \
            _box_distance(retro_city.QUARTER, x, y) < MIDTOWN_RING:
        return "midtown"
    if city.at(city.wet, x, y) < COAST:
        return "port"
    if city.at(city.land, x, y) < EDGE:
        return "faubourg"
    return "centre"


def pick(rng, weights):
    names = list(weights)
    w = np.array([weights[n] for n in names], float)
    return names[int(rng.choice(len(names), p=w / w.sum()))]


def plan(h, attrs, biomes, names, props, types, roads, cell, boxes, street=None,
         seed=SEED):
    """Les pièces de la ville : (décors gardés, décors posés, compte rendu)"""
    city = City(h, attrs, biomes, names, props, types, roads, cell, boxes, street)
    out = []
    cover = []  # (les rectangles couverts : x, y, hx, hy)

    def add(kind, variant, x, y, rot, scale=100):
        out.append([types.index(kind), int(round(x)), int(round(y)), int(round(scale)),
                    int(rot) % 360] + ([] if variant is None else [int(variant)]))

    # --- Les lots de la ville, leurs places libres
    lots = []
    rows, cols = biomes.shape
    ys, xs = np.nonzero(biomes == city.city)
    for lj in range(int(ys.min() * cell // LOT), int(ys.max() * cell // LOT) + 1):
        for li in range(int(xs.min() * cell // LOT), int(xs.max() * cell // LOT) + 1):
            x, y = (li + 0.5) * LOT, (lj + 0.5) * LOT
            if y >= rows * cell or x >= cols * cell or y > 17000 or \
                    city.in_boxes(x, y, 20):
                continue
            free = []
            for dx, dy, front in SLOTS:
                hx, hy = MODULE if front[0] == 0 else MODULE[::-1]
                free.append(city.fits(x + dx * UNIT, y + dy * UNIT, hx * UNIT, hy * UNIT))
            if any(free):
                lots.append({"at": (li, lj), "x": x, "y": y, "free": free,
                             "whole": all(free) and city.fits(x, y, 43, 43, 6.0),
                             "kind": district(city, x, y), "road": city.road(x, y),
                             "rng": local_rng(seed, li, lj)})
    by_at = {lot["at"]: lot for lot in lots}
    counts = collections.Counter()

    def to_road(lot):
        """La rotation (au quart de tour) vers la route la plus proche"""
        k = int(city.roads.query((lot["x"], lot["y"]))[1])
        dx, dy = city.roads.data[k] - (lot["x"], lot["y"])
        return (0, 1 if dy > 0 else -1) if abs(dy) > abs(dx) else (1 if dx > 0 else -1, 0)

    def turn(front, u, v):
        """(u, v) du repère d'un modèle tourné vers `front` (v : vers l'avant), en
        unités, en px de carte"""
        fx, fy = front
        # (l'axe x du modèle : l'avant tourné d'un quart de tour)
        return ((-fy * u + fx * v) * UNIT, (fx * u + fy * v) * UNIT)

    # --- Les lieux : chacun sur un lot entier, de préférence le long d'une route
    for name, count, kinds, apart in SPECIALS:
        placed = []
        order = sorted((lot for lot in lots if lot["whole"] and "use" not in lot and
                        lot["kind"] in kinds),
                       key=lambda lot: (abs(lot["road"] - 120) // 60,
                                        lot["rng"].uniform()))
        for lot in order:
            if len(placed) >= count:
                break
            x, y = lot["x"], lot["y"]
            if any(math.hypot(x - a, y - b) < apart for a, b in placed) or any(
                    "use" in by_at.get((lot["at"][0] + i, lot["at"][1] + j), {})
                    for i in (-1, 0, 1) for j in (-1, 0, 1)):
                continue
            lot["use"] = name
            placed.append((x, y))
            counts[name] += 1
            front = to_road(lot)
            rot = facing(*front)
            rng = lot["rng"]
            cover.append((x, y, 44, 44))

            def put(kind, variant, u, v, extra=0, scale=100):
                dx, dy = turn(front, u, v)
                add(kind, variant, x + dx, y + dy, rot + extra, scale)

            if name in ("station", "garage"):
                put("shopprop", STATION if name == "station" else GARAGE, 0, 0)
                put("homeprop", CARS[int(rng.integers(3))], 12 if name == "station" else -4,
                    21 if name == "station" else 14, 0)
            elif name == "site":
                put("cityprop", SITE, 0, 0)
            elif name in ("cinema", "school", "fire"):
                kind, variant = {"cinema": ("shopprop", CINEMA), "school":
                                 ("cityprop", SCHOOL), "fire": ("cityprop", FIRE)}[name]
                put(kind, variant, 0, 14)
                # (derrière : un immeuble sur l'autre rue, un arbre)
                put("homeprop", HOMES["walkup" if name != "cinema" else "balcony"],
                    11, -17, 180)
                put("birch", None, -18, -16, 0, 74)
            elif name == "market":
                put("cityprop", MARKET, 0, 2)
                for u in (-26, 26):
                    put("oak", None, u, -22, 0, 62)
                put("homeprop", VAN, 0, -22, 0)
                put("homeprop", BIKES, 16, 25, 0)
            elif name == "court":
                put("cityprop", COURT, 0, 10)
                for u in (-22, -4, 14):
                    put("birch", None, u, -17, 0, 72)
                put("streetprop", 1, 5, -12, 0)
                put("streetprop", 1, -13, -12, 0)
                put("homeprop", BIKES, 24, -16, 0)
            elif name == "square":
                put("tourplace", 16, 0, 0)
                kiosk = counts[name] % 3 == 0
                put("tourplace", 4 if kiosk else 2, 0, 0, 0, 90)
                for u, v in ((-22, -22), (22, -22), (22, 22), (-22, 22)):
                    put("oak", None, u, v, int(rng.integers(360)), 66)
                for extra, (u, v) in ((0, (0, -18)), (180, (0, 18)), (90, (18, 0)),
                                      (270, (-18, 0))):
                    put("streetprop", 1, u, v, extra)
            elif name == "parking":
                for u, v, extra in ((-20, 14, 90), (-10, 14, 90), (0, 14, 90), (10, 14, 90),
                                    (20, 14, 90), (-20, -14, 270), (-10, -14, 270),
                                    (0, -14, 270), (10, -14, 270), (20, -14, 270)):
                    if rng.uniform() < 0.72:
                        put("homeprop", VAN if rng.uniform() < 0.14 else
                            CARS[int(rng.integers(3))], u, v, extra)
                for u in (-26, 0, 26):
                    put("birch", None, u, 25, 0, 64)
                    put("birch", None, u, -25, 0, 64)

    # --- Les îlots : une tour, ou leurs quatre modules
    shops = []
    bags = {}

    def shop_for(lot, x, y, rng):
        """Le commerce suivant du sac de son quartier, pas près d'un semblable"""
        bag = bags.setdefault(lot["kind"], [])
        for tries in range(2):
            order = sorted(bag, key=lambda s: s in NEON and lot["kind"] in
                           ("faubourg", "paris"))
            for name in order:
                if all(n != name or math.hypot(a - x, b - y) >= SHOP_APART
                       for n, a, b in shops):
                    bag.remove(name)
                    return name
            if tries == 0:
                bag += list(rng.permutation(list(SHOPS)))
        return None

    for lot in sorted((q for q in lots if "use" not in q),
                      key=lambda q: (q["road"] // 150, q["at"])):
        rng, x, y, kind = lot["rng"], lot["x"], lot["y"], lot["kind"]
        near = math.hypot(x - CROSSROADS[0], y - CROSSROADS[1])
        if kind == "midtown" and lot["whole"] and lot["road"] > 104 and \
                rng.uniform() < TOWER_SHARE:
            tall = near < 620 or _box_distance(retro_city.QUARTER, x, y) < 180
            variant = ((retro_city.DECO, retro_city.GLASS, retro_city.LIME) if tall else
                       (retro_city.BRICK, retro_city.BRICK, retro_city.GLASS))[
                           int(rng.integers(3))]
            add("villeprop", variant, x, y, facing(*to_road(lot)), TOWER_SCALE)
            cover.append((x, y, 44, 44))
            counts["tour"] += 1
            continue
        homes, share, garden = MIX[kind]
        last = None
        for k, (dx, dy, front) in enumerate(SLOTS):
            if not lot["free"][k]:
                continue
            mx, my = x + dx * UNIT, y + dy * UNIT
            hx, hy = MODULE if front[0] == 0 else MODULE[::-1]
            cover.append((mx, my, hx * UNIT, hy * UNIT))
            roll = rng.uniform()
            rot = facing(*front)
            # (le long d'une avenue, un commerce de préférence)
            wanted = min(0.85, share * (1.6 if lot["road"] < 150 else 1.0))
            if roll < wanted:
                name = shop_for(lot, mx, my, rng)
                if name:
                    shops.append((name, mx, my))
                    add("shopprop", SHOPS[name], mx, my, rot)
                    counts[name] += 1
                    last = None
                    continue
            if roll > 1 - garden:
                # (un jardin : un arbre, une haie sur la rue, des buissons)
                fx, fy = front
                add("oak" if rng.uniform() < 0.5 else "birch", None, mx, my,
                    rng.integers(360), rng.uniform(64, 84))
                add("bush", None, mx - fy * 15, my + fx * 15, rng.integers(360), 90)
                add("streetprop", 1, mx + fx * 11 + fy * 13, my + fy * 11 - fx * 13, rot)
                add("hedge", None, mx - fx * 12, my - fy * 12, rot, 90)
                counts["jardin"] += 1
                continue
            weights = {n: w * (0.25 if n == last else 1.0) for n, w in homes.items()}
            last = pick(rng, weights)
            add("homeprop", HOMES[last], mx, my, rot)
            counts[last] += 1
            if rng.uniform() < 0.09 and last != "rowhouse":
                add("homeprop", BIKES, mx + front[0] * (hx * UNIT + 5) - front[1] * 14,
                    my + front[1] * (hy * UNIT + 5) + front[0] * 14, rot)
                counts["vélos"] += 1

    # --- Les coins de lot trop étroits pour un module (le long des avenues) : un arbre
    trees = ("birch", "birch", "oak")
    for lj, li in sorted({(int(b // LOT), int(a // LOT)) for a, b in zip(
            xs * cell, ys * cell)}):
        lot = by_at.get((li, lj))
        x, y = (li + 0.5) * LOT, (lj + 0.5) * LOT
        if (lot and "use" in lot) or y > 17000 or city.in_boxes(x, y, 20):
            continue
        rng = local_rng(seed + 2, li, lj)
        for k, (dx, dy, front) in enumerate(SLOTS):
            tx, ty = x + dx * UNIT, y + dy * UNIT
            if (lot and lot["free"][k]) or rng.uniform() > 0.6 or \
                    not city.fits(tx, ty, 9, 9, 6.0):
                continue
            add(trees[int(rng.integers(3))], None, tx, ty, rng.integers(360),
                rng.uniform(62, 84))
            counts["arbre"] += 1

    # --- Les voitures garées, puis ce que tout cela recouvre
    park_cars(city, by_at, add, counts, props, types, seed)
    kept, gone = clear(city, props, cover)
    return kept + out, "ville : %d lots, %d pièces posées, %d décors retirés (%s)" % (
        len(lots), len(out), gone, ", ".join("%s %d" % c for c in counts.most_common()))


def park_cars(city, by_at, add, counts, props, types, seed):
    """Une voiture ou une camionnette garée le long du trottoir de quelques bouts de rue
    (jamais près d'un carrefour, d'une route de l'île, d'un défi ni d'un abribus), dans
    le sens de sa voie"""
    if city.street is None:
        return
    stops = [(p[1], p[2]) for p in props if types[p[0]] in ("busstop", "signpost", "npc")]
    for (li, lj), lot in sorted(by_at.items()):
        rng = local_rng(seed + 1, li, lj)
        for front in ((0, -1), (1, 0), (0, 1), (-1, 0)):
            draw = rng.uniform(size=4)
            if draw[0] > CAR_SHARE:
                continue
            fx, fy = front
            # (une ruelle est trop étroite : city_streets.py line_kind)
            line = lot["y"] + fy * LOT / 2 if fy else lot["x"] + fx * LOT / 2
            if line_kind(bool(fy), int(round(line / LOT))) == "alley":
                continue
            along = (draw[1] * 2 - 1) * CAR_ALONG
            off = LOT / 2 - CAR_OFF
            x = lot["x"] + fx * off - fy * along
            y = lot["y"] + fy * off + fx * along
            ux, uy = -fy, fx
            ends = [(x + ux * s * CAR_HALF, y + uy * s * CAR_HALF) for s in (-1, 0, 1)]
            if not all(city.street(a, b) for a, b in ends) or \
                    city.in_boxes(x, y, 30) or city.road(x, y) < CAR_ROAD or \
                    any(math.hypot(x - a, y - b) < 34 for a, b in stops):
                continue
            if city.courses is not None and city.courses.query((x, y))[0] < 40:
                continue
            variant = VAN if draw[2] < 0.24 else CARS[int(draw[3] * 3) % 3]
            # (on roule à droite : l'avant le long du trottoir de droite)
            add("homeprop", variant, x, y,
                math.degrees(math.atan2(-uy, ux)) + 180)
            counts["camionnette" if variant == VAN else "voiture"] += 1


def clear(city, props, cover):
    """Les bâtiments génériques de la ville retirés, et les petites choses sous les
    pièces posées : (gardés, nombre retirés)"""
    grid = {}
    for box in cover:
        grid.setdefault((int(box[0] // LOT), int(box[1] // LOT)), []).append(box)
    loose = {city.types.index(t) for t in LOOSE if t in city.types}
    kept, gone = [], 0
    for p in props:
        x, y = p[1], p[2]
        i, j = int(x // LOT), int(y // LOT)
        if p[0] in city.generic:
            on_city = city.biomes[int(y // city.cell), int(x // city.cell)] == city.city
            if on_city and not city.in_boxes(x, y, 0):
                gone += 1
                continue
        elif p[0] in loose and any(
                abs(x - a) < hx + 6 and abs(y - b) < hy + 6
                for a, b, hx, hy in grid.get((i, j), ())):
            gone += 1
            continue
        kept.append(p)
    return kept, gone


def street_reader(images):
    """« Ce point est-il sur la chaussée d'une rue ? » lu sur le décalque des rues
    ((image RGBA, x0, y0, côté en px) : fin["street_decals"]) : peint, et sombre"""
    pages = [(np.asarray(img.convert("RGBA")), x0, y0, size)
             for img, x0, y0, size in images]
    if not pages:
        return None

    def on_street(x, y):
        for arr, x0, y0, size in pages:
            n = arr.shape[0]
            u, v = int((x - x0) * n / size), int((y - y0) * n / size)
            if 0 <= u < n and 0 <= v < n and arr[v, u, 3] > 200:
                return bool(arr[v, u, :3].mean() < 125)
        return False
    return on_street


def quarter_boxes():
    return [retro_city.BOX, visite_urbaine.BOX]


def build(fin, hq, attrs, biomes, props, prop_types, names, roads, cell, height_unit,
          boxes, seed=SEED):
    """La ville vivante sur l'île exportée (les décors seulement) ; `boxes` : les
    domaines à laisser (les carrés des circuits, px)"""
    out, told = plan(hq * height_unit, attrs, biomes, names, props, prop_types, roads,
                     cell, list(boxes) + quarter_boxes(),
                     street_reader(fin.get("street_decals", [])), seed)
    print(told)
    return out


# ---- La lumière la nuit ----

#: Les vitrines et les enseignes sur le trottoir : (couleur, force, étalement en cases)
WARM, NEON_PINK, MINT, PALE = (255, 206, 130), (255, 90, 200), (90, 255, 160), \
    (200, 235, 255)
GLOW_PAD = 4


def light(props, prop_types, cell, exposure, strongest):
    """La lumière des commerces devant leur porte, et sa boîte"""
    from neon_rooftop import splash_light
    kind = prop_types.index("shopprop")
    colours = {SHOPS["arcade"]: NEON_PINK, SHOPS["pharmacy"]: MINT,
               SHOPS["laundry"]: PALE, STATION: PALE}
    spots = []
    for p in props:
        if p[0] != kind:
            continue
        a = math.radians(p[4])
        out = (13 if p[5] >= CINEMA and p[5] < 65536 else 11 + 6) * UNIT
        if p[5] in (STATION, GARAGE):
            out = 6 * UNIT
        spots.append((p[1] - math.sin(a) * out, p[2] - math.cos(a) * out,
                      colours.get(p[5], WARM), 0.8, 1.5))
    return splash_light(spots, cell, exposure, strongest, GLOW_PAD)


# ---- Le contrôle (check_island.py) ----

def check(info, props):
    """Les pièces posées : les seize commerces là, aucune sur une route ou un défi, aucun
    bâtiment générique en ville : (problèmes, compte rendu)"""
    types = info["propTypes"]
    problems = []
    if any(t not in types for t in TYPES):
        return ["city life: types missing"], "absente"
    kind = {types.index(t): t for t in TYPES}
    mine = [p for p in props if p[0] in kind]
    shops = collections.Counter(p[5] for p in mine if kind[p[0]] == "shopprop")
    for name, bit in {**SHOPS, "cinema": CINEMA, "garage": GARAGE,
                      "station": STATION}.items():
        if not shops[bit]:
            problems.append("city life: no %s" % name)
    from scipy.spatial import cKDTree
    roads = cKDTree(road_points(info["roads"]))
    xy = np.array([p[1:3] for p in mine], float)
    close = int((roads.query(xy)[0] < ROAD_CLEAR).sum())
    if close:
        problems.append("city life: %d pieces on a road's sidewalk" % close)
    points = course_points()
    if len(points):
        blocked = int((cKDTree(points).query(xy)[0] < COURSE_CLEAR).sum())
        if blocked:
            problems.append("city life: %d pieces on a challenge's way" % blocked)
    return problems, "%d pièces, %d commerces de %d sortes" % (
        len(mine), sum(shops.values()), len(shops))


def _patch(base):
    """Sur une île exportée : la ville refaite, ses types ajoutés (pour l'essayer sans
    tout exporter ; la lumière et le sol restent)"""
    from PIL import Image
    from check_island import load
    from circuits import CIRCUITS, square_cells
    info, h, attrs, biomes, props = load(base)
    types = info["propTypes"]
    old = {types.index(t) for t in TYPES if t in types}
    if old:
        raise SystemExit("la ville est déjà posée : repartir d'un export")
    types += list(TYPES)
    cell = info["cell"]
    boxes = quarter_boxes()
    for spec in CIRCUITS:
        r, c = square_cells(spec, cell)
        boxes.append((c.start * cell, r.start * cell, c.stop * cell, r.stop * cell))
    big = max(info["decals"], key=lambda d: d["size"])
    page = Image.open(os.path.join(base, info["decalPages"][big["page"]]["image"]))
    u, v, w, tall = big["rect"]
    img = page.crop((u, v, u + w, v + tall))
    out, told = plan(h, attrs, biomes, [b["id"] for b in info["biomes"]], props, types,
                     info["roads"], cell, boxes,
                     street_reader([(img, big["x"], big["y"], big["size"])]))
    print(told)
    size = info["region"] * cell
    regions = collections.defaultdict(list)
    for p in out:
        regions[(int(p[1] // size), int(p[2] // size))].append(p)
    for ry in range(info["regionRows"]):
        for rx in range(info["regionCols"]):
            path = os.path.join(base, "r%d-%d.props.json" % (rx, ry))
            if os.path.exists(path):
                with open(path, "w") as f:
                    json.dump(regions[(rx, ry)], f, separators=(",", ":"))
    with open(os.path.join(base, "island.json"), "w", encoding="utf-8") as f:
        json.dump(info, f, ensure_ascii=False, separators=(",", ":"))
    print(*check(info, out))


if __name__ == "__main__":
    _patch(sys.argv[1] if len(sys.argv) > 1 else os.path.join(
        HERE, "..", "..", "src", "assets", "hub", "island1"))
