"""
Ce qui se lit de nuit et ne suit pas les routes de l'île (nuit du 2026-12-23) :

- les bords de piste de deux circuits illisibles (`raceedge`, props/race-edges.ts ;
  leurs tracés, leurs pièges et leurs planches ne bougent pas, rien n'arrête un kart) :
  - Neon Harbour : un liseré de néon au sol, cyan à droite, rose à gauche, et des
    panneaux de flèches au dehors des virages ;
  - Frost Peak : des piquets à neige orange des deux côtés, plus serrés en virage ; sous
    ses galeries, des plots ambrés ;
  - Valhalla : des runes de lumière au bord des dalles, des braseros au dehors des
    virages (joueur, 2026-12-23) ; ni dans ses tunnels, ni sur un croisement ;
- les faisceaux des phares (`lightbeam`) : une pièce à part, translucide, posée au pied
  de chacun.

Posé en dernier (rien d'autre ne bouge). Sans hasard.
"""
import math

import numpy as np
from scipy.spatial import cKDTree

from road_lights import A_BRIDGE, A_LAVA, A_WATER, _turns, facing

TYPE = "raceedge"
CYAN, PINK, ARROW_LEFT, ARROW_RIGHT, STAKE, STUD, RUNE, FIRE = 1, 2, 4, 8, 16, 32, 64, 128
VARIANTS = (CYAN, PINK, ARROW_LEFT, ARROW_RIGHT, STAKE, STUD, RUNE, FIRE)
BEAMS = {"lighthouse": "lightbeam"}
#: Le pas le long de la piste (px) : tout droit, en virage ; l'écart au bord (px)
LOOK = {"harbour": {"step": (36, 36), "out": 2.5, "arrows": True},
        "frost-peak": {"step": (60, 30), "out": 5, "arrows": False}}
#: Un virage (degrés sur BEND_SPAN px, road_lights.py) ; les flèches : leur virage, leur
#: écart entre elles et au bord (px)
BEND, ARROW_BEND, ARROW_APART, ARROW_OUT = 16, 30, 62, 15
#: Sous une galerie (l'axe de la piste à tant d'une pièce de la voûte, px) : un plot au
#: lieu d'un piquet, au pied du mur, en dedans du bord
UNDER, STUD_IN = 30, 5
#: Les conteneurs que la piste traverse : pas de liseré dedans (leur demi-longueur, px)
CONTAINER = 95
SAMPLE = 3.0
#: Valhalla : px d'une rune à l'autre, en dedans du bord (sous 0 : au dehors) ; les braseros : leur écart au
#: bord, entre eux, au plus la marche entre eux et la piste ; le virage qui en veut
RUNE_STEP, RUNE_IN = 42, -1
FIRE_OUT, FIRE_APART, FIRE_DROP, FIRE_BEND = 7, 95, 5, 26
RUNE_LIGHT, FIRE_LIGHT = (138, 208, 255), (255, 160, 80)
A_ROAD = 32


def _loop(spec):
    """L'axe de la piste sur l'île (px de carte), un point tous les SAMPLE px"""
    from circuit_races import centerline
    from circuits import map_size, turn
    size = map_size(spec)
    line = [turn(x, y, size, spec["turns"]) for x, y in centerline(spec)]
    line = np.array(line, float) + (spec["x0"], spec["y0"])
    closed = np.vstack([line, line[:1]])
    arc = np.append(0, np.cumsum(np.hypot(*np.diff(closed, axis=0).T)))
    s = np.arange(0, arc[-1], SAMPLE)
    return np.stack([np.interp(s, arc, closed[:, 0]), np.interp(s, arc, closed[:, 1])], 1)


def _runes(spec, kind, ground, flag, props):
    """Les runes et les braseros de Valhalla : (les objets, leurs lueurs)"""
    from circuits import island_zones, map_size, turn, zone_field
    pts, half = _loop(spec), spec["road_half"]
    n = len(pts)
    way = np.roll(pts, -3, 0) - np.roll(pts, 3, 0)
    way /= np.hypot(*way.T)[:, None]
    wrap = 60
    bend = _turns(np.vstack([pts[-wrap:], pts, pts[:wrap]]), SAMPLE)[wrap:-wrap]
    track = cKDTree(pts)
    standing = cKDTree(np.array([p[1:3] for p in props], float))
    # (ni sur sa section anti-gravité : elle a ses néons, sa route s'y enroule)
    size, curled = map_size(spec), []
    for zone in island_zones(spec):
        box, on, _, _ = zone_field(zone, size, zone["half"] + zone["curb"] + 60)
        jj, ii = np.nonzero(on)
        curled += [turn(i + box[1].start, j + box[0].start, size, spec["turns"])
                   for j, i in zip(jj[::9], ii[::9])]
    curled = cKDTree(np.array(curled or [(-1e6, -1e6)], float) + (spec["x0"], spec["y0"]))
    out, spots, fires = [], [], []

    def clear(x, y, m, room):
        """Aucune autre branche de la piste à moins de `room` px"""
        near = np.array(track.query_ball_point((x, y), room), int)
        gap = np.abs(near - m)
        return (np.minimum(gap, n - gap) * SAMPLE < 3 * half).all()

    for side in (1, -1):
        for m in range(0, n, int(round(RUNE_STEP / SAMPLE))):
            nx, ny = -way[m, 1] * side, way[m, 0] * side
            x, y = pts[m] + np.array([nx, ny]) * (half - RUNE_IN)
            # (sur la piste à ciel ouvert : ses dalles ou les planches de ses ponts)
            if not flag(*pts[m]) & (A_ROAD | A_BRIDGE) or flag(*pts[m]) & 1 or \
                    abs(ground(x, y) - ground(*pts[m])) > 3 or \
                    curled.query((x, y))[0] < 48 or not clear(x, y, m, half + 6):
                continue
            out.append([kind, int(round(x)), int(round(y)), 100,
                        int(facing(-nx, -ny)) % 360, RUNE])
            spots.append((x, y, RUNE_LIGHT, 0.3, 1.5))
    for m in range(n):
        if abs(bend[m]) < FIRE_BEND:
            continue
        side = -1 if bend[m] > 0 else 1
        nx, ny = -way[m, 1] * side, way[m, 0] * side
        x, y = pts[m] + np.array([nx, ny]) * (half + FIRE_OUT)
        if any(math.dist(f, (x, y)) < FIRE_APART for f in fires) or \
                flag(x, y) & (A_WATER | A_LAVA | A_BRIDGE | 1) or flag(*pts[m]) & 1 or \
                abs(ground(x, y) - ground(*pts[m])) > FIRE_DROP or \
                curled.query((x, y))[0] < 48 or not clear(x, y, m, half + 6) or \
                standing.query((x, y))[0] < 12:
            continue
        fires.append((x, y))
        out.append([kind, int(round(x)), int(round(y)), 135,
                    int(facing(-nx, -ny)) % 360, FIRE])
        spots.append((x - nx * 22, y - ny * 22, FIRE_LIGHT, 0.75, 2.4))
    print("Valhalla : %d runes, %d braseros" % (len(out) - len(fires), len(fires)))
    return out, spots


def build(specs, h, attrs, props, prop_types, cell):
    """Les bords des circuits de LOOK : (les objets, les lueurs des flèches (x, y,
    couleur, force, étendue : road_lights.light))"""
    kind = prop_types.index(TYPE)
    out, spots = [], []
    around = {n: np.array([p[1:3] for p in props if p[0] == prop_types.index(n)]
                          or [(-1e6, -1e6)], float)
              for n in ("frostvault", "harbourtunnel")}
    under, inside = cKDTree(around["frostvault"]), cKDTree(around["harbourtunnel"])

    def ground(x, y):
        return h[int(round(y / cell)), int(round(x / cell))]

    def dry(x, y):
        return not attrs[int(round(y / cell)), int(round(x / cell))] & \
            (A_WATER | A_LAVA | A_BRIDGE)

    def flag(x, y):
        return int(attrs[int(round(y / cell)), int(round(x / cell))])

    for spec in specs:
        if spec["id"] == "valhalla":
            more, lights = _runes(spec, kind, ground, flag, props)
            out += more
            spots += lights
        look = LOOK.get(spec["id"])
        if look is None:
            continue
        pts, half = _loop(spec), spec["road_half"]
        n = len(pts)
        way = np.roll(pts, -3, 0) - np.roll(pts, 3, 0)
        way /= np.hypot(*way.T)[:, None]
        # (fermé : le virage aux deux bouts aussi)
        wrap = 60
        bend = _turns(np.vstack([pts[-wrap:], pts, pts[:wrap]]), SAMPLE)[wrap:-wrap]
        track = cKDTree(pts)
        neon = look["arrows"]

        def free(x, y, out_by, m):
            """Hors de toute la piste (une autre de ses branches aussi), au sec, au
            niveau de la piste"""
            return track.query((x, y))[0] >= half + out_by - 1.5 and dry(x, y) and \
                abs(ground(x, y) - ground(*pts[m])) < 14

        for side in (1, -1):
            since = 1e9
            last = None
            for m in range(n):
                since += SAMPLE
                turning = abs(bend[m]) > BEND
                if since < look["step"][1 if turning else 0]:
                    continue
                nx, ny = -way[m, 1] * side, way[m, 0] * side
                vault = not neon and under.query(pts[m])[0] < UNDER
                out_by = -STUD_IN if vault else look["out"]
                off = half + out_by
                x, y = pts[m, 0] + nx * off, pts[m, 1] + ny * off
                if last is not None and math.dist(last, (x, y)) < look["step"][1] * 0.7:
                    continue
                if not free(x, y, out_by, m):
                    continue
                if neon:
                    if inside.query((x, y))[0] < CONTAINER:
                        continue
                    variant = CYAN if side > 0 else PINK
                else:
                    variant = STUD if vault else STAKE
                out.append([kind, int(round(x)), int(round(y)), 100,
                            int(facing(-nx, -ny)) % 360, variant])
                last, since = (x, y), 0
        if not neon:
            continue
        # Les flèches : au dehors du virage, face au kart qui arrive
        boards = []
        standing = cKDTree(np.array([p[1:3] for p in props], float))
        for m in range(n):
            if abs(bend[m]) < ARROW_BEND:
                continue
            right = bend[m] > 0
            side = -1 if right else 1
            nx, ny = -way[m, 1] * side, way[m, 0] * side
            off = half + ARROW_OUT
            x, y = pts[m, 0] + nx * off, pts[m, 1] + ny * off
            if any(math.dist(b, (x, y)) < ARROW_APART for b in boards) or \
                    not free(x, y, ARROW_OUT, m) or \
                    standing.query((x, y))[0] < 16 or \
                    inside.query((x, y))[0] < CONTAINER:
                continue
            boards.append((x, y))
            out.append([kind, int(round(x)), int(round(y)), 100,
                        int(facing(-way[m, 0] * 0.75 - nx * 0.65,
                                   -way[m, 1] * 0.75 - ny * 0.65)) % 360,
                        ARROW_RIGHT if right else ARROW_LEFT])
            spots.append((x - nx * 26, y - ny * 26, (255, 120, 210), 0.3, 2.4))
    return out, spots


def beams(props, prop_types):
    """Les faisceaux, au pied, à l'échelle et dans l'angle de leur phare"""
    kinds = {prop_types.index(a): prop_types.index(b) for a, b in BEAMS.items()}
    return [[kinds[p[0]], *p[1:5], 0] for p in props if p[0] in kinds]


def check(info, props):
    """Les bords des circuits : toutes leurs variantes ; un faisceau par phare"""
    types = info["propTypes"]
    mine = [p for p in props if types[p[0]] == TYPE]
    problems = ["night marks: raceedge variant %d missing" % v for v in VARIANTS
                if not any(p[5] == v for p in mine)]
    for a, b in BEAMS.items():
        feet = [sorted(tuple(p[1:5]) for p in props if types[p[0]] == t) for t in (a, b)]
        if feet[0] != feet[1]:
            problems.append("night marks: %d %s for %d %s" % (
                len(feet[1]), b, len(feet[0]), a))
    return problems, "%d bords de piste" % len(mine)
