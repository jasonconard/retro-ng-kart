"""
La Station orbitale (« Station orbitale », id `orbital-station`) : le septième circuit
INTÉGRÉ À L'ÎLE, dans un VOLUME D'ESPACE CACHÉ (cadrage du joueur, docs/nuit/backlog.md
section 4.7). Il remplace la carte à part du même nom (ses records et sa coupe gardent
l'id) ; son tracé reprend les idées de l'illustration du joueur
(docs/nuit/circuits-references/station-orbitale.png) remises en ordre : une seule boucle
lisible, départ sur une plate-forme avec tribune et dômes.

- **Le volume caché** : un carré de S px de côté à Z0 px au-dessus de la mer du
  sud-ouest (loin au-dessus de tout relief : 1 451 px au plus). Rien n'en est dans la
  carte de hauteurs ni parmi les décors, rien n'en est dessiné tant que la caméra n'est
  pas dedans (hub-station.ts ; les tabliers `apart`, hub-decks.ts) : invisible depuis
  l'île. Dedans : le ciel noir étoilé, une grande planète, l'île tout en bas, pas de
  météo (hub-station.ts).
- **L'accès** : le TÉLÉPORTEUR du hangar du Vaisseau alien (son socle,
  island.json `mothership.teleporter`) : un rebond `teleport` (world/bouncers.ts : un
  fondu, le kart posé à l'arrivée) jusqu'à la plate-forme de départ ; un téléporteur
  de retour sur la plate-forme ramène au hangar. Accès libre hors course.
- **Le tracé** (un seul tablier `orbital` bordé de murets, d'un bout à l'autre de la
  plate-forme) : la sortie est par un module en tube, la SPIRALE autour de la tour
  (un tour, relevée à 80°), la ligne droite nord, le grand LOOPING à 360° (le kart
  tête en bas), la route qui SE TORD (un tonneau complet), le virage ouest relevé à
  100°, la descente le long de la grande roue et le retour sur la plate-forme. Les
  figures sont des RUBANS (world/antigravity.ts `ribbon`) : la physique reste sur la
  bande plate du tablier, le dessin la courbe (la route, les karts, la caméra).
- **La course** (`race_data`, races.json : circuit_races.py `island_only`) : sa ligne
  K1999, ses points de passage, ses boîtes (jamais sur un ruban), ses hauteurs (tout au
  niveau Z0 et au-dessus), son dôme (le carré de la station), `falls: checkpoint`.

Tout est fait EN DERNIER de l'export (`build`, après le Vaisseau alien) : rien ne bouge
sur l'île (aucune région, aucun décor) ; le site de la course est mis sur sa ligne de
départ, en l'air (island.json seulement : SITES garde l'ancien point à la base
spatiale, ses routes et ses panneaux ; plus de plot).

usage : .venv/bin/python tools/hub/orbital_station.py [dossier de l'île] [--view out.png]
"""

import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

ID = "orbital-station"
NAME = "Station orbitale"
#: Le nom sur les flèches des panneaux qui mènent au site du désert : son centre spatial
SIGN_NAME = "Centre spatial"

#: Le carré de la station (px de carte : la mer du sud-ouest, loin de toute côte) et
#: son niveau 0 (px au-dessus de la mer : bien au-dessus de tout relief)
X0, Y0 = 2200.0, 21400.0
S = 1800.0
X1, Y1 = X0 + S, Y0 + S
Z0 = 2600.0
#: Le volume caché : la caméra dedans (le carré, entre ces hauteurs autour de Z0)
VOLUME_LOW = 500.0
VOLUME_HIGH = 1400.0


def P(u, v):
    """Un point de la station (u vers l'est, v vers le sud, px depuis le coin
    nord-ouest de son carré) en px de carte"""
    return (X0 + u, Y0 + v)


#: La plate-forme de départ (une bande de hub-platforms.ts) : ses deux bouts (u), son
#: axe (v), sa demi-largeur, ses rebords ; les murs de ses bouts (hors des portes)
PLAZA_U = (300.0, 1150.0)
PLAZA_V = 1500.0
PLAZA_HALF = 110.0
PLAZA_RIM = 8.0
WALL_RISE = 10.0
WALL_HALF = 6.0
#: Le tablier : sa demi-largeur, ses murets, ses points (px)
HALF = 40.0
RIM = 8.0
DOOR = HALF + RIM
STEP = 8.0
#: La ligne de départ (u) ; la course part plein est
START_U = 700.0
#: Le téléporteur de retour (u, v sur la plate-forme, hors de la ligne), l'arrivée
#: depuis le vaisseau (sur l'axe, à l'ouest de la grille)
TELEPORTER = (420.0, 1585.0)
TELEPORTER_R = 30.0
ARRIVAL = (470.0, PLAZA_V)
TELEPORT_TIME = 1200
#: Les hauteurs du tracé : la spirale monte de RISE, la route tordue redescend de
#: TWIST_DROP, la descente ouest du reste
RISE = 120.0
TWIST_DROP = 50.0
#: Le looping : son rayon, sa bande plate (sa longueur, sa dérive vers le sud qui
#: écarte ses deux bouts là où il se croise)
LOOP_R = 150.0
LOOP_LEN = 620.0
LOOP_DRIFT = 230.0
#: Les rubans : (nom, angles du roulis [part, degrés]), l'axe du roulis (px)
ROLL_AXIS = 40.0
HELIX_BANK = [[0.0, 0.0], [0.15, -80.0], [0.85, -80.0], [1.0, 0.0]]
TWIST = [[0.0, 0.0], [0.08, 0.0], [0.92, 360.0], [1.0, 360.0]]
WEST_BANK = [[0.0, 0.0], [0.3, -100.0], [0.7, -100.0], [1.0, 0.0]]
#: La courbe relevée de l'ouest déborde de son arc de ça de chaque côté (px)
WEST_MORE = 50.0


class Path:
    """Un tracé d'un seul tenant (px de station) : des droites, des arcs, des bandes
    dessinées point par point ; les repères nommés (px le long)"""

    def __init__(self, u, v, heading):
        self.pts = [(u, v)]
        self.a = math.radians(heading)
        self.marks = {}

    @property
    def s(self):
        p = np.asarray(self.pts)
        return float(np.hypot(*np.diff(p, axis=0).T).sum()) if len(p) > 1 else 0.0

    def mark(self, name):
        self.marks[name] = self.s

    def straight(self, length):
        u, v = self.pts[-1]
        n = max(1, int(math.ceil(length / 4)))
        for k in range(1, n + 1):
            d = length * k / n
            self.pts.append((u + d * math.cos(self.a), v + d * math.sin(self.a)))

    def arc(self, radius, turn):
        """Un arc (degrés : positif à droite, le cap croissant ; y vers le sud)"""
        u, v = self.pts[-1]
        side = 1.0 if turn > 0 else -1.0
        cu = u - side * radius * math.sin(self.a)
        cv = v + side * radius * math.cos(self.a)
        a0 = math.atan2(v - cv, u - cu)
        dt = math.radians(turn)
        n = max(2, int(abs(dt) * radius / 4))
        for k in range(1, n + 1):
            b = a0 + dt * k / n
            self.pts.append((cu + radius * math.cos(b), cv + radius * math.sin(b)))
        self.a += dt

    def drift(self, length, aside):
        """Une bande droite de `length` px qui dérive de `aside` px sur sa droite (le
        cap croissant) en douceur (smoothstep), le cap retrouvé au bout"""
        u, v = self.pts[-1]
        cos, sin = math.cos(self.a), math.sin(self.a)
        rx, ry = -sin, cos
        n = max(2, int(math.ceil(length / 4)))
        for k in range(1, n + 1):
            t = k / n
            e = t * t * (3 - 2 * t)
            d = length * t
            self.pts.append((u + d * cos + rx * aside * e, v + d * sin + ry * aside * e))


def plan():
    """Le tracé du tablier, de la porte est de la plate-forme à sa porte ouest : ses
    points (px de station) et ses repères"""
    p = Path(PLAZA_U[1], PLAZA_V, 0.0)
    p.mark("tube_in")
    p.straight(250.0)
    p.mark("tube_out")
    p.arc(150.0, -90.0)
    p.straight(200.0)
    p.mark("helix_in")
    p.arc(170.0, -360.0)
    p.mark("helix_out")
    p.straight(550.0)
    p.arc(150.0, -90.0)
    p.straight(100.0)
    p.mark("loop_in")
    # (le looping sur une bande qui dérive vers le sud : vers la gauche du cap ouest)
    p.drift(LOOP_LEN, -LOOP_DRIFT)
    p.mark("loop_out")
    p.straight(50.0)
    p.mark("twist_in")
    p.straight(400.0)
    p.mark("twist_out")
    p.arc(160.0, -90.0)
    p.mark("west_out")
    u, _ = p.pts[-1]
    p.straight(1350.0 - p.pts[-1][1])
    p.mark("down_out")
    p.arc(150.0, -90.0)
    p.straight(PLAZA_U[0] - p.pts[-1][0])
    p.mark("end")
    return np.asarray(p.pts), p.marks


def deck_specs():
    """Le tablier du tracé (decks.py), son profil : la spirale qui monte, la route
    tordue qui redescend un peu, la descente ouest"""
    pts, m = plan()
    L0 = Z0
    profile = [(0, L0), (m["helix_in"], L0), (m["helix_out"], L0 + RISE),
               (m["twist_in"], L0 + RISE), (m["twist_out"], L0 + RISE - TWIST_DROP),
               (m["west_out"], L0 + RISE - TWIST_DROP), (m["down_out"], L0),
               (-1, L0)]
    line = [P(u, v) for u, v in pts]
    return [{"id": "station-circuit", "style": "orbital", "half": HALF, "rim": RIM,
             "line": line, "profile": profile, "ease": 90.0, "step": STEP,
             "bare": [(0, 99999)], "apart": True}]


def ribbon_ranges():
    """Les rubans le long du tablier : (de, à px le long, forme)"""
    _, m = plan()
    arc_len = m["west_out"] - m["twist_out"]
    return [
        (m["helix_in"], m["helix_out"],
         {"type": "roll", "axis": ROLL_AXIS, "angles": HELIX_BANK}),
        (m["loop_in"], m["loop_out"], {"type": "loop", "radius": LOOP_R}),
        (m["twist_in"], m["twist_out"],
         {"type": "roll", "axis": ROLL_AXIS, "angles": TWIST}),
        (m["twist_out"] + 1.0, m["west_out"] + WEST_MORE,
         {"type": "roll", "axis": ROLL_AXIS, "angles": WEST_BANK}),
    ][:4] if arc_len > 0 else []


def ribbons(laid):
    """features.json's `antiGravity` de la station : les rubans sur le tablier posé
    (ses points : x, y, hauteur)"""
    line = np.asarray(laid["line"], float)
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(line[:, :2], axis=0).T))]
    out = []
    for a, b, shape in ribbon_ranges():
        keep = (s >= a - 0.5) & (s <= b + 0.5)
        pts = line[keep]
        out.append({"kind": "ribbon", "half": laid["half"], "curb": laid["rim"] + 2.0,
                    "shape": shape,
                    "points": [[round(float(x), 1), round(float(y), 1),
                                round(float(z), 1)] for x, y, z in pts]})
    return out


def platforms():
    """island.json's `platforms` de la plate-forme : son sol (une bande, ses bords des
    murs) et les murs de ses deux bouts (des bandes à WALL_RISE px), hors des portes"""
    x0, y = P(PLAZA_U[0], PLAZA_V)
    x1, _ = P(PLAZA_U[1], PLAZA_V)
    out = [{"a": [round(x0, 1), round(y, 1), Z0], "b": [round(x1, 1), round(y, 1), Z0],
            "half": PLAZA_HALF, "rims": [PLAZA_RIM, PLAZA_RIM]}]
    top = PLAZA_HALF + PLAZA_RIM
    for x, out_x in ((x0, -WALL_HALF), (x1, WALL_HALF)):
        wx = round(x + out_x, 1)
        for v0, v1 in ((-top, -DOOR), (DOOR, top)):
            out.append({"a": [wx, round(y + v0, 1), Z0 + WALL_RISE],
                        "b": [wx, round(y + v1, 1), Z0 + WALL_RISE],
                        "half": WALL_HALF})
    return out


def start_line():
    return P(START_U, PLAZA_V)


GRID_FIRST = 16.0
GRID_ROW = 20.0
GRID_OFFSET = 10.0
GRID_SIDE = 22.0


def grid_places():
    lx, ly = start_line()
    return [(lx - GRID_FIRST - (k // 2) * GRID_ROW - (k % 2) * GRID_OFFSET,
             ly + (-GRID_SIDE if k % 2 == 0 else GRID_SIDE)) for k in range(8)]


def site():
    """L'entrée island.json de la course : sur sa ligne de départ, EN L'AIR. Les
    panneaux et les sentiers de cristaux mènent toujours au centre spatial du désert
    (la place du site dans SITES, island1_map.py) : leurs flèches y écrivent SIGN_NAME,
    pas le nom de la course (on la rejoint par le téléporteur du vaisseau mère)"""
    x, y = start_line()
    return {"id": ID, "name": NAME, "kind": "race", "x": int(x), "y": int(y),
            "h": Z0, "archWay": [1, 0, PLAZA_HALF + 10], "quiet": True,
            "signName": SIGN_NAME}


def station(line):
    """island.json `station` : ce que hub-station.ts dessine et ce dont le jeu a besoin
    (px de carte, hauteurs absolues)"""
    tx, ty = P(*TELEPORTER)
    ax, ay = P(*ARRIVAL)
    px0, py0 = P(PLAZA_U[0], PLAZA_V - PLAZA_HALF - PLAZA_RIM)
    px1, py1 = P(PLAZA_U[1], PLAZA_V + PLAZA_HALF + PLAZA_RIM)
    _, m = plan()
    pts, _ = plan()

    def at(name):
        s = np.r_[0, np.cumsum(np.hypot(*np.diff(pts, axis=0).T))]
        k = int(np.argmin(np.abs(s - m[name])))
        return [round(v, 1) for v in P(*pts[k])]
    return {
        "box": [X0, Y0, X1, Y1], "z": Z0, "volume": [Z0 - VOLUME_LOW, Z0 + VOLUME_HIGH],
        "plaza": [round(px0, 1), round(py0, 1), round(px1, 1), round(py1, 1)],
        "teleporter": [round(tx, 1), round(ty, 1), Z0, TELEPORTER_R],
        "arrival": [round(ax, 1), round(ay, 1), Z0],
        # (peintes au sol : la ligne de départ (x, y, demi-largeur), la grille)
        "start": [*(round(c, 1) for c in start_line()), PLAZA_HALF - 4.0],
        "grid": [[round(x, 1), round(y, 1)] for x, y in grid_places()],
        # (les repères du décor : le tube, la tour de la spirale, la roue)
        "tube": [*at("tube_in"), *at("tube_out")],
        "tower": [*[round(v, 1) for v in P(1380.0, 1150.0)], 90.0],
        "wheel": [*[round(v, 1) for v in P(800.0, 1000.0)], 250.0],
        "loop": [*at("loop_in"), *at("loop_out"), LOOP_R],
        # (les anneaux de boost : hub-rings.ts, x, y, z du milieu, rayon, sens, couleur)
        "rings": rings(),
        "boosts": boosts(line),
    }


#: Les anneaux de boost (u, v, niveau au-dessus de Z0, sens en degrés) : la ligne
#: droite nord après la spirale, la sortie de la plate-forme vers le tube
RINGS = [(1550.0, 1060.0, RISE, -90.0), (1550.0, 960.0, RISE, -90.0),
         (1550.0, 860.0, RISE, -90.0), (1200.0, PLAZA_V, 0.0, 0.0)]
RING_R = 34.0
RING_UP = 20.0


#: Les planches de vitesse (u, v, sens en degrés), sur les lignes droites, à côté de
#: l'axe : 40 px de long, 28 px de large (hub-boost.ts), le tiers du tablier au plus ;
#: la plate-forme après le départ, la ligne droite nord après les anneaux, la descente
#: ouest
BOOSTS = [(960.0, PLAZA_V - 26.0, 0.0), (1550.0 - 18.0, 690.0, -90.0),
          (70.0 + 18.0, 1130.0, 90.0)]
BOOST_LENGTH = 40.0


def boosts(line):
    """island.json `station.boosts` : [x, y, sens, hauteur derrière, devant], posées sur
    le tablier (`line` : x, y, hauteur) ou la plate-forme"""
    line = np.asarray(line, float)
    out = []
    for u, v, way in BOOSTS:
        x, y = P(u, v)
        a = math.radians(way)
        ends = []
        for d in (-BOOST_LENGTH / 2, BOOST_LENGTH / 2):
            off = np.hypot(line[:, 0] - x - math.cos(a) * d,
                           line[:, 1] - y - math.sin(a) * d)
            k = int(np.argmin(off))
            on_plaza = PLAZA_U[0] < u < PLAZA_U[1] and abs(v - PLAZA_V) < PLAZA_HALF
            assert on_plaza or off[k] < HALF, "une planche hors du tablier"
            ends.append(round(Z0 if on_plaza else float(line[k, 2]), 1))
        out.append([round(x, 1), round(y, 1), way, *ends])
    return out


def rings():
    out = []
    for k, (u, v, z, way) in enumerate(RINGS):
        x, y = P(u, v)
        out.append([round(x, 1), round(y, 1), Z0 + z + RING_UP, RING_R, way,
                    "#5ad8ff" if k % 2 == 0 else "#ff5ad8"])
    return out


def teleports(ship_teleporter, ship_back):
    """Les deux rebonds `teleport` (world/bouncers.ts) : du socle du hangar à
    l'arrivée de la station (dans le groupe du vaisseau), du téléporteur de la station
    au hangar (dans le groupe de la station)"""
    tx, ty, tz = ship_teleporter
    ax, ay = P(*ARRIVAL)
    sx, sy = P(*TELEPORTER)
    go = {"x": tx, "y": ty, "z": tz, "r": TELEPORTER_R, "ground": True,
          "to": [round(ax, 1), round(ay, 1), Z0], "peak": 0, "time": TELEPORT_TIME,
          "next": -1, "steer": 0, "beam": True, "teleport": True, "face": 90}
    back = {"x": round(sx, 1), "y": round(sy, 1), "z": Z0, "r": TELEPORTER_R,
            "ground": True, "to": [round(v, 1) for v in ship_back[:3]], "peak": 0,
            "time": TELEPORT_TIME, "next": -1, "steer": 0, "beam": True,
            "teleport": True, "face": ship_back[3]}
    return go, back


_LAID = {}


def group(ship_back):
    """features.json's group de la station : le téléporteur de retour, les rubans ;
    sa boîte : le carré de la station"""
    _, back = teleports((0, 0, 0), ship_back)
    laid = _LAID.get("deck")
    return {"id": ID, "name": NAME, "box": [int(X0), int(Y0), int(X1), int(Y1)],
            "traps": [], "conveyors": [], "bouncers": [back],
            "antiGravity": ribbons(laid) if laid else []}


# ---- L'export ----

def build(props, prop_types, hq, attrs, cell, height_unit, seed):
    """La station (en dernier) : decks, platforms, site, station (island.json)"""
    from decks import lay_decks
    h = hq * height_unit
    props, decks = lay_decks(props, prop_types, h, attrs, cell, seed,
                             decks=deck_specs())
    _LAID["deck"] = decks[0]
    line = np.asarray(decks[0]["line"])
    total = float(np.hypot(*np.diff(line[:, :2], axis=0).T).sum()) + \
        (PLAZA_U[1] - PLAZA_U[0])
    print("station: (%d, %d)-(%d, %d) à %.0f px, tracé %.0f px, %d rubans" % (
        X0, Y0, X1, Y1, Z0, total, len(ribbon_ranges())))
    return {"props": props, "decks": decks, "platforms": platforms(), "site": site(),
            "station": station(decks[0]["line"])}


# ---- La course (races.json) ----

MUSIC = "assets/m4a/pixel-speedster.m4a"
MUSIC_VOLUME = 0.5
LINE_STEP = 6.0
EDGE = 22.0
BEND = 500.0
BEND_NEAR = 60.0
OUTSIDE = 4.0
DECK_INSIDE = 10.0
MARGIN = 6.0
EASE_LINE = 1.5
PLAZA_LINE = 60.0
MARKS = (0.12, 0.25, 0.37, 0.5, 0.62, 0.75, 0.87)
PAST = 10.0
DOME_IN = 6.0
#: Les rangées de boîtes (part du tour), jamais sur un ruban
ROWS = (0.05, 0.44, 0.52, 0.83)
BOXES = 4
SPACING = 9.0
OVER_RISE = 40.0
OVER_NEAR = 40.0


def _along(xy):
    return np.r_[0, np.cumsum(np.hypot(*np.diff(np.asarray(xy, float), axis=0).T))]


def axis(base):
    """L'axe du tracé depuis la ligne de départ, un tour"""
    from check_island import load
    from gorge_race import _chain
    info, _, _, _, _ = load(base)
    laid = {d["id"]: d for d in info.get("decks", [])}
    assert "station-circuit" in laid, "no deck station-circuit on the island"
    line = np.asarray(laid["station-circuit"]["line"], float)
    sx, sy = start_line()
    ex, _ = P(PLAZA_U[1], PLAZA_V)
    wx, _ = P(PLAZA_U[0], PLAZA_V)
    n1 = max(2, int(math.ceil((ex - sx) / 8)))
    n2 = max(2, int(math.ceil((sx - wx) / 8)))
    head = np.stack([np.linspace(sx, ex, n1 + 1), np.full(n1 + 1, sy)], 1)
    tail = np.stack([np.linspace(wx, sx, n2 + 1), np.full(n2 + 1, sy)], 1)
    parts = [(head, PLAZA_LINE + EDGE, np.full(len(head), Z0)),
             (line[:, :2], laid["station-circuit"]["half"], line[:, 2]),
             (tail, PLAZA_LINE + EDGE, np.full(len(tail), Z0))]
    xy, half, z = _chain(parts)
    s = _along(xy)
    h0 = float(s[len(head) - 1])
    h1 = float(s[-len(tail)])
    return {"xy": xy, "z": z, "half": half, "s": s, "plaza": (h0, h1),
            "info": info, "start": (sx, sy)}


def racing_line(base):
    """La ligne de course (K1999), comme celle du Vaisseau alien ; sur les rubans
    (looping, spirale, route tordue) au milieu de la route"""
    from gorge_race import SPACINGS, _curvature, racing_offsets
    ax = axis(base)
    total = ax["s"][-1]
    n = int(round(total / LINE_STEP / SPACINGS[0])) * SPACINGS[0]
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
    h0, h1 = ax["plaza"]
    on_deck = (at >= h0) & (at <= h1)
    out = np.where(on_deck, -DECK_INSIDE, OUTSIDE)
    high = np.where(turn < 0, np.minimum(high, out), high)
    low = np.where(turn > 0, np.maximum(low, -out), low)
    # (sur les rubans : au milieu, la ligne y suit la route tordue)
    for a, b, _shape in ribbon_ranges():
        on = (at >= h0 + a - 30) & (at <= h0 + b + 30)
        low = np.where(on, np.maximum(low, -6.0), low)
        high = np.where(on, np.minimum(high, 6.0), high)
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
    m = int(round(arc[-1] / LINE_STEP))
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
    h0 = r["plaza"][0]
    ranges = [(h0 + a, h0 + b) for a, b, _ in ribbon_ranges()]

    def on_ribbon(s):
        return any(a - 40 <= s <= b + 40 for a, b in ranges)

    def way_at(i):
        w = axis_xy[min(i + 1, count - 1)] - axis_xy[max(i - 1, 0)]
        return w / np.hypot(*w)

    def gate(i):
        w = way_at(i)
        nrm = np.array([-w[1], w[0]]) * (half[i] + PAST)
        mid = axis_xy[i] + w * LINE_STEP / 2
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
    hp = PLAZA_HALF + PAST
    gates.append([sx, sy - hp, sx, sy + hp])
    marks.append(0)
    levels.append(round(float(z[0]), 1))
    boxes, box_levels = [], []
    for share in ROWS:
        i = int(np.argmin(np.abs(at - share * total)))
        assert not on_ribbon(at[i]), "an item boxes' row on a ribbon at %.0f" % at[i]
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
        "over": overs(line, z),
    }
    _CACHE["key"] = (base, key)
    _CACHE["entry"] = json.dumps(entry)
    _CACHE["offsets"] = (float(np.abs(r["off"]).max()), r["length"], float(total))
    return entry


DOME_ROOM = 40.0
GATE_LEVELS = 30.0
#: La boucle du looping : ses deux bouts écartés d'au moins ça là où il se croise
LOOP_CLEAR = 2 * (HALF + RIM) + 6.0


def loop_angles(ss, strip, chord, even=0.85, samples=720):
    """L'angle du looping à chaque point de sa bande, comme world/antigravity.ts
    loopAngles (sa vitesse dessinée presque égale : LOOP_EVEN)"""
    th = np.linspace(0, 2 * math.pi, samples + 1)
    shares = th / (2 * math.pi)
    for _ in range(3):
        s = shares * ss[-1]
        x = np.interp(s, ss, strip[:, 0]) + LOOP_R * np.sin(th) * chord[0]
        y = np.interp(s, ss, strip[:, 1]) + LOOP_R * np.sin(th) * chord[1]
        z = LOOP_R * (1 - np.cos(th))
        arcs = np.r_[0, np.cumsum(np.sqrt(np.diff(x) ** 2 + np.diff(y) ** 2 +
                                          np.diff(z) ** 2))]
        shares = (1 - even) * th / (2 * math.pi) + even * arcs / arcs[-1]
    return np.interp(ss / ss[-1], shares, th)


def loop_clearance():
    """L'écart (px, en travers) entre les deux brins du looping là où il se croise,
    comme world/antigravity.ts le dessine"""
    pts, m = plan()
    s = _along(pts)
    keep = (s >= m["loop_in"] - 0.5) & (s <= m["loop_out"] + 0.5)
    strip = pts[keep]
    ss = _along(strip)
    chord = strip[1] - strip[0]
    chord /= np.hypot(*chord)
    side = np.array([-chord[1], chord[0]])
    th = loop_angles(ss, strip, chord)
    fwd = strip @ chord + LOOP_R * np.sin(th)
    up = LOOP_R * (1 - np.cos(th))
    lat = strip @ side
    best = math.inf
    for i in range(len(th)):
        far = th - th[i] > 2.0
        if not far.any():
            continue
        gap = np.where(far, np.hypot(fwd - fwd[i], up - up[i]), np.inf)
        j = int(np.argmin(gap))
        if gap[j] < 2 * (HALF + RIM):
            best = min(best, abs(lat[j] - lat[i]))
    return best


def check(base):
    """check_island.py's (circuit_races.py `check`) : l'entrée écrite (races.json) est
    celle d'aujourd'hui et elle tient ; la station, ses téléporteurs, ses rubans"""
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
    if steps.max() > LINE_STEP + 1.5:
        problems.append("%s: a step of its line of %.1f px" % (ID, steps.max()))
    marks = entry["checkpointIndexes"]
    if marks[-1] != 0 or any(b <= a for a, b in zip(marks[:-2], marks[1:-1])):
        problems.append("%s: its checkpoints' indexes not in lap order" % ID)
    for k, (g, mk) in enumerate(zip(entry["checkpoints"], marks)):
        if not _cross(line[mk - 1], line[mk], g[:2], g[2:]):
            problems.append("%s: checkpoint %d not crossed at its index" % (ID, k))
        if abs(entry["levels"][k] - z[mk]) > GATE_LEVELS:
            problems.append("%s: checkpoint %d's level off its line's" % (ID, k))
    if z.min() < Z0 - 1:
        problems.append("%s: its line under the station's floor (%.0f px)" % (
            ID, z.min()))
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
    clear = loop_clearance()
    if clear < LOOP_CLEAR:
        problems.append("%s: the loop's two ends %.0f px apart where it crosses" % (
            ID, clear))
    info = json.load(open(os.path.join(base, "island.json")))
    st = info.get("station")
    if not st:
        problems.append("%s: no station in island.json" % ID)
    ship = info.get("mothership") or {}
    if len(ship.get("teleporter", [])) != 3:
        problems.append("%s: no teleporter in the ship" % ID)
    fpath = os.path.join(base, "features.json")
    groups = json.load(open(fpath)).get("circuits", []) if os.path.exists(fpath) else []
    mine = next((g for g in groups if g.get("id") == ID), None)
    ship_group = next((g for g in groups if g.get("id") == "alien-ship"), None)
    if not mine or not [b for b in mine.get("bouncers", []) if b.get("teleport")]:
        problems.append("%s: its way back not in features.json" % ID)
    if not ship_group or not [b for b in ship_group.get("bouncers", [])
                              if b.get("teleport")]:
        problems.append("%s: the ship's teleporter not in features.json" % ID)
    if not mine or len(mine.get("antiGravity", [])) != len(ribbon_ranges()):
        problems.append("%s: its ribbons not in features.json" % ID)
    off, length_px, total = _CACHE["offsets"]
    report = "%s: %d line points (%.0f px, the axis %.0f; up to %.0f px off it), %d " \
        "checkpoints, %d item boxes, %d stretches over another, loop's ends %.0f px " \
        "apart" % (ID, n, length_px, total, off, len(marks), len(entry["boxes"]),
                   len(entry["over"]), clear)
    return problems, report


def view(base, out):
    """Le tracé de haut : le carré, la plate-forme, le tablier, les rubans, la ligne"""
    from PIL import Image, ImageDraw
    scale = 0.5
    pad = 100
    W = int((S + 2 * pad) * scale)
    im = Image.new("RGB", (W, W), (12, 14, 24))
    d = ImageDraw.Draw(im)

    def px(x, y):
        return ((x - X0 + pad) * scale, (y - Y0 + pad) * scale)
    info = json.load(open(os.path.join(base, "island.json")))
    for deck in info.get("decks", []):
        if deck["id"].startswith("station-"):
            d.line([px(p[0], p[1]) for p in deck["line"]], fill=(110, 120, 160),
                   width=int(2 * HALF * scale))
    groups = json.load(open(os.path.join(base, "features.json"))).get("circuits", [])
    mine = next((g for g in groups if g.get("id") == ID), {})
    for rb in mine.get("antiGravity", []):
        d.line([px(p[0], p[1]) for p in rb["points"]], fill=(255, 90, 220), width=3)
    for p in platforms():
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
    q = px(*P(*TELEPORTER))
    d.ellipse([q[0] - 8, q[1] - 8, q[0] + 8, q[1] + 8], outline=(200, 120, 255), width=2)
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
