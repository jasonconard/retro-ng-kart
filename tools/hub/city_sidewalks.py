"""
Les trottoirs en relief et les lignes nettes de TOUTE la ville, faits en dernier de
l'export, une fois la grille (city_streets.py), les deux quartiers (retro_city.py,
visite_urbaine.py) et tous les décors posés. Le vocabulaire (largeurs, couleurs,
hauteur) : street_kit.py.

Un champ de distance signée sur une grille de STEP px porte la chaussée (`A` : les rues
de la grille, les ruelles, les routes de l'île, les pistes, les rues des quartiers ;
leurs unions arrondies aux carrefours, CORNER) et un autre ce qui est pavé (`S` : les
bandes des rues, les blocs bâtis d'un seul tenant, les quartiers et leur esplanade
jusqu'aux rues qui les entourent). Le trottoir : pavé, hors chaussée, hors de l'eau, des
parcs, de la galerie, du restaurant et des fosses. Ses contours (contours.py) deviennent
les blocs de streets.json (engine hub-streets.ts : dessus, bordure, face, caniveau) :

    {"unit": 8, "height": 1.8, "low": 0.3, "drop": [8, 3, 6],
     "styles": [couleurs], "colors": [couleurs des lignes],
     "blocks": [{"s": style, "r": [[x, y, ...] contour, trous (1/unit px)],
                 "c": ["11001..." une lettre par arête : 1 le long d'une chaussée]}],
     "courts": [{"s", "r"}],      les cours des blocs bâtis (à plat sur le bloc)
     "drops": [[x, y, nx, ny]],   les bateaux (devant les passages piétons)
     "marks": [[x, y, angle°, longueur, largeur, couleur]]}

Le décalque des rues ne garde que les aplats (`finish_decal`) : la chaussée, le dessus
des trottoirs vu de loin. Le terrain ne bouge pas, aucun décor non plus : le moteur
ajoute la hauteur du trottoir à celle du sol (Island.heightAt), les décors, les passants
et les karts se posent dessus.

Les rues de la grille qui mouraient dans un quartier (leurs bouts entre la dernière rue
qui l'entoure et lui) sont retirées, leur place pavée : `trim_streets`.

Le réseau des voitures est tiré des mêmes rues, à la fin : city_traffic.py, traffic.json.
"""

import json
import math
import os

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from scipy.spatial import cKDTree

import city_quarters as cq
import city_traffic
import retro_city
import street_kit as kit
import visite_urbaine
from city_streets import along, line_kind
from contours import polygons

#: px : la grille des champs ; la marge autour de la ville ; un contour simplifié
STEP = 2.0
FAR = 60.0
TOLERANCE = 0.12
#: px² : un trottoir plus petit laissé à la chaussée ; une cour plus petite, au trottoir
LEAST, COURT_LEAST = 260.0, 300.0
#: px² : un trou plus petit dans un trottoir, pavé
HOLE_LEAST = 900.0
#: px : la chaussée du décalque passe sous la bordure des trottoirs jusque-là
DECAL_IN = 4.0
#: L'unité des points écrits (1/8 px)
UNIT = 8
#: px : le retrait d'un bloc bâti du côté sans rue ; du trottoir à l'eau, à une fosse
LOT_IN, WET_CLEAR, HALL_CLEAR = 8.0, 3.0, 4.0
#: px : une rue de la grille doublée par une allée d'un quartier, retirée
DOUBLED = 34.0
#: Les décors qui ont leur propre sol dans un lot : ce lot garde le sien
OWN_FLOOR = ("tourplace", "roofprop", "rooftower", "usineprop", "harbourbox")
#: Le mobilier de rue, et ses px au moins d'une bordure
FURNITURE = ("lamppost", "streetprop", "trafficlight", "busstop")
KERB_CLEAR = 2.0
#: px : entre deux passages piétons d'un boulevard, avant le carrefour
AVENUE_ZEBRAS, BEFORE_CROSSING = 300.0, 26.0
#: Les couleurs des lignes (leur rang : `marks`)
WHITE, YELLOW, DARK, DRAIN, JOINT, KERB = 0, 1, 2, 3, 4, 5
MARK_COLORS = (kit.LINE, kit.YELLOW, (34, 34, 40), kit.GUTTER, kit.SETT_JOINT,
               retro_city.KERB_RED)


def rounded(a, b, r):
    """L'union de deux distances, son angle rentrant arrondi au rayon r ; deux bords
    alignés (le bout d'une rue contre le trottoir d'en face) restent droits"""
    plain = np.minimum(a, b)
    both = (a < r) & (b < r) & (np.maximum(a, b) > -r)
    if not both.any() or min(a.shape) < 2:
        return plain
    ay, ax = np.gradient(a)
    by, bx = np.gradient(b)
    dot = (ax * bx + ay * by) / np.maximum(np.hypot(ax, ay) * np.hypot(bx, by), 1e-6)
    dot = np.where(both, dot, 1.0)
    apart = np.clip((0.95 - dot) / 0.15, 0, 1)
    round_ = np.maximum(r, plain) - np.hypot(np.maximum(r - a, 0), np.maximum(r - b, 0))
    return plain + (np.minimum(round_, plain) - plain) * apart


def box_distance(X, Y, x0, y0, x1, y1):
    dx = np.maximum(x0 - X, X - x1)
    dy = np.maximum(y0 - Y, Y - y1)
    return np.hypot(np.maximum(dx, 0), np.maximum(dy, 0)) + \
        np.minimum(np.maximum(dx, dy), 0)


class Field:
    """Une grille de distances (px) sur la ville"""

    def __init__(self, x0, y0, x1, y1):
        self.x0, self.y0 = x0, y0
        self.nx = int((x1 - x0) / STEP) + 1
        self.ny = int((y1 - y0) / STEP) + 1

    def empty(self):
        return np.full((self.ny, self.nx), FAR, np.float32)

    def window(self, x0, y0, x1, y1, pad=0.0):
        """Les tranches d'une boîte et les px de ses points"""
        i0 = min(self.nx, max(0, int((x0 - pad - self.x0) / STEP)))
        i1 = max(i0, min(self.nx, int((x1 + pad - self.x0) / STEP) + 2))
        j0 = min(self.ny, max(0, int((y0 - pad - self.y0) / STEP)))
        j1 = max(j0, min(self.ny, int((y1 + pad - self.y0) / STEP) + 2))
        X, Y = np.meshgrid(self.x0 + np.arange(i0, i1) * STEP,
                           self.y0 + np.arange(j0, j1) * STEP)
        return (slice(j0, j1), slice(i0, i1)), X.astype(np.float32), Y.astype(np.float32)

    def at(self, f, x, y):
        """Le champ en des points (px)"""
        return ndimage.map_coordinates(f, [(np.asarray(y, float) - self.y0) / STEP,
                                           (np.asarray(x, float) - self.x0) / STEP],
                                       order=1, mode="nearest")


def surround(q, lot):
    """Les rues de la grille qui entourent un quartier : x0, y0, x1, y1 (px)"""
    return (math.floor((q.x0 - 20) / lot) * lot, math.floor((q.y0 - 20) / lot) * lot,
            math.ceil((q.x1 + 20) / lot) * lot, math.ceil((q.y1 + 20) / lot) * lot)


def trim_streets(plan, quarters, ways):
    """La grille sans ses bouts morts dans les quartiers ni les rues doublées par leurs
    allées ; les rues qui entourent un quartier complétées"""
    lot, k0, m0 = plan["lot"], plan["k0"], plan["m0"]
    h, v = plan["hseg"].copy(), plan["vseg"].copy()
    trees = [cKDTree(cq.densify(np.asarray(w, float), 5)) for w in ways]
    dry, cell = plan["dry"], plan["cell"]

    def clear(xa, ya, xb, yb):
        t = np.linspace(0, 1, 20)
        for off in (-kit.STREET_WALK, 0, kit.STREET_WALK):
            x = xa + (xb - xa) * t + (off if xa == xb else 0)
            y = ya + (yb - ya) * t + (off if ya == yb else 0)
            j = np.round(y / cell).astype(int)
            i = np.round(x / cell).astype(int)
            if not dry[np.clip(j, 0, dry.shape[0] - 1),
                       np.clip(i, 0, dry.shape[1] - 1)].all():
                return False
        return True

    removed = 0
    for horizontal, table in ((True, h), (False, v)):
        for a in range(table.shape[0]):
            for b in range(table.shape[1]):
                k, m = (b, a) if horizontal else (a, b)
                x, y = (k + k0) * lot, (m + m0) * lot
                xb, yb = (x + lot, y) if horizontal else (x, y + lot)
                cx, cy = (x + xb) / 2, (y + yb) / 2
                for x0, y0, x1, y1 in quarters:
                    if x0 < cx < x1 and y0 < cy < y1:
                        removed += int(table[a, b])
                        table[a, b] = False
                    elif (cx in (x0, x1) and y0 < cy < y1 or
                          cy in (y0, y1) and x0 < cx < x1) and clear(x, y, xb, yb):
                        table[a, b] = True
                if table[a, b]:
                    t = np.linspace(0, 1, 9)[:, None]
                    pts = np.array([x, y]) + t * np.array([xb - x, yb - y])
                    if any(np.mean(tree.query(pts)[0] < DOUBLED) > 0.7 for tree in trees):
                        table[a, b] = False
                        removed += 1
    return h, v, removed


def grid_runs(plan, h, v):
    """Les rues d'un seul tenant de la grille : [(horizontale, ligne (px), de, à (px),
    demi-chaussée)]"""
    lot, k0, m0 = plan["lot"], plan["k0"], plan["m0"]
    out = []
    for horizontal, table, lim, l0, s0 in ((True, h, plan["hlim"], m0, k0),
                                           (False, v, plan["vlim"], k0, m0)):
        for a in range(table.shape[0]):
            run = None
            for b in range(table.shape[1]):
                if not table[a, b]:
                    run = None
                    continue
                lo = max((b + s0) * lot, lim[a, b, 0])
                hi = min((b + s0 + 1) * lot, lim[a, b, 1])
                if run is not None and abs(run[3] - lo) < 1e-6:
                    run[3] = hi
                else:
                    half = kit.ALLEY_HALF if line_kind(horizontal, a + l0) == "alley" \
                        else kit.STREET_HALF
                    run = [horizontal, (a + l0) * lot, lo, hi, half]
                    out.append(run)
    return out


def run_box(run, grow, lot=0):
    """La boîte d'une rue (sa demi-largeur, `grow` au-delà de ses bouts ; `lot` : pas
    plus loin que l'autre bord d'une ruelle qui la ferme)"""
    horizontal, c, lo, hi, _ = run
    ends = [min(grow, kit.ALLEY_HALF) if lot and s % lot == 0 and
            line_kind(not horizontal, int(s // lot)) == "alley" else grow
            for s in (lo, hi)]
    lo, hi = lo - ends[0], hi + ends[1]
    return (lo, c - grow, hi, c + grow) if horizontal else (c - grow, lo, c + grow, hi)


def near_polyline(F, pts, reach):
    """Les points de la grille à moins de `reach` px d'une ligne : (masque plat dans sa
    fenêtre, tranches, distance, le point le plus proche (rang), les points serrés)"""
    dense = cq.densify(np.asarray(pts, float), max(2, int(np.hypot(
        *np.diff(np.asarray(pts, float), axis=0).T).max() / 1.5) + 1))
    win, X, Y = F.window(*dense.min(0), *dense.max(0), reach)
    if not X.size:
        return None
    tree = cKDTree(dense)
    d, k = tree.query(np.stack([X.ravel(), Y.ravel()], 1), distance_upper_bound=reach)
    ok = np.isfinite(d)
    return win, ok.reshape(X.shape), d[ok], k[ok], dense, X, Y


def quarter_streets(module):
    """Les rues d'un quartier : [(sens, axe, de, à)] (u, v), demi-chaussée, trottoir"""
    return module.STREETS, module.HALF, module.SIDEWALK


class Marks:
    """Les lignes peintes : des rectangles [x, y, angle, longueur, largeur, couleur]"""

    def __init__(self, F, A):
        self.F, self.A = F, A
        self.out = []

    def depth(self, x, y):
        return float(self.F.at(self.A, [x], [y])[0])

    def add(self, x, y, angle, length, width, color=WHITE, check=1.0):
        """Une ligne (angle : de sa longueur, degrés, carte) si elle tient toute sur la
        chaussée"""
        r = math.radians(angle)
        ux, uy = math.cos(r) * length / 2, math.sin(r) * length / 2
        if check is not None and self.F.at(
                self.A, [x - ux, x, x + ux], [y - uy, y, y + uy]).max() > -check:
            return False
        self.out.append([round(float(x), 1), round(float(y), 1), round(angle % 360, 1),
                         round(length, 1), width, color])
        return True

    def zebra(self, x, y, dx, dy, half, W, drops):
        """Un passage piéton en travers d'une chaussée (dx, dy : le sens de la rue), sa
        ligne d'arrêt n'est pas comprise ; ses deux bateaux"""
        n = int((half - 2) // (kit.ZEBRA_PERIOD / 2))
        n -= (n + 1) % 2
        angle = math.degrees(math.atan2(dy, dx))
        px, py = -dy, dx
        for k in range(-n, n + 1, 2):
            s = k * kit.ZEBRA_PERIOD / 2
            self.add(x + px * s, y + py * s, angle, kit.ZEBRA_LEN, kit.ZEBRA_WHITE)
        for side in (-1, 1):
            nx, ny = px * side, py * side
            cx, cy = x + nx * half, y + ny * half
            ok = [self.F.at(W, [cx + nx * 7 + dx * s], [cy + ny * 7 + dy * s])[0] < -0.5
                  for s in (-9, 0, 9)]
            if all(ok) and abs(self.depth(cx, cy)) < 1.5:
                drops.append([round(cx, 1), round(cy, 1), round(nx, 3), round(ny, 3)])


def build(fin, props, prop_types, buildings, roads, halves, styles, halls, cell):
    """Les trottoirs, les lignes et le décalque fini de la ville. `buildings` : les types
    des bâtiments ; `roads`, `halves`, `styles` : ceux d'island.json ; `halls` : les
    fosses et les salles (px). Renvoie streets.json"""
    plan = fin["street_plan"]
    lot = plan["lot"]
    modules = (retro_city, visite_urbaine)
    quarters = [surround(m.Q, lot) for m in modules]
    ways = [m.way_line(roads) for m in modules]
    town = fin["road_town"]
    h, v, trimmed = trim_streets(plan, quarters, ways)
    runs = grid_runs(plan, h, v)
    boxes = np.array([run_box(r, 60) for r in runs] + [list(q) for q in quarters])
    F = Field(math.floor(boxes[:, 0].min() / 16) * 16 - 32,
              math.floor(boxes[:, 1].min() / 16) * 16 - 32,
              boxes[:, 2].max() + 32, boxes[:, 3].max() + 32)

    # --- La chaussée (A) ; celle que le décalque peint (P) ; les ruelles à part
    A, S, alley, main = F.empty(), F.empty(), F.empty(), F.empty()
    for run in sorted(runs, key=lambda r: r[4]):
        x0, y0, x1, y1 = run_box(run, run[4], lot)
        win, X, Y = F.window(x0, y0, x1, y1, 16)
        d = box_distance(X, Y, x0, y0, x1, y1)
        A[win] = rounded(A[win], d, kit.CORNER)
        if run[4] == kit.ALLEY_HALF:
            alley[win] = np.minimum(alley[win], d)
        else:
            main[win] = np.minimum(main[win], d)
        # (son trottoir : la bande autour, ses bouts fermés)
        grow = kit.STREET_WALK - run[4]
        win, X, Y = F.window(x0, y0, x1, y1, grow + 8)
        S[win] = np.minimum(S[win], box_distance(X, Y, x0, y0, x1, y1) - grow)
    # (une ruelle pavée jusqu'à la rue qu'elle coupe)
    alley[main < 0] = FAR
    del main
    P = A.copy()
    x_end, y_end = F.x0 + F.nx * STEP, F.y0 + F.ny * STEP
    lines = []  # (les boulevards et les allées : points serrés, demi-chaussée)
    for n, (pts, half, style) in enumerate(zip(roads, halves, styles)):
        p = np.asarray(pts, float)
        if len(p) < 2 or p[:, 0].max() < F.x0 or p[:, 0].min() > x_end or \
                p[:, 1].max() < F.y0 or p[:, 1].min() > y_end:
            continue
        got = near_polyline(F, p, half + 60)
        if got is None:
            continue
        win, ok, d, k, dense, X, Y = got
        s = cq.along(dense)
        way = next((w for w in ways if len(w) == len(p) and
                    np.abs(np.asarray(w) - p).max() < 0.2), None)
        spans = [[0.0, float(s[-1]) + 1]] if way is not None else town.get(n, [])
        field = np.full(ok.shape, FAR, np.float32)
        field[ok] = d - half
        # (hors de la ville un ruban, à peine plus large que la route)
        if not spans:
            field[ok] -= 1.5
        # (une ligne droite de départ cachée : la rue de son quartier)
        hidden = way is None and any(
            m.Q.x0 < p[0, 0] < m.Q.x1 and m.Q.y0 < p[0, 1] < m.Q.y1 for m in modules)
        A[win] = np.minimum(A[win], field) if hidden or style == "trail" else \
            rounded(A[win], field, kit.CORNER_AVENUE)
        if not spans or hidden:
            continue
        near = plan["town"].get(n)
        walk = kit.WAY_WALK if way is not None else kit.AVENUE_WALK
        inside = np.full(len(d), FAR)
        for a, b in spans:
            inside = np.minimum(inside, np.maximum(a - s[k], s[k] - b))
        paint = np.full(ok.shape, FAR, np.float32)
        paint[ok] = np.maximum(d - half, inside)
        P[win] = rounded(P[win], paint, kit.CORNER_AVENUE)
        band = np.full(ok.shape, FAR, np.float32)
        if near is None:
            band[ok] = np.maximum(d - half - walk, inside)
        else:
            # (chaque côté sur les morceaux où il a la place d'un trottoir)
            i = np.minimum(k + 1, len(dense) - 1)
            j = np.maximum(i - 1, 0)
            i = np.maximum(i, 1)
            way_ = dense[i] - dense[np.minimum(j, i - 1)]
            rel = np.stack([X[ok], Y[ok]], 1) - dense[k]
            left_side = rel[:, 0] * way_[:, 1] - rel[:, 1] * way_[:, 0] >= 0
            value = np.full(len(d), FAR)
            for side, on in (("left", left_side), ("right", ~left_side)):
                lab, count = ndimage.label(near[side])
                for c in range(1, count + 1):
                    idx = np.nonzero(lab == c)[0]
                    a, b = near["t"][idx[0]], near["t"][idx[-1]]
                    part = np.maximum(d - half - walk, np.maximum(a - s[k], s[k] - b))
                    value[on] = np.minimum(value[on], part[on])
            band[ok] = value
        S[win] = np.minimum(S[win], band)
        lines.append((dense, float(half), spans))

    # --- Les deux quartiers : leurs rues, leur sol pavé jusqu'aux rues qui les entourent
    no = F.empty()  # (jamais de trottoir : les parcs, la galerie, l'eau, les fosses)
    for module, around in zip(modules, quarters):
        q = module.Q
        win, X, Y = F.window(*around, 2)
        S[win] = np.minimum(S[win], box_distance(X, Y, *around))
        win, X, Y = F.window(*q.box, 20)
        mine = np.full(X.shape, FAR, np.float32)
        for sense, c, a, b in module.STREETS:
            half = module.HALF
            u0, v0, u1, v1 = (a - half, c - half, b + half, c + half) if sense == "h" \
                else (c - half, a - half, c + half, b + half)
            u1, v1 = min(u1, module.W), min(v1, module.H)
            mine = rounded(mine, box_distance(X, Y, q.x0 + u0, q.y0 + v0, q.x0 + u1,
                                              q.y0 + v1), kit.CORNER_QUARTER)
        track, _ = cKDTree(cq.densify(module.track_line(), 12)).query(
            np.stack([X.ravel(), Y.ravel()], 1), distance_upper_bound=module.HALF + 30)
        track = np.where(np.isfinite(track), track, FAR + module.HALF) - module.HALF
        mine = np.minimum(mine, track.reshape(X.shape).astype(np.float32))
        A[win] = np.minimum(A[win], mine)
        for u0, v0, u1, v1 in module.BARE:
            bx = (q.x0 + u0, q.y0 + v0, q.x0 + u1, q.y0 + v1)
            w, X, Y = F.window(*bx, 8)
            no[w] = np.minimum(no[w], box_distance(X, Y, *bx))
    for x0, y0, x1, y1 in halls:
        w, X, Y = F.window(x0, y0, x1, y1, 12)
        if X.size:
            no[w] = np.minimum(no[w], box_distance(X, Y, x0, y0, x1, y1) - HALL_CLEAR)

    # --- Les blocs bâtis, d'un seul tenant
    band_only = S.copy()
    # (la promenade des quais, promenade.py : le même trottoir jusqu'au bord de l'eau)
    for mask, dx, dy, size in fin.get("promenade_paint", []):
        texel = size / mask.shape[0]
        soft = ndimage.gaussian_filter(mask.astype(np.float32), 1.0)
        at = np.meshgrid((F.y0 + np.arange(F.ny) * STEP - dy) / texel - 0.5,
                         (F.x0 + np.arange(F.nx) * STEP - dx) / texel - 0.5,
                         indexing="ij")
        quay = (0.35 - ndimage.map_coordinates(soft, at, order=1)) * 2.5 * texel
        S = np.minimum(S, np.where(quay < 5, quay, FAR))
        band_only = S.copy()
    kinds = {prop_types.index(t) for t in buildings if t in prop_types}
    own = {prop_types.index(t) for t in OWN_FLOOR if t in prop_types}
    built, floors = set(), set()
    for p in props:
        if p[0] in kinds:
            built.add((int(p[1] // lot), int(p[2] // lot)))
        elif p[0] in own:
            floors.add((int(p[1] // lot), int(p[2] // lot)))
    L = F.empty()
    k0, m0 = plan["k0"], plan["m0"]
    paved_lots = 0
    # (les blocs sans bâtiment : un square, sa pelouse au milieu du trottoir ; ceux que le
    # décalque peint déjà, les petits parcs de city_park.py, gardent leur sol)
    squares = {(k + k0, m + m0) for k in range(v.shape[0] - 1)
               for m in range(h.shape[0] - 1)} - built - floors
    squares = {c for c in squares if not painted_lot(fin, c, lot, P, F)}
    G = F.empty()
    for a, b in sorted((built - floors) | squares):
        k, m = a - k0, b - m0
        if not (0 <= k < v.shape[0] - 1 and 0 <= m < h.shape[0] - 1):
            continue
        cx, cy = (a + 0.5) * lot, (b + 0.5) * lot
        if any(x0 < cx < x1 and y0 < cy < y1 for x0, y0, x1, y1 in quarters):
            continue
        west, east, north, south = v[k, m], v[k + 1, m], h[m, k], h[m + 1, k]
        if int(west) + int(east) + int(north) + int(south) < \
                (3 if (a, b) in squares else 2):
            continue
        bx = (a * lot + (0 if west else LOT_IN), b * lot + (0 if north else LOT_IN),
              (a + 1) * lot - (0 if east else LOT_IN),
              (b + 1) * lot - (0 if south else LOT_IN))
        w, X, Y = F.window(*bx, 4)
        d = box_distance(X, Y, *bx)
        L[w] = np.minimum(L[w], d)
        if (a, b) in squares:
            G[w] = np.minimum(G[w], d)
        paved_lots += 1
    S = np.minimum(S, L)
    # (l'eau, les ponts, la lave, les places des circuits gardées libres)
    dry = plan["dry"]
    signed = (ndimage.distance_transform_edt(dry) -
              ndimage.distance_transform_edt(~dry)).astype(np.float32) * cell
    jj = (F.y0 + np.arange(F.ny) * STEP) / cell
    ii = (F.x0 + np.arange(F.nx) * STEP) / cell
    wet = WET_CLEAR + 8 - ndimage.map_coordinates(
        signed, np.meshgrid(jj, ii, indexing="ij"), order=1, mode="nearest")

    W = np.maximum(np.maximum(S, -A), np.maximum(-no, wet))
    blocks = polygons(W, F.x0, F.y0, STEP, TOLERANCE, LEAST, HOLE_LEAST)
    court = np.maximum(np.maximum(L, -band_only), W + 1.0)
    courts = polygons(court, F.x0, F.y0, STEP, TOLERANCE, COURT_LEAST)
    solid = raster(blocks, F.x0, F.y0, STEP, F.nx, F.ny)

    # --- Les lignes et les bateaux
    marks, drops = Marks(F, A), []
    street_lines(marks, plan, h, v, runs, W, drops)
    for dense, half, spans in lines:
        avenue_lines(marks, dense, half, spans, W, drops)
    for module in modules:
        quarter_lines(marks, module, W, drops)
        start_lines(marks, module.Q)
    setts(marks, visite_urbaine)
    kerb_marks(marks)
    drops = [d for d in drops if solid[int(round((d[1] + d[3] * 7 - F.y0) / STEP)),
                                       int(round((d[0] + d[2] * 7 - F.x0) / STEP))]]

    # (un creux de chaussée trop petit, pavé : sans ses lignes)
    full = ndimage.binary_dilation(solid)
    marks.out = [m for m in marks.out if not full[int(round((m[1] - F.y0) / STEP)),
                                                   int(round((m[0] - F.x0) / STEP))]]
    off_kerbs(props, prop_types, F, W)
    size_furniture(props, prop_types, F, lines)

    def style_at(x, y):
        for n, (x0, y0, x1, y1) in enumerate(quarters):
            if x0 <= x <= x1 and y0 <= y <= y1:
                return 1 + n
        return 0

    def written(polys, edges):
        out = []
        for rings in polys:
            lo, hi = rings[0].min(0), rings[0].max(0)
            entry = {"s": style_at(*((lo + hi) / 2)), "r": [], "c": []}
            for ring in rings:
                p = np.round(ring * UNIT).astype(int)
                p = p[np.any(p != np.roll(p, 1, axis=0), axis=1)]
                if len(p) < 3:
                    continue
                entry["r"].append(p.ravel().tolist())
                if edges:
                    q = p / UNIT
                    mid = (q + np.roll(q, -1, axis=0)) / 2
                    near = F.at(A, mid[:, 0], mid[:, 1])
                    entry["c"].append("".join("1" if d < 1.2 else "0" for d in near))
            if not edges:
                del entry["c"]
                x, y = rings[0].mean(0)
                if F.at(G, [x], [y])[0] < 0:
                    entry["g"] = 1
            out.append(entry)
        return out

    laid = written(courts, False)
    data = {
        "unit": UNIT, "height": kit.SIDEWALK_HEIGHT, "low": kit.DROPPED_HEIGHT,
        "drop": [kit.DROP_HALF, kit.DROP_SIDE, kit.DROP_DEPTH],
        "gutter": list(kit.GUTTER),
        "styles": [{"lawn": list(kit.LAWN),
                    **{k: [list(c) for c in s[k]] if k == "slabs" else list(s[k])
                       for k in ("slabs", "curb", "face", "court")}}
                   for s in kit.STYLES.values()],
        "colors": [list(c) for c in MARK_COLORS],
        "blocks": written(blocks, True), "courts": laid,
        "drops": drops, "marks": marks.out,
    }
    lawns = [bool(c.get("g")) for c in laid]
    finish_decal(fin, F, A, P, alley, blocks, courts, lawns, style_at)
    # (le réseau des voitures, d'après les mêmes rues : city_traffic.py, traffic.json)
    data["traffic"] = city_traffic.build(F, A, plan, runs, lines, ways, modules, props,
                                         prop_types)
    print("trottoirs: %d blocs (%d bâtis d'un seul tenant), %d cours, %d points, %d "
          "bateaux, %d lignes ; %d bouts de rue retirés" % (
              len(data["blocks"]), paved_lots, len(data["courts"]),
              sum(len(r) // 2 for b in data["blocks"] for r in b["r"]), len(drops),
              len(marks.out), trimmed))
    return data


def painted_lot(fin, lot_at, lot, P, F):
    """Le milieu d'un bloc a déjà son sol peint (un parc, une place, une fontaine)"""
    a, b = lot_at
    x0, y0, x1, y1 = a * lot + 36, b * lot + 36, (a + 1) * lot - 36, (b + 1) * lot - 36
    for img, dx, dy, size in fin.get("street_decals", []):
        n = img.size[0]
        k = n / size
        box = [int((v - o) * k) for v, o in ((x0, dx), (y0, dy), (x1, dx), (y1, dy))]
        if box[0] < 0 or box[1] < 0 or box[2] >= n or box[3] >= n:
            continue
        part = np.array(img.crop(box).convert("RGBA")).astype(int)
        # (ni la chaussée d'un boulevard ni le trottoir : une couleur)
        colour = (part[..., 3] > 0) & (np.ptp(part[..., :3], axis=-1) > 24)
        if colour.mean() > 0.2:
            return True
    return False


def off_kerbs(props, prop_types, F, W):
    """Le mobilier à cheval sur une bordure, poussé de quelques px sur son trottoir"""
    kinds = {prop_types.index(t) for t in FURNITURE if t in prop_types}
    x1, y1 = F.x0 + (F.nx - 2) * STEP, F.y0 + (F.ny - 2) * STEP
    for n, p in enumerate(props):
        if p[0] not in kinds or not (F.x0 < p[1] < x1 and F.y0 < p[2] < y1):
            continue
        x, y = float(p[1]), float(p[2])
        d = F.at(W, [x, x + 1, x], [y, y, y + 1])
        if abs(d[0]) < KERB_CLEAR:
            gx, gy = d[1] - d[0], d[2] - d[0]
            length = max(math.hypot(gx, gy), 0.3)
            push = (d[0] + KERB_CLEAR + 2) / length
            props[n] = type(p)((p[0], round(x - gx / length * push),
                                round(y - gy / length * push),
                                *p[3:]))


def size_furniture(props, prop_types, F, lines):
    """Les réverbères et les feux de la ville à l'échelle de l'île (street_kit.py) : un
    réverbère plus haut au bord d'un boulevard"""
    lamp, signal = prop_types.index("lamppost"), prop_types.index("trafficlight")
    avenue = cKDTree(np.vstack([dense for dense, _, _ in lines]))
    x1, y1 = F.x0 + F.nx * STEP, F.y0 + F.ny * STEP
    for n, p in enumerate(props):
        if p[0] not in (lamp, signal) or not (F.x0 < p[1] < x1 and F.y0 < p[2] < y1):
            continue
        near = avenue.query((p[1], p[2]))[0] < kit.AVENUE_HALF + kit.AVENUE_WALK + 4
        size = kit.SIGNAL if p[0] == signal else \
            kit.LAMP_AVENUE if near else kit.LAMP_STREET
        props[n] = type(p)((*p[:3], size, *p[4:]))


def raster(polys, x0, y0, step, nx, ny):
    """Les polygones en masque (les plus grands d'abord : une île dans un trou)"""
    image = Image.new("1", (nx, ny), 0)
    draw = ImageDraw.Draw(image)
    for rings in sorted(polys, key=lambda r: -np.ptp(r[0][:, 0]) * np.ptp(r[0][:, 1])):
        for n, ring in enumerate(rings):
            draw.polygon([(float((x - x0) / step), float((y - y0) / step))
                          for x, y in ring], fill=int(n == 0))
    return np.array(image)


# ---- Les lignes ----

def street_lines(marks, plan, h, v, runs, W, drops):
    """La grille : les tirets des rues, les passages piétons des carrefours choisis
    (city_streets.py `zebras`), leurs lignes d'arrêt ; rien dans une ruelle"""
    lot = plan["lot"]
    skip = {}
    reach = kit.STREET_WALK + 1 + kit.ZEBRA_LEN / 2
    for k, m in sorted(plan["zebras"]):
        x, y = (k + plan["k0"]) * lot, (m + plan["m0"]) * lot
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            horizontal = dy == 0
            line = m + plan["m0"] if horizontal else k + plan["k0"]
            if line_kind(horizontal, line) == "alley":
                continue
            half = kit.STREET_HALF
            cx, cy = x + dx * reach, y + dy * reach
            # (la chaussée d'une rue seule : ni carrefour, ni boulevard, ni bout)
            t = np.array([-9, 0, 9, 20.0])
            depth = marks.F.at(marks.A, cx + dx * t, cy + dy * t)
            if np.abs(depth + half).max() > 1.2:
                continue
            marks.zebra(cx, cy, dx, dy, half, W, drops)
            # (la ligne d'arrêt sur la voie qui vient vers le carrefour, à droite)
            back = kit.ZEBRA_LEN / 2 + kit.STOP_BACK
            rx, ry = dy, -dx
            marks.add(cx + dx * back + rx * half / 2, cy + dy * back + ry * half / 2,
                      90 if horizontal else 0, half - 3, kit.STOP_WIDTH)
            skip[(horizontal, line * lot, round((x if horizontal else y) / lot),
                  dx + dy)] = True
    length, period = kit.DASH
    for horizontal, c, lo, hi, half in runs:
        if half == kit.ALLEY_HALF:
            # (une ruelle : son caniveau au milieu)
            for s in np.arange(lo + 8, hi, 16):
                x, y = (s, c) if horizontal else (c, s)
                if abs(marks.depth(x, y) + half) < 1.0:
                    marks.add(x, y, 0 if horizontal else 90, 16, 2.4, DRAIN)
            continue
        for s in np.arange(math.floor(lo / period) * period + period / 2, hi, period):
            n = round(s / lot)
            away = abs(s - n * lot)
            if skip.get((horizontal, c, n, 1 if s > n * lot else -1)) and \
                    away < reach + kit.ZEBRA_LEN / 2 + kit.STOP_BACK + 10:
                continue
            x, y = (s, c) if horizontal else (c, s)
            e = length / 2
            depth = marks.F.at(marks.A, [x - e * horizontal, x, x + e * horizontal],
                               [y - e * (not horizontal), y, y + e * (not horizontal)])
            if np.abs(depth + half).max() < 1.0:
                marks.add(x, y, 0 if horizontal else 90, length, kit.LINE_WIDTH)


def avenue_lines(marks, dense, half, spans, W, drops):
    """Un boulevard : ses longs tirets au milieu, ses lignes de rive, des passages
    piétons avant ses carrefours"""
    x, y, t, ux, uy = along(dense, 4.0)
    centre = marks.F.at(marks.A, x, y)
    town = np.zeros(len(t), bool)
    for a, b in spans:
        town |= (t >= a + 8) & (t <= b - 8)
    plain = (np.abs(centre + half) < 1.0) & town
    # (les passages piétons : BEFORE_CROSSING px avant un carrefour)
    zebra = np.zeros(len(t), bool)
    last = -np.inf
    starts = np.nonzero(plain[:-1] & ~plain[1:])[0]
    for n in starts:
        k = n - int(BEFORE_CROSSING / 4)
        if k < 6 or t[k] - last < AVENUE_ZEBRAS or not plain[k - 5:n].all():
            continue
        sides = [marks.F.at(W, [x[k] + s * uy[k] * (half + 7)],
                            [y[k] - s * ux[k] * (half + 7)])[0] < -1 for s in (-1, 1)]
        if not all(sides):
            continue
        marks.zebra(float(x[k]), float(y[k]), float(ux[k]), float(uy[k]), half, W, drops)
        zebra |= np.abs(t - t[k]) < kit.ZEBRA_LEN / 2 + 8
        last = t[k]
    free = plain & ~zebra
    length, period = kit.AVENUE_DASH
    for s in np.arange(period / 2, t[-1], period):
        k = int(round(s / 4))
        r = int(length / 8) + 1
        if k - r < 0 or k + r >= len(t) or not free[k - r:k + r + 1].all():
            continue
        marks.add(float(x[k]), float(y[k]), math.degrees(math.atan2(uy[k], ux[k])),
                  length, kit.LINE_WIDTH + 0.4)
    # (les lignes de rive : un morceau tous les 16 px, là où la bordure les suit)
    off = half - kit.EDGE_IN
    for side in (-1, 1):
        ex, ey = x + side * uy * off, y - side * ux * off
        depth = marks.F.at(marks.A, ex, ey)
        good = (np.abs(depth + kit.EDGE_IN) < 0.5) & free
        for k in range(2, len(t) - 2, 4):
            if good[k - 2:k + 3].all():
                dx, dy = ex[k + 2] - ex[k - 2], ey[k + 2] - ey[k - 2]
                marks.add(float(ex[k]), float(ey[k]), math.degrees(math.atan2(dy, dx)),
                          math.hypot(dx, dy) + 0.3, kit.EDGE_WIDTH, check=0.5)


def quarter_lines(marks, module, W, drops):
    """Un quartier : New York ses doubles lignes jaunes et ses voies blanches, Paris ses
    tirets blancs ; les passages piétons de leurs carrefours"""
    q, half = module.Q, module.HALF
    newyork = module is retro_city
    sx, sy = q.P(*q.start)
    zebra_at = half + 6 + kit.ZEBRA_LEN / 2

    def crossings(sense, c, a, b):
        for kind, c2, a2, b2 in module.STREETS:
            if kind != sense and a - 1 <= c2 <= b + 1 and a2 - 1 <= c <= b2 + 1:
                yield c2

    for sense, c, a, b in module.STREETS:
        dx, dy = (1, 0) if sense == "h" else (0, 1)

        def point(s, off=0.0):
            return (q.x0 + s, q.y0 + c + off) if sense == "h" else \
                (q.x0 + c + off, q.y0 + s)

        taken = []
        for c2 in crossings(sense, c, a, b):
            taken.append((c2 - half - 2, c2 + half + 2))
            for side in (-1, 1):
                s = c2 + side * zebra_at
                x, y = point(s)
                t = np.array([-9, 0, 9.0])
                if np.abs(marks.F.at(marks.A, x + dx * t, y + dy * t) + half).max() > 1.5 \
                        or math.hypot(x - sx, y - sy) < 130 or \
                        module.closed(x - q.x0, y - q.y0):
                    continue
                marks.zebra(x, y, dx, dy, half, W, drops)
                taken.append((s - kit.ZEBRA_LEN / 2 - 5, s + kit.ZEBRA_LEN / 2 + 5))
        offs = [(-1.6, YELLOW, 24.0, 24.0), (1.6, YELLOW, 24.0, 24.0),
                (-half / 2, WHITE, 12.0, 24.0), (half / 2, WHITE, 12.0, 24.0)] \
            if newyork else [(0.0, WHITE, *kit.DASH)]
        for off, color, length, period in offs:
            for s in np.arange(a + period / 2, b, period):
                if any(lo < s + length / 2 and s - length / 2 < hi for lo, hi in taken):
                    continue
                x, y = point(s, off)
                if math.hypot(x - sx, y - sy) < 110 or module.closed(x - q.x0, y - q.y0):
                    continue
                u = np.array([-length / 2, 0, length / 2])
                if np.abs(marks.F.at(marks.A, x + dx * u, y + dy * u) +
                          half - abs(off)).max() < 1.2:
                    marks.add(x, y, 0 if sense == "h" else 90, length,
                              1.1 if color == YELLOW else kit.LINE_WIDTH, color)


def setts(marks, module):
    """Les chaussées en pavés de Paris : un rang tous les SETT px, ses joints décalés"""
    q, half = module.Q, module.HALF
    size, width = kit.SETT, 0.9

    def bare(u, v):
        return any(u0 - 2 <= u <= u1 + 2 and v0 - 2 <= v <= v1 + 2
                   for u0, v0, u1, v1 in module.BARE)

    for sense, c, a, b in module.STREETS:
        # (un seul sens de pose par carrefour : l'avenue de l'ouest, la place)
        if c != (module.RESTO_V if sense == "h" else module.W_U):
            continue
        for n, s in enumerate(np.arange(a - half + size, b + half, size)):
            u, v = (s, c) if sense == "h" else (c, s)
            if not module.paved_street(u, v) or bare(u, v):
                continue
            across, ahead = (90, 0) if sense == "h" else (0, 90)
            marks.add(q.x0 + u, q.y0 + v, across, 2 * half - 5, width, JOINT)
            for t in np.arange(-half + size * (0.5 + n % 2 / 2), half - 4, size * 1.5):
                du, dv = (size / 2, t) if sense == "h" else (t, size / 2)
                if not bare(u + du, v + dv):
                    marks.add(q.x0 + u + du, q.y0 + v + dv, ahead, size, width, JOINT)


def kerb_marks(marks):
    """Les vibreurs rouges et blancs de la déviation de Retro City : des blocs nets, en
    travers du bord, bout à bout dans les virages"""
    q = retro_city.Q
    for u, v, (dx, dy), long, red in retro_city.kerbs():
        marks.add(q.x0 + u, q.y0 + v, math.degrees(math.atan2(dy, dx)), long + 0.4,
                  retro_city.KERB_WIDE, KERB if red else WHITE, check=None)


def start_lines(marks, q):
    """La ligne de départ à damier et les huit cases de la grille"""
    lx, ly = cq.start_line(q)
    d, n = q.heading, cq.left(q)
    angle = math.degrees(math.atan2(n[1], n[0]))
    size = 4.0
    count = int((q.half - 2) // size)
    # (un fond noir, les cases blanches par-dessus)
    marks.add(lx, ly, angle, 2 * count * size, 2 * size, DARK, check=None)
    for row in range(2):
        for k in range(-count, count):
            if (k + row) % 2:
                continue
            s, a = (k + 0.5) * size, (row - 0.5) * size
            marks.add(lx + n[0] * s + d[0] * a, ly + n[1] * s + d[1] * a, angle, size,
                      size, check=None)
    ahead = math.degrees(math.atan2(d[1], d[0]))
    for x, y in cq.grid_places(q):
        marks.add(x + d[0] * 9, y + d[1] * 9, angle, 22, 2, check=None)
        for side in (-10, 10):
            marks.add(x + n[0] * side, y + n[1] * side, ahead, 20, 2, check=None)


# ---- Le décalque ----

def finish_decal(fin, F, A, P, alley, blocks, courts, lawns, style_at):
    """Le décalque des rues fini : des aplats (la chaussée sous les bordures, le dessus
    des trottoirs, les cours), ce qu'il portait d'autre gardé (les parcs, les quais)"""
    from scipy.ndimage import map_coordinates
    done = []
    for img, x0, y0, size in fin.get("street_decals", []):
        rgba = np.array(img.convert("RGBA"))
        n = rgba.shape[0]
        texel = size / n
        c = (np.arange(n) + 0.5) * texel
        at = np.meshgrid((y0 + c - F.y0) / STEP, (x0 + c - F.x0) / STEP, indexing="ij")
        road = map_coordinates(P, at, order=1, mode="constant", cval=FAR)
        lane = map_coordinates(A, at, order=1, mode="constant", cval=FAR)
        small = map_coordinates(alley, at, order=1, mode="constant", cval=FAR)
        old = rgba[..., 3] > 0
        X, Y = np.meshgrid(x0 + c, y0 + c)
        boxed = np.zeros(old.shape, bool)
        for m in (retro_city, visite_urbaine):
            boxed |= cq.distance_to_box(m.Q, X, Y) <= 0
        # (hors des quartiers, qui ont le leur ; le trottoir par ses polygones)
        colors = np.zeros((n, n, 3), np.uint8)
        paint = Image.new("L", (n, n), 0)
        draw = ImageDraw.Draw(paint)
        for polys, base in ((blocks, 1),
                            ([c for c, g in zip(courts, lawns) if not g], 11),
                            ([c for c, g in zip(courts, lawns) if g], 21)):
            for rings in sorted(polys, key=lambda r: -np.ptp(r[0][:, 0]) *
                                np.ptp(r[0][:, 1])):
                lo, hi = rings[0].min(0), rings[0].max(0)
                value = base + style_at(*((lo + hi) / 2))
                for k, ring in enumerate(rings):
                    draw.polygon([(float((x - x0) / texel - 0.5),
                                   float((y - y0) / texel - 0.5)) for x, y in ring],
                                 fill=value if k == 0 else 0)
        kind = np.array(paint)
        for s, name in enumerate(kit.STYLE_NAMES):
            slabs = kit.STYLES[name]["slabs"]
            colors[kind == 1 + s] = np.mean(slabs, axis=0).round()
            colors[kind == 11 + s] = kit.STYLES[name]["court"]
            colors[kind == 21 + s] = kit.LAWN
        # (à DECAL_IN px de la chaussée : son flou ne déborde pas de la bordure)
        walk = (kind > 0) & ~boxed & (lane > DECAL_IN)
        # (la chaussée : jusque sous la bordure ; la couleur du ruban gardée où un
        # boulevard finit, city_streets.py TOWN_BLEND)
        street = (road < DECAL_IN) & (lane <= DECAL_IN) & ~walk & ~boxed
        kept = street & old & (road < -8) & \
            (np.abs(rgba[..., :3].astype(int) - kit.ASPHALT).max(-1) > 3) & \
            (rgba[..., :3].astype(int).max(-1) < 125)
        rgba[street & ~kept, :3] = kit.ASPHALT
        rgba[street & (small < 1), :3] = kit.ALLEY
        rgba[street, 3] = 255
        for mask, _, _, _ in fin.get("promenade_paint", [])[len(done):len(done) + 1]:
            rgba[mask & ~street, :3] = kit.COPING
        rgba[walk, :3] = colors[walk]
        rgba[walk, 3] = 255
        done.append((Image.fromarray(rgba), x0, y0, size))
    fin["street_decals"] = done


def write(data, out_dir):
    city_traffic.write(data.pop("traffic"), out_dir)
    path = os.path.join(out_dir, "streets.json")
    with open(path, "w") as f:
        json.dump(data, f, separators=(",", ":"))
    print("streets.json: %d Ko" % (os.path.getsize(path) // 1024))
