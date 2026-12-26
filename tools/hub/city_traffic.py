"""
Le réseau des voitures de la ville (traffic.json, moteur : src/app/engine/hub/traffic/),
fait à la fin des trottoirs (city_sidewalks.py `build`), quand les rues sont définitives :
les rues de la grille (jamais les ruelles : trop étroites), les boulevards en ville, les
allées et les rues ouvertes des deux quartiers. On roule à droite, une voie par sens.

    {"nodes": [[x, y, feu]],     feu : 0 aucun ; 1, 2 : la tête +y des feux du carrefour
                                 règle les rues nord-sud (1) ou est-ouest (2)
     "roads": [{"a", "b": ses carrefours, "h": demi-chaussée (px), "k": genre (0 rue,
                1 boulevard, 2 rue de quartier), "o": l'axe d'une voie à tant de px de
                celui de la rue, "t": [de a, de b] où l'on s'arrête (px du carrefour),
                "p": [x, y, ...] son axe de a à b}]}

Une rue n'est gardée que si ses deux voies tiennent sur la chaussée (le champ `A` des
trottoirs), si ses carrefours sont assez loin l'un de l'autre, et si l'on peut en sortir :
les impasses sont retirées, sauf sur les voies assez larges pour un demi-tour (UTURN).
Aucun hasard, aucun décor : rien d'autre ne bouge. Le contrôle : check_traffic.py.
"""

import json
import math
import os

import numpy as np

import street_kit as kit

STREET, BOULEVARD, QUARTER = 0, 1, 2
#: px : l'axe d'une voie (depuis celui de la rue) : près du milieu dans une rue, des
#: voitures y sont garées ; au milieu de sa moitié ailleurs ; Retro City a deux voies par
#: sens, on roule sur celle de gauche (celle de droite reste au joueur)
LANE_STREET, LANE_BOULEVARD, LANE_NEWYORK, LANE_PARIS = 5.0, 13.0, 11.0, 17.0
#: px : la demi-largeur d'une voiture et son jeu, sur la chaussée
CAR_HALF = 4.4
#: px : l'arrêt, du milieu d'un carrefour : avec un passage piéton (le nez derrière la
#: ligne), sans (rue ou boulevard coupé : sa demi-largeur et ceci), à un simple coude
STOP_ZEBRA, STOP_CLEAR, STOP_BEND = 52.0, 12.0, 14.0
#: px : l'arrêt d'un boulevard, d'une rue de quartier (leurs passages piétons)
STOP_BOULEVARD, STOP_QUARTER = 64.0, 27.0
#: px : le bout de rue libre au moins entre deux arrêts ; deux carrefours d'un boulevard
LEAST, BOULEVARD_GAP = 24.0, 150.0
#: Une rue rejoint un boulevard d'au moins cet angle (degrés)
LEAST_ANGLE = 38.0
#: px : demi-chaussée au moins pour faire demi-tour au bout
UTURN = 26.0
#: px : un feu est à moins de ça du milieu de son carrefour
SIGNAL_REACH = 45.0
#: Un morceau du réseau plus petit que ça (rues) est retiré
LEAST_ROADS = 12


def along(p):
    return np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))])


def at(p, s, t):
    return np.array([np.interp(t, s, p[:, 0]), np.interp(t, s, p[:, 1])])


def simplified(p, tolerance=0.25):
    """Une ligne sans ses points inutiles (Douglas-Peucker)"""
    keep = np.zeros(len(p), bool)
    keep[[0, -1]] = True
    todo = [(0, len(p) - 1)]
    while todo:
        a, b = todo.pop()
        if b - a < 2:
            continue
        d = p[b] - p[a]
        n = np.hypot(*d) or 1.0
        rel = p[a + 1:b] - p[a]
        off = np.abs(rel[:, 0] * d[1] - rel[:, 1] * d[0]) / n
        k = int(off.argmax())
        if off[k] > tolerance:
            keep[a + 1 + k] = True
            todo += [(a, a + 1 + k), (a + 1 + k, b)]
    return p[keep]


def crossings(p, q):
    """Les croisements de deux lignes : (abscisse sur p, sur q, angle en degrés)"""
    out = []
    sp, sq = along(p), along(q)
    d1, d2 = np.diff(p, axis=0), np.diff(q, axis=0)
    for i in range(len(d1)):
        lo, hi = np.minimum(p[i], p[i + 1]) - 1, np.maximum(p[i], p[i + 1]) + 1
        near = np.nonzero(((np.maximum(q[:-1], q[1:]) >= lo) &
                           (np.minimum(q[:-1], q[1:]) <= hi)).all(1))[0]
        for j in near:
            det = d1[i][0] * d2[j][1] - d1[i][1] * d2[j][0]
            lp, lq = np.hypot(*d1[i]), np.hypot(*d2[j])
            if abs(det) < 1e-6 * lp * lq or lp * lq == 0:
                continue
            r = q[j] - p[i]
            t = (r[0] * d2[j][1] - r[1] * d2[j][0]) / det
            u = (r[0] * d1[i][1] - r[1] * d1[i][0]) / det
            if -1e-9 <= t <= 1 + 1e-9 and -1e-9 <= u <= 1 + 1e-9:
                angle = math.degrees(math.asin(min(1.0, abs(det) / (lp * lq))))
                if not any(abs(sp[i] + t * lp - a) < 3 for a, _, _ in out):
                    out.append((sp[i] + t * lp, sq[j] + u * lq, angle))
    return out


class Way:
    """Une rue d'un seul tenant : sa ligne, sa demi-chaussée, son genre, sa voie ; ses
    carrefours acceptés [(abscisse, carrefour)]"""

    def __init__(self, pts, half, kind, lane, stop=0.0):
        self.p = np.asarray(pts, float)
        self.s = along(self.p)
        self.half, self.kind, self.lane, self.stop = half, kind, lane, stop
        self.cuts = []

    def extend(self, point, first):
        """Un bout prolongé jusqu'à un point"""
        self.p = np.vstack([[point], self.p] if first else [self.p, [point]])
        self.s = along(self.p)
        if first:
            self.cuts = [(s + self.s[1], n) for s, n in self.cuts]

    def part(self, a, b):
        inner = (self.s > a + 0.5) & (self.s < b - 0.5)
        return np.vstack([at(self.p, self.s, a), self.p[inner], at(self.p, self.s, b)])


def quarter_ways(modules):
    """Les rues ouvertes des deux quartiers : Retro City fait le tour du parc par la
    déviation de la course (Central Park West est en travaux) ; la Visite Urbaine
    s'arrête devant la galerie et le restaurant (leur sol n'est pas une rue)"""
    newyork, paris = modules
    out = []
    n = newyork
    q = n.Q
    for sense, c, a, b in n.STREETS:
        if sense == "v" and c == n.CPW_U:
            continue
        # (les bouts fermés par des barrières : personne n'y passe)
        for axis, shut_from, shut_to in n.SHUT:
            if sense == "v" and c == axis:
                a, b = (shut_to, b) if shut_from <= a else (a, shut_from)
        ends = [(a, c), (b, c)] if sense == "h" else [(c, a), (c, b)]
        out.append(Way([q.P(*e) for e in ends], n.HALF, QUARTER, LANE_NEWYORK,
                       STOP_QUARTER))
    # (Central Park West et sa déviation : la ligne de la course d'un coin à l'autre)
    line = np.asarray(n.track_line(), float)
    top, low = np.array(q.P(n.CPW_U, n.N_V)), np.array(q.P(n.CPW_U, n.CPS_V))
    clear = 110.0
    inside = (line[:, 1] > top[1] + clear) & (line[:, 1] < low[1] - clear) & \
        (line[:, 0] < q.x0 + (n.CPW_U + n.FIFTH_U) / 2)
    west = line[inside]
    west = west[np.argsort(west[:, 1])]
    out.append(Way(np.vstack([top, west, low]), n.HALF, QUARTER, LANE_NEWYORK,
                   STOP_QUARTER))
    m, q = paris, paris.Q
    gallery, resto = m.BARE
    for sense, c, a, b in m.STREETS:
        if sense == "v" and c == m.GAL_U:
            b = gallery[1] - m.HALF - 8
        if sense == "h" and c == m.RESTO_V:
            # (deux bouts : la place, et la rue derrière le restaurant)
            out.append(Way([q.P(a, c), q.P(resto[0] - m.HALF - 8, c)], m.HALF, QUARTER,
                           LANE_PARIS, STOP_QUARTER))
            continue
        ends = [(a, c), (b, c)] if sense == "h" else [(c, a), (c, b)]
        out.append(Way([q.P(*e) for e in ends], m.HALF, QUARTER, LANE_PARIS,
                       STOP_QUARTER))
    return out


def network(F, A, plan, runs, lines, ways, modules, signals, things):
    """Les rues et leurs carrefours : (nodes, roads) prêts à écrire"""
    lot = plan["lot"]
    streets, big = [], []
    for horizontal, c, lo, hi, half in runs:
        if half == kit.STREET_HALF:
            ends = [(lo - 30, c), (hi + 30, c)] if horizontal else \
                [(c, lo - 30), (c, hi + 30)]
            streets.append(Way(ends, half, STREET, LANE_STREET))
    ends = [np.asarray(w, float) for w in ways]
    for dense, half, spans in lines:
        s = along(dense)
        way = any(np.hypot(*(dense[-1] - w[-1])) < 2 and np.hypot(*(dense[0] - w[0])) < 2
                  for w in ends)
        for a, b in spans:
            a, b = max(a, 0.0), min(b, float(s[-1]))
            part = dense[(s >= a) & (s <= b)]
            if b - a > 100:
                big.append(Way(simplified(part), half, BOULEVARD, LANE_BOULEVARD,
                               0.0 if way else STOP_BOULEVARD))
    quarters = quarter_ways(modules)
    everything = streets + big + quarters
    nodes = []  # [x, y, zebra]
    zebras = {((k + plan["k0"]) * lot, (m + plan["m0"]) * lot) for k, m in plan["zebras"]}

    def node(x, y, reach=6.0):
        for n, other in enumerate(nodes):
            if math.hypot(other[0] - x, other[1] - y) < reach:
                return n
        nodes.append([x, y, (round(x), round(y)) in zebras])
        return len(nodes) - 1

    def cut(way, s, n):
        if not any(m == n for _, m in way.cuts):
            way.cuts.append((s, n))

    # --- Les quartiers, les allées, les boulevards entre eux ; puis un bout contre une
    # autre rue (l'allée et son boulevard, l'allée et le carrefour du quartier devant)
    wide = big + quarters
    pairs = [(u, v) for i, u in enumerate(wide) for v in wide[i + 1:]]
    for one, other in pairs:
        for sa, sb, _ in crossings(one.p, other.p):
            n = node(*at(one.p, one.s, sa), 30.0)
            cut(one, sa, n)
            cut(other, sb, n)
    for u, v in pairs + [(v, u) for u, v in pairs]:
        for first in (True, False):
            s = 0.0 if first else float(u.s[-1])
            if u.kind == QUARTER or any(abs(s - c) < 45 for c, _ in u.cuts):
                continue
            x, y = at(u.p, u.s, s)
            fine = np.linspace(0, v.s[-1], int(v.s[-1] / 2) + 2)
            d = np.hypot(np.interp(fine, v.s, v.p[:, 0]) - x,
                         np.interp(fine, v.s, v.p[:, 1]) - y)
            k = int(d.argmin())
            if d[k] > 14:
                continue
            near = [c for c in v.cuts if abs(c[0] - fine[k]) < 125]
            if near:
                u.extend(nodes[near[0][1]][:2], first)
                cut(u, 0.0 if first else float(u.s[-1]), near[0][1])
            else:
                n = node(x, y, 30.0)
                cut(u, s, n)
                cut(v, float(fine[k]), n)
    # --- Les rues sur les boulevards : les plus droites d'abord, assez espacées
    meets = []
    for street in streets:
        for road in big:
            for a, b, angle in crossings(street.p, road.p):
                meets.append((-round(angle / 15), len(meets), street, a, road, b, angle))
    for _, _, street, a, road, b, angle in sorted(meets, key=lambda m: m[:2]):
        if angle < LEAST_ANGLE or any(abs(b - s) < BOULEVARD_GAP for s, _ in road.cuts):
            continue
        n = node(*at(street.p, street.s, a), 10.0)
        cut(street, a, n)
        cut(road, b, n)
    # --- La grille ; un carrefour sur la chaussée d'un boulevard n'en est pas un
    for i, one in enumerate(streets):
        for other in streets[i + 1:]:
            for sa, sb, _ in crossings(one.p, other.p):
                x, y = at(one.p, one.s, sa)
                if (x % lot > 0.5 and lot - x % lot > 0.5) or \
                        any(np.hypot(road.p[:, 0] - x, road.p[:, 1] - y).min() < 30
                            for road in dense_ways(big)):
                    continue
                n = node(x, y)
                cut(one, sa, n)
                cut(other, sb, n)

    # --- Les tronçons
    roads = []
    for way in everything:
        cuts = sorted(way.cuts)
        if way.half >= UTURN:
            for s in (0.0, float(way.s[-1])):
                x, y = at(way.p, way.s, s)
                # (le bout d'une rue de quartier que son allée continue : pas une fin)
                goes_on = any((np.hypot(d.p[:, 0] - x, d.p[:, 1] - y) < 30).any()
                              for d in dense_ways(w for w in wide if w is not way))
                if not goes_on and (not cuts or
                                    min(abs(s - c) for c, _ in cuts) > 120):
                    cuts.append((s, node(*at(way.p, way.s, s))))
            cuts.sort()
        for (sa, a), (sb, b) in zip(cuts, cuts[1:]):
            if a != b:
                roads.append({"a": a, "b": b, "way": way, "p": way.part(sa, sb)})
    while True:
        arms = {}
        for road in roads:
            for end in "ab":
                arms.setdefault(road[end], []).append(road)
        kept = []
        for road in roads:
            road["t"] = [stop(road, end, nodes, arms) for end in "ab"]
            length = along(road["p"])[-1]
            if length - sum(road["t"]) >= LEAST and fits(F, A, road) and \
                    clear(road, things) and \
                    not (road["way"].kind == STREET and over(road, big)) and \
                    all(len(arms[road[e]]) > 1 or road["way"].half >= UTURN for e in "ab"):
                kept.append(road)
        if len(kept) == len(roads):
            break
        roads = kept
    roads = big_pieces(roads)

    used = sorted({r[e] for r in roads for e in "ab"})
    rank = {n: k for k, n in enumerate(used)}
    out_nodes = []
    for n in used:
        x, y, _ = nodes[n]
        near = [s for s in signals if math.hypot(s[0] - x, s[1] - y) < SIGNAL_REACH]
        # (la tête +y regarde l'axe nord-sud quand le feu n'est pas tourné d'un quart)
        light = 0 if not near else 1 if round(near[0][2]) % 180 == 0 else 2
        out_nodes.append([round(x, 1), round(y, 1), light])
    out_roads = [{
        "a": rank[r["a"]], "b": rank[r["b"]], "h": float(r["way"].half),
        "k": r["way"].kind, "o": r["way"].lane, "t": [round(t, 1) for t in r["t"]],
        "p": np.round(simplified(r["p"]), 1).ravel().tolist()} for r in roads]
    return out_nodes, out_roads


def dense_ways(ways):
    """Des rues à points serrés (pour une distance)"""
    for way in ways:
        if not hasattr(way, "dense"):
            t = np.linspace(0, way.s[-1], int(way.s[-1] / 6) + 2)
            way.dense = type("Dense", (), {"p": np.stack(
                [np.interp(t, way.s, way.p[:, 0]), np.interp(t, way.s, way.p[:, 1])], 1)})
        yield way.dense


def stop(road, end, nodes, arms):
    """Où l'on s'arrête avant un carrefour (px de son milieu) : derrière son passage
    piéton, ou hors de la chaussée des rues qu'il croise"""
    n = road[end]
    others = [r for r in arms[n] if r is not road]
    if not others:
        return 0.0
    way = road["way"]
    if len(others) == 1 and others[0]["way"].kind == BOULEVARD == way.kind:
        return STOP_BEND
    # (une rue de biais sur un boulevard s'arrête plus tôt)
    across = max(r["way"].half for r in others)
    if way.kind == STREET and across > way.half:
        mine = heading(road, end)
        axes = [heading(r, "a" if r["a"] == n else "b") for r in others
                if r["way"].half == across]
        slant = min(abs(float(mine[0] * d[1] - mine[1] * d[0])) for d in axes)
        return (across + STOP_CLEAR) / max(slant, 0.5)
    if way.kind == QUARTER:
        return across + way.stop
    if way.kind == BOULEVARD and way.stop:
        return way.stop if across < kit.AVENUE_HALF + 1 else across + STOP_QUARTER
    return max(across + STOP_CLEAR, STOP_ZEBRA if nodes[n][2] and across == way.half
               else 0.0)


def heading(road, end):
    """Le sens d'un tronçon en partant d'un de ses carrefours (unitaire)"""
    p = road["p"] if end == "a" else road["p"][::-1]
    d = at(p, along(p), 30.0) - p[0]
    return d / max(np.hypot(*d), 1e-6)


def over(road, big):
    """Une rue passe sur la chaussée d'un boulevard, loin de tout carrefour"""
    s = along(road["p"])
    t = np.arange(road["t"][0], s[-1] - road["t"][1], 6.0)
    x, y = np.interp(t, s, road["p"][:, 0]), np.interp(t, s, road["p"][:, 1])
    return any((np.hypot(way.p[:, :1] - x, way.p[:, 1:] - y) < 34).any()
               for way in dense_ways(big))


def lane_points(road, side, step=4.0):
    """L'axe d'une voie (side 1 : de a vers b ; -1 : l'autre sens), tous les `step` px"""
    p, s = road["p"], along(road["p"])
    lo, hi = road["t"][0], s[-1] - road["t"][1]
    t = np.linspace(lo, hi, max(2, int((hi - lo) / step) + 1))
    x, y = np.interp(t, s, p[:, 0]), np.interp(t, s, p[:, 1])
    ahead = np.minimum(t + 4, s[-1])
    back = np.maximum(t - 4, 0)
    dx = np.interp(ahead, s, p[:, 0]) - np.interp(back, s, p[:, 0])
    dy = np.interp(ahead, s, p[:, 1]) - np.interp(back, s, p[:, 1])
    n = np.maximum(np.hypot(dx, dy), 1e-6)
    lane = (road["o"] if "o" in road else road["way"].lane) * side
    # (à droite du sens de la marche, la carte ayant y vers le bas : (-dy, dx))
    return x - dy / n * lane, y + dx / n * lane


def fits(F, A, road):
    """Les deux voies tiennent sur la chaussée"""
    return all(F.at(A, *lane_points(road, side)).max() < -CAR_HALF for side in (1, -1))


def clear(road, things):
    """Aucun meuble (px) sur le passage d'une camionnette"""
    for side in (1, -1):
        p = np.stack(lane_points(road, side), 1)
        near = things[(np.abs(things - p.mean(0)) < np.ptp(p, axis=0) / 2 + 20).all(1)]
        if len(near) and np.hypot(*(p[:, None] - near[None]).transpose(2, 0, 1)).min() \
                < CAR_HALF + 0.3:
            return False
    return True


def big_pieces(roads):
    """Les rues d'un réseau assez grand (LEAST_ROADS)"""
    parent = {}

    def root(n):
        while parent.setdefault(n, n) != n:
            n = parent[n]
        return n

    for r in roads:
        parent[root(r["a"])] = root(r["b"])
    count = {}
    for r in roads:
        count[root(r["a"])] = count.get(root(r["a"]), 0) + 1
    return [r for r in roads if count[root(r["a"])] >= LEAST_ROADS]


def build(F, A, plan, runs, lines, ways, modules, props, prop_types):
    """Le réseau (traffic.json), d'après ce que city_sidewalks.py sait des rues"""
    kind = prop_types.index("trafficlight")
    signals = [(p[1], p[2], p[4]) for p in props if p[0] == kind]
    from city_sidewalks import FURNITURE  # (il importe ce module)
    kinds = {prop_types.index(name) for name in FURNITURE if name in prop_types}
    things = np.array([(p[1], p[2]) for p in props if p[0] in kinds], float).reshape(-1, 2)
    nodes, roads = network(F, A, plan, runs, lines, ways, modules, signals, things)
    print("circulation: %d carrefours (%d à feux), %d tronçons, %.1f km de voies" % (
        len(nodes), sum(1 for n in nodes if n[2]), len(roads),
        sum(2 * along(np.reshape(r["p"], (-1, 2)))[-1] for r in roads) / 3500))
    return {"nodes": nodes, "roads": roads}


def write(data, out_dir):
    path = os.path.join(out_dir, "traffic.json")
    with open(path, "w") as f:
        json.dump(data, f, separators=(",", ":"))
    print("traffic.json: %d Ko" % (os.path.getsize(path) // 1024))
