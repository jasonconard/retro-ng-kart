"""
Retro City (« Retro City », id `city`) : le quartier à la NEW YORK de la ville et son
circuit INTÉGRÉ À L'ÎLE (chantier 4.8, cadrage du joueur du 2026-12-22 ; ce qu'il a en
commun avec la Visite Urbaine : city_quarters.py). Il remplace la carte à part du même
nom (ses records et sa coupe gardent l'id).

- **Le domaine** (`BOX`, 1 400 x 1 200 px) dans la ville au sud du carrefour, à
  l'ouest de la route de l'usine (route 2) : son sol en plan incliné (la pente douce de
  la ville vers la baie), entièrement redessiné.
- **Le parc central** (`PARK`, 572 x 712 px) : pelouses, allées, le grand lac grillagé
  (le Reservoir), le kiosque à musique, la fontaine, des arbres, des bancs, des
  lampadaires ; sa grille de fer sur un muret tout autour (`RAIL`), ouverte aux
  allées.
- **Les avenues** en grille autour de lui (80 px de chaussée, trottoirs de 14 px) et
  leurs GRANDS IMMEUBLES sur les blocs du pourtour (`TOWERS` : tours Art déco à
  retraits, tours de verre, immeubles de brique à châteaux d'eau, tours de pierre
  calcaire, rangées de brownstones ; 50 à 255 px de haut, fenêtres allumées la nuit,
  enseignes et panneaux lumineux), des bouches de métro, des feux, du mobilier.
- **Les barrières** réalistes : la grille du parc le long de la piste, des plots
  devant les passages entre les tours, des barrières de chantier rayées qui ferment
  les rues hors du tracé, des séparateurs de béton le long des travaux de Central Park
  West (la déviation par le parc).
- **Le tracé** (`TRACK`, ~3 600 px, demi-largeur 40) : départ vers l'ouest dans la rue
  du nord (tribunes au bord du parc), Central Park West vers le sud et sa DÉVIATION
  dans le parc (travaux sur l'avenue), Central Park South vers l'est, Madison Avenue
  vers le nord, la transversale vers l'ouest, la 5e Avenue vers le nord le long du
  parc, retour dans la rue du nord.
- **L'allée** depuis la route 2 entre par l'est dans la rue du nord (son bout est :
  l'entrée, hors du tracé).

Tout est fait EN DERNIER de l'export (`build`) : rien d'autre ne bouge que le domaine
et son allée. Le site de la course est mis sur sa ligne de départ (`site`) dans
island.json seulement (SITES garde l'ancien point : les routes et les plateaux ne
bougent pas ; les panneaux visent l'allée).

Ses nombres au hasard : SEED + 10200.

usage : .venv/bin/python tools/hub/retro_city.py [dossier de l'île] [--view out.png]
"""

import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import city_quarters as cq  # noqa: E402
import street_kit as kit  # noqa: E402

SEED = 1987 + 10200
ID = "city"
NAME = "Retro City"

#: Le domaine (px de carte : x0, y0, x1, y1)
BOX = (2450.0, 12250.0, 3850.0, 13450.0)
W, H = BOX[2] - BOX[0], BOX[3] - BOX[1]
#: La demi-largeur des avenues du tracé (px) et leurs trottoirs (px) ; les rues hors
#: du tracé
HALF = 40.0
SIDEWALK = 14.0
STREET_HALF = 26.0
#: Les axes des avenues (u ou v, px du domaine) : la rue du nord, Central Park West,
#: Central Park South, la 5e Avenue, Madison Avenue, la transversale
N_V, CPW_U, CPS_V, FIFTH_U, MADISON_U, CROSS_V = 190.0, 330.0, 1010.0, 1010.0, \
    1230.0, 600.0
#: Le parc (u0, v0, u1, v1 : entre les trottoirs des avenues)
PARK = (CPW_U + HALF + SIDEWALK, N_V + HALF + SIDEWALK, FIFTH_U - HALF - SIDEWALK,
        CPS_V - HALF - SIDEWALK)
#: La déviation dans le parc (les travaux de Central Park West entre DETOUR_V0 et
#: DETOUR_V1) : son axe au plus loin dans le parc (u)
DETOUR_V0, DETOUR_V1, DETOUR_U = 430.0, 820.0, 560.0
#: Le lac (le Reservoir : u, v du milieu, demi-axes), sa grille
LAKE = (760.0, 470.0, 130.0, 150.0)

#: Les rues : (sens, axe, de, à) (px du domaine), HALF de part et d'autre
STREETS = [("h", N_V, CPW_U, W), ("v", CPW_U, N_V, CPS_V), ("h", CPS_V, CPW_U, MADISON_U),
           ("v", FIFTH_U, N_V, CPS_V), ("v", MADISON_U, N_V, CPS_V),
           ("h", CROSS_V, FIFTH_U, MADISON_U)]
#: Sans trottoir en relief (city_sidewalks.py) : le parc
BARE = [PARK]


def closed(u, v):
    """Les travaux de Central Park West : aucune ligne peinte"""
    return abs(u - CPW_U) <= HALF + 20 and DETOUR_V0 - 60 < v < DETOUR_V1 + 60


QUARTER = cq.Quarter(
    ID, NAME, BOX,
    track=[(780, N_V),
           (CPW_U, N_V, 60),
           (CPW_U, DETOUR_V0 - 40, 60),
           (DETOUR_U, DETOUR_V0 + 50, 80),
           (DETOUR_U, DETOUR_V1 - 50, 80),
           (CPW_U, DETOUR_V1 + 30, 60),
           (CPW_U, CPS_V, 60),
           (MADISON_U, CPS_V, 60),
           (MADISON_U, CROSS_V, 60),
           (FIFTH_U, CROSS_V, 60),
           (FIFTH_U, N_V, 60),
           (780, N_V)],
    half=HALF, start=(780, N_V), heading=(-1, 0),
    entry=(W, N_V), inside=(W - 60, N_V),
    marks=(0.08, 0.2, 0.32, 0.44, 0.56, 0.68, 0.8, 0.92))
Q = QUARTER
#: Les points de passage jusqu'aux immeubles : les trottoirs sont roulables
Q.past = 60.0
#: L'allée : de la route de l'usine (au sud-est du carrefour) vers l'ouest, le long
#: de la rue de la ville à la hauteur de la rue du nord, jusque dans le domaine (px
#: de carte : ses rues la rejoignent, cq.way_line)
Q.way = [(4083.0, Q.y0 + N_V), (Q.x0 + W + 120, Q.y0 + N_V), Q.P(W - 60, N_V)]


def track_line():
    return cq.track_line(Q)


def length(pts):
    return cq.length(pts)


def site():
    return cq.site(Q)


# ---- Les pièces (`villeprop`, hub-props.ts VILLE : une variante chacune) ----

DECO, GLASS, BRICK, LIME, BROWN, RAIL, BOLLARDS, WORKS = 1, 2, 4, 8, 16, 32, 64, 128
JERSEY, SUBWAY, BILLBOARD, TAXI, LAMP, KIOSK = 256, 512, 1024, 2048, 4096, 8192
#: Les empreintes des immeubles (demi-côtés, unités de modèle à l'échelle 100 :
#: hub-props.ts VILLE ; island.ts SOLID_VARIANTS)
FOOT = {DECO: (34, 34), GLASS: (34, 26), BRICK: (34, 34), LIME: (30, 30),
        BROWN: (34, 22)}
#: Une section de la grille du parc (px : 20 unités à l'échelle 100), d'une barrière
#: de chantier, d'un séparateur de béton
RAIL_PX = 30.0
WORKS_PX = 21.0
JERSEY_PX = 24.0


def towers():
    """Les immeubles du pourtour : (variante, u, v, l'avant de leur façade vers
    l'avenue (dx, dy))"""
    out = []
    south, north, east, west = (0, 1), (0, -1), (1, 0), (-1, 0)
    # (la rangée du nord, face au sud sur la rue du nord ; brique et brownstones au
    # bout ouest et à l'entrée, les plus hautes face au parc)
    for k, u in enumerate(np.arange(60, W - 40, 118)):
        park = PARK[0] - 40 < u < PARK[2] + 40
        kind = (DECO, GLASS, LIME)[k % 3] if park else (BRICK, BROWN)[k % 2]
        out.append((kind, u, 84, south))
    # (la rangée du sud, face au nord sur Central Park South : les tours de prestige)
    for k, u in enumerate(np.arange(60, W - 40, 118)):
        kind = (GLASS, DECO, LIME, DECO, GLASS)[k % 5] if CPW_U - 60 < u < \
            MADISON_U + 60 else (BRICK, BROWN)[k % 2]
        out.append((kind, u, H - 84, north))
    # (les deux colonnes de l'ouest : la première face à Central Park West, la
    # seconde derrière, face à l'ouest, plus basse ; la colonne de l'est face à
    # Madison Avenue)
    for k, v in enumerate(np.arange(300, 950, 120)):
        out.append(((LIME, DECO, GLASS, LIME, DECO, GLASS)[k % 6],
                    CPW_U - HALF - SIDEWALK - 52, v, east))
        out.append(((BRICK, BROWN)[k % 2], 62, v, west))
        out.append(((GLASS, BRICK, DECO, LIME, BRICK, GLASS)[k % 6],
                    MADISON_U + HALF + SIDEWALK + 52, v, west))
    # (les deux blocs entre la 5e Avenue et Madison Avenue, de part et d'autre de la
    # transversale : face au parc)
    mid = (FIFTH_U + MADISON_U) / 2
    for v, kind in ((PARK[1] + 56, BRICK), (CROSS_V - HALF - SIDEWALK - 42, GLASS),
                    (CROSS_V + HALF + SIDEWALK + 53, DECO), (CPS_V - HALF - 66, LIME)):
        out.append((kind, mid, v, west))
    return out


#: Un vibreur de la déviation : la longueur d'un bloc, sa largeur (px)
KERB_BLOCK, KERB_WIDE = 8.0, 5.5


def detour_side(side, out):
    """Le bord de la déviation à `out` px de son axe (side 1 : à droite de la course, 0
    au milieu) : ses points (u, v) tous les pixels, le long du bord lui-même"""
    from scipy.ndimage import gaussian_filter1d
    line = np.asarray(cq.track_line(Q), float) - [Q.x0, Q.y0]
    s = cq.along(line)
    at = np.arange(0, s[-1], 1.0)
    line = np.stack([np.interp(at, s, line[:, k]) for k in (0, 1)], 1)
    keep = (line[:, 1] > DETOUR_V0 - 90) & (line[:, 1] < DETOUR_V1 + 90) & \
        (line[:, 0] < DETOUR_U + HALF)
    line = line[keep]
    line = np.stack([gaussian_filter1d(line[:, k], 6, mode="nearest")
                     for k in (0, 1)], 1)
    d = np.gradient(line, axis=0)
    d /= np.hypot(*d.T)[:, None]
    edge = line + np.stack([-d[:, 1], d[:, 0]], 1) * side * out
    s = cq.along(edge)
    at = np.arange(0, s[-1], 1.0)
    return np.stack([np.interp(at, s, edge[:, k]) for k in (0, 1)], 1)


def runs_of(edge, keep, size):
    """`edge` (un point par px) coupé là où `keep` est faux, puis en morceaux égaux
    d'environ `size` px, bout à bout : (u, v du milieu, direction, longueur)"""
    out = []
    on = np.flatnonzero(keep)
    for part in np.split(on, np.flatnonzero(np.diff(on) > 1) + 1):
        if len(part) < size:
            continue
        run = edge[part]
        n = max(1, int(round((len(run) - 1) / size)))
        ends = run[np.round(np.linspace(0, len(run) - 1, n + 1)).astype(int)]
        for a, b in zip(ends[:-1], ends[1:]):
            d = b - a
            out.append((*((a + b) / 2), tuple(d / np.hypot(*d)), float(np.hypot(*d))))
    return out


def detour_edge(step):
    """Le bord intérieur de la déviation dans le parc (u, v, direction, longueur) : le
    côté droit de la course, entre elle et Central Park West fermé (des séparateurs de
    béton bout à bout, dans les virages aussi)"""
    edge = detour_side(1, HALF + 5)
    v = edge[:, 1]
    keep = (edge[:, 0] >= CPW_U + HALF + SIDEWALK) & (v > DETOUR_V0) & (v < DETOUR_V1)
    return runs_of(edge, keep, step)


def kerbs():
    """Les vibreurs des deux bords de la déviation : (u, v, direction, longueur, rouge),
    hors de la chaussée des avenues"""
    out = []
    for side in (-1, 1):
        edge = detour_side(side, HALF + 1.5 - KERB_WIDE / 2)
        blocks = runs_of(edge, edge[:, 0] > CPW_U + HALF + SIDEWALK, KERB_BLOCK)
        out += [(*b, k % 2 == 0) for k, b in enumerate(blocks)]
    return out


#: Les virages des avenues : (u, v du coin, d'où l'on vient, vers où l'on part, la
#: distance des panneaux au coin : sur le trottoir d'en face, derrière une rue fermée)
BENDS = [(CPW_U, N_V, (-1, 0), (0, 1), HALF + 12),
         (CPW_U, DETOUR_V0 - 40, (0, 1), (1, 0), HALF + 40),
         (CPW_U, DETOUR_V1 + 30, (-1, 0), (0, 1), HALF + 12),
         (CPW_U, CPS_V, (0, 1), (1, 0), HALF + 12),
         (MADISON_U, CPS_V, (1, 0), (0, -1), HALF + 12),
         (MADISON_U, CROSS_V, (0, -1), (-1, 0), HALF + 13),
         (FIFTH_U, CROSS_V, (-1, 0), (0, -1), HALF + 7),
         (FIFTH_U, N_V, (0, -1), (-1, 0), HALF + 12)]
#: Les panneaux de flèches (night_marks.py, `raceedge`) : leur échelle, leur
#: demi-écart ; ce qui leur laisse la place (px)
BOARD_SCALE, BOARD_APART, BOARD_ROOM = 150, 23.0, 24.0
ARROW_LEFT, ARROW_RIGHT = 4, 8


def boards():
    """Deux panneaux de flèches au bout de chaque ligne droite, face à la course (u, v,
    vers où ils regardent, variante) ; dans le parc, au dehors des deux virages ; de part
    et d'autre de l'entrée du quartier, en face du dernier virage"""
    out = []
    for u, v, (du, dv), (eu, ev), ahead in BENDS:
        turn = ARROW_RIGHT if du * ev - dv * eu > 0 else ARROW_LEFT
        for side in (-1, 1):
            out.append((u + du * ahead - dv * side * BOARD_APART,
                        v + dv * ahead + du * side * BOARD_APART, (-du, -dv), turn))
    edge = detour_side(-1, HALF + 11)
    for v in (DETOUR_V0 + 50, DETOUR_V1 - 50):
        apex = int(np.argmin(np.hypot(edge[:, 0] - DETOUR_U - HALF, edge[:, 1] - v)))
        for k in (apex - 44, apex + 14):
            d = edge[k + 1] - edge[k - 1]
            d /= np.hypot(*d)
            # (au dehors, à gauche de la course : tournés vers elle et vers qui arrive)
            out.append((*edge[k], (-d[0] * 0.75 - d[1] * 0.65,
                                   -d[1] * 0.75 + d[0] * 0.65), ARROW_RIGHT))
    for side in (-1, 1):
        out.append((FIFTH_U + HALF + 26, N_V + side * (HALF + 2), (-0.6, 0.8),
                    ARROW_LEFT))
    return out


#: Les bouts de rue fermés aux deux bouches (closures) : (axe u, de v, à v) ; la
#: circulation n'y passe pas (city_traffic.py)
SHUT = [(FIFTH_U, CROSS_V, CPS_V), (MADISON_U, N_V, CROSS_V)]


def street_lamps():
    """Les lampadaires des rues (u, v, rotation), le bras au-dessus de la chaussée (il
    regarde le nord à 0, l'ouest à 90) : au dehors des avenues, des deux côtés de la rue
    transversale, au dehors de la déviation du parc"""
    out = [(u, N_V - HALF - 7, 180) for u in np.arange(CPW_U + 60, W - 20, 90)]
    out += [(u, CPS_V + HALF + 7, 0) for u in np.arange(CPW_U + 60, MADISON_U - 40, 90)]
    for v in np.arange(N_V + 90, CPS_V - 40, 90):
        out += [(CPW_U - HALF - 7, v, 270), (MADISON_U + HALF + 7, v, 90),
                (FIFTH_U + HALF + 7, v, 90)]
    middle = (FIFTH_U + MADISON_U) / 2
    out += [(middle, CROSS_V - HALF - 7, 180), (middle, CROSS_V + HALF + 7, 0)]
    edge = detour_side(-1, HALF + 9)
    signs = np.array([b[:2] for b in boards()], float)
    for k in range(30, len(edge) - 30, 78):
        # (jamais devant un panneau de flèches : un peu plus loin)
        at = next((k + shift for shift in (0, 14, -14, 28, -28)
                   if 1 <= k + shift < len(edge) - 1 and
                   np.hypot(*(signs - edge[k + shift]).T).min() > 32), None)
        if at is None or edge[at][0] < CPW_U + HALF + SIDEWALK + 6:
            continue
        du, dv = edge[at + 1] - edge[at - 1]
        # (le bras vers la piste, à droite de la course)
        out.append((*edge[at], math.degrees(math.atan2(dv, -du)) % 360))
    return out


def closures():
    """Les rues hors du tracé fermées à leur bouche, d'un trottoir à l'autre, au ras de la
    course (u du milieu, v, demi-largeur) : la 5e Avenue entre la transversale et
    Central Park South, Madison Avenue entre la transversale et la rue du nord, Central
    Park West aux deux bouts de ses travaux"""
    mouth = HALF + 5
    return [(FIFTH_U, CROSS_V + mouth, HALF), (FIFTH_U, CPS_V - mouth, HALF),
            (MADISON_U, CROSS_V - mouth, HALF), (MADISON_U, N_V + mouth, HALF),
            (CPW_U + SIDEWALK / 2, DETOUR_V0 + 32, HALF + SIDEWALK / 2),
            (CPW_U + SIDEWALK / 2, DETOUR_V1 - 34, HALF + SIDEWALK / 2)]


def pieces(prop_types, rng):
    """Les pièces du domaine : immeubles, parc, barrières, mobilier, tribunes"""
    p = cq.Pieces(Q, prop_types)
    for kind, u, v, front in towers():
        p.add("villeprop", kind, u, v, 100, front)
    # --- La grille du parc, fermée le long de ses quatre côtés (la piste les longe :
    # pas d'entrée), ouverte à la déviation
    u0, v0, u1, v1 = PARK
    gaps_w = [(DETOUR_V0 - 50, DETOUR_V1 + 50)]

    def rail_line(a, b, fixed, along_u, gaps):
        n = int(round((b - a) / RAIL_PX))
        for k in range(n):
            c = a + (k + 0.5) * (b - a) / n
            if any(g0 < c < g1 for g0, g1 in gaps):
                continue
            scale = 100 * (b - a) / n / RAIL_PX
            if along_u:
                p.add("villeprop", RAIL, c, fixed, scale, 0)
            else:
                p.add("villeprop", RAIL, fixed, c, scale, 270)

    rail_line(u0 + 4, u1 - 4, v0 + 4, True, [])
    rail_line(u0 + 4, u1 - 4, v1 - 4, True, [])
    rail_line(v0 + 4, v1 - 4, u0 + 4, False, gaps_w)
    rail_line(v0 + 4, v1 - 4, u1 - 4, False, [])
    # (la grille du lac)
    lu, lv, la, lb = LAKE
    n = 28
    for k in range(n):
        a0 = 2 * math.pi * k / n
        a1 = 2 * math.pi * (k + 1) / n
        x0_, y0_ = lu + math.cos(a0) * (la + 8), lv + math.sin(a0) * (lb + 8)
        x1_, y1_ = lu + math.cos(a1) * (la + 8), lv + math.sin(a1) * (lb + 8)
        seg = math.hypot(x1_ - x0_, y1_ - y0_)
        p.add("villeprop", RAIL, (x0_ + x1_) / 2, (y0_ + y1_) / 2,
              100 * seg / RAIL_PX, cq.turned(x1_ - x0_, y1_ - y0_))
    # (les séparateurs de béton au bord intérieur de la déviation : on ne coupe pas
    # par la pelouse)
    for u, v, d, long in detour_edge(JERSEY_PX):
        p.add("villeprop", JERSEY, u, v, 100 * (long + 0.6) / JERSEY_PX, cq.turned(*d))
    # --- Les arbres du parc (hors des allées, du lac, de la déviation) ; le kiosque,
    # la fontaine, des bancs et des lampadaires
    paths = park_paths()
    line = cq.track_line(Q) - [Q.x0, Q.y0]
    placed = []
    for _ in range(1200):
        u = rng.uniform(u0 + 14, u1 - 14)
        v = rng.uniform(v0 + 14, v1 - 14)
        if ((u - lu) / (la + 26)) ** 2 + ((v - lv) / (lb + 26)) ** 2 < 1:
            continue
        if _near_paths(paths, u, v, 20) or \
                (np.hypot(line[:, 0] - u, line[:, 1] - v) < HALF + 30).any():
            continue
        if DETOUR_V0 - 60 < v < DETOUR_V1 + 60 and u < DETOUR_U:
            continue
        if any(math.hypot(u - a, v - b) < 30 for a, b in placed):
            continue
        if math.hypot(u - BANDSTAND[0], v - BANDSTAND[1]) < 60 or \
                math.hypot(u - FOUNTAIN[0], v - FOUNTAIN[1]) < 70:
            continue
        placed.append((u, v))
        if len(placed) >= 110:
            break
    for u, v in placed:
        kind = ("oak", "oak", "birch", "pine")[int(rng.integers(4))]
        p.add(kind, None, u, v, rng.uniform(95, 125), rng.uniform(0, 360))
    p.add("tourplace", 4, BANDSTAND[0], BANDSTAND[1], 100, 0)
    p.add("tourplace", 2, FOUNTAIN[0], FOUNTAIN[1], 120, 0)
    for k in range(6):
        a = 2 * math.pi * k / 6 + 0.3
        bu, bv = FOUNTAIN[0] + math.cos(a) * 46, FOUNTAIN[1] + math.sin(a) * 46
        p.add("streetprop", 1, bu, bv, 110, (FOUNTAIN[0] - bu, FOUNTAIN[1] - bv))
    for u, v in LAMPS_PARK:
        p.add("villeprop", LAMP, u, v, 64, 0)
    # --- Les tribunes au bord du parc, face à la ligne de départ ; les drapeaux
    sx = Q.start[0]
    p.add("tinastand", 1, sx - 40, PARK[1] + 30, 100, 180)
    p.add("tinastand", 4, sx + 90, PARK[1] + 26, 80, 180)
    p.add("tinaprop", 4, sx - 4, N_V + HALF + 6, 100, 0)
    p.add("tinaprop", 4, sx - 4, N_V - HALF - 6, 100, 0)
    # --- Les barrières de chantier qui ferment les rues hors du tracé (closures), les
    # panneaux de flèches des virages
    for u, v, half in closures():
        n = int(round(2 * half / WORKS_PX))
        for k in range(n):
            p.add("villeprop", WORKS, u + ((k + 0.5) / n * 2 - 1) * half, v,
                  100 * 2 * half / n / WORKS_PX, 0)
    signs = boards()
    for u, v, front, variant in signs:
        p.add("raceedge", variant, u, v, BOARD_SCALE, front)
    # --- Les plots devant les passages entre les tours (le long du tracé) ; des
    # bouches de métro, des kiosques, des lampadaires et des feux aux carrefours
    for u in np.arange(CPW_U + 70, W - 40, 118):
        p.add("villeprop", BOLLARDS, u, N_V - HALF - SIDEWALK + 5, 100, 0)
    for u in np.arange(CPW_U + 70, MADISON_U - 40, 118):
        p.add("villeprop", BOLLARDS, u, CPS_V + HALF + SIDEWALK - 5, 100, 0)
    for v in np.arange(360, 900, 120):
        p.add("villeprop", BOLLARDS, CPW_U - HALF - SIDEWALK + 5, v, 100, 270)
        p.add("villeprop", BOLLARDS, MADISON_U + HALF + SIDEWALK - 5, v, 100, 270)
    for u, v, rot in ((CPW_U + 150, N_V + HALF + 7, 90),
                      (FIFTH_U - HALF - 8, CPS_V - HALF - 8, 180),
                      (MADISON_U - HALF - 8, CPS_V + HALF + 8, 0),
                      (CPW_U - HALF - 8, CPS_V + HALF + 8, 90)):
        p.add("villeprop", SUBWAY, u, v, 100, rot)
    for u, v in ((CPW_U - HALF - 8, 700), (900, CPS_V + HALF + 8)):
        p.add("villeprop", KIOSK, u, v, 100, 0)
    for u, v, rot in street_lamps():
        p.add("villeprop", LAMP, u, v, 100, rot)
    for u, v in ((CPW_U - HALF - 10, N_V - HALF - 10), (FIFTH_U + HALF + 10, N_V - HALF - 10),
                 (CPW_U - HALF - 10, CPS_V + HALF + 10),
                 (MADISON_U + HALF + 10, CPS_V + HALF + 10)):
        p.add("trafficlight", None, u, v, 100, 0)
    # --- Les panneaux lumineux sur les tours face au départ et à Central Park South ;
    # des taxis garés le long des trottoirs hors du tracé
    for u, v, front in ((532, 136, (0, 1)), (886, 136, (0, 1)), (650, H - 136, (0, -1)),
                        (1004, H - 136, (0, -1)), (CPW_U - HALF - SIDEWALK - 1, 660,
                                                   (1, 0))):
        p.add("villeprop", BILLBOARD, u, v, 100, front)
    for u, v, rot in ((MADISON_U + 18, 380, 0), (MADISON_U - 18, 470, 180),
                      (FIFTH_U + 18, 820, 0), (FIFTH_U - 18, 760, 180)):
        p.add("villeprop", TAXI, u, v, 100, rot)
    # (rien dans les panneaux : ni arbre, ni plot, ni lampadaire)
    thin = {prop_types.index(t) for t in ("oak", "birch", "pine", "trafficlight")}
    ville = prop_types.index("villeprop")

    def hides(piece):
        return (piece[0] in thin or piece[0] == ville and piece[5] in (BOLLARDS, LAMP)) \
            and any(math.hypot(piece[1] - Q.x0 - u, piece[2] - Q.y0 - v) < BOARD_ROOM
                    for u, v, _, _ in signs)

    return [piece for piece in p.out if not hides(piece)]


#: Le kiosque à musique et la fontaine dans le parc (u, v)
BANDSTAND = (560.0, 900.0)
FOUNTAIN = (780.0, 760.0)
#: Les lampadaires du parc, le long des allées
LAMPS_PARK = [(470, 300), (650, 300), (880, 640), (880, 880), (640, 880), (450, 940),
              (740, 660)]


def park_paths():
    """Les allées du parc (u, v) : le tour du lac, l'allée du nord au sud, celles des
    entrées"""
    lu, lv, la, lb = LAKE
    ring = [(lu + math.cos(a) * (la + 18), lv + math.sin(a) * (lb + 18))
            for a in np.linspace(0, 2 * math.pi, 33)]
    return ring


def _near_paths(paths, u, v, d):
    for (a, b), (c, e) in zip(paths[:-1], paths[1:]):
        if _seg_dist(u, v, a, b, c, e) < d:
            return True
    for (a, b), (c, e) in PATHS:
        if _seg_dist(u, v, a, b, c, e) < d:
            return True
    return False


#: Les allées droites du parc (des entrées au lac, à la fontaine, au kiosque)
PATHS = [((580, PARK[1]), (620, 300)), ((880, PARK[1]), (880, 330)),
         ((PARK[2], 440), (890, 440)), ((PARK[2], 740), (780, 760)),
         ((780, 760), (560, 900)), ((540, PARK[3]), (560, 900)),
         ((820, PARK[3]), (780, 760)), ((760, 620), (780, 760))]


def _seg_dist(px, py, ax, ay, bx, by):
    dx, dy = bx - ax, by - ay
    t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy or 1)))
    return math.hypot(px - ax - t * dx, py - ay - t * dy)


# ---- Le domaine sur l'île ----

def build(fin, hq, attrs, biomes, props, prop_types, names, roads, cell, height_unit,
          seed=SEED):
    """Le domaine, ses rues, son parc, ses immeubles sur l'île exportée (en dernier).
    Renvoie un dict : hq, attrs, biomes, props, ways, map, door, site, hidden"""
    from road_surface import even_roads
    h = hq * height_unit
    attrs = attrs.copy()
    biomes = biomes.copy()
    way, changed = cq.lay_floor(Q, h, attrs, biomes, cell, names, roads)
    cq.flag_track(Q, attrs, cell)
    cq.erase_streets(Q, fin)
    props, removed = cq.clear_props(Q, props, way, prop_types=prop_types)
    kept = len(props)
    even_roads(h, attrs, cell, [way.tolist()], [Q.way_half], ["road"], props, prop_types)
    rng = np.random.default_rng(seed + 1)
    props = props + cq.arch_clear(Q, pieces(prop_types, rng))
    fin["h"] = np.where(np.isfinite(h), fin["h"] + (h - hq * height_unit), fin["h"]) \
        if fin["h"].shape == h.shape else fin["h"]
    inside = cq.box_mask(Q, h.shape, cell) & (biomes == names.index("city"))
    fin["biome"] = np.where(inside, biomes, fin["biome"]).astype(fin["biome"].dtype)
    fin["attrs"] = attrs
    hq = np.round(h / height_unit).astype(np.int16)
    line = track_line()
    ways = [([[round(float(a), 1), round(float(b), 1)] for a, b in way], Q.way_half,
             "road")]
    print("retro city: domaine (%d, %d)-(%d, %d), sol %.1f px + %.3f u + %.3f v, %d "
          "décors retirés, tracé %.0f px, %d pièces" % (
              *BOX, *Q.plane, removed, cq.along(line)[-1], len(props) - kept))
    return {"hq": hq, "attrs": attrs, "biomes": biomes, "props": props, "ways": ways,
            "map": [[[round(float(a), 1), round(float(b), 1)] for a, b in line]],
            "door": ways[0][0], "site": site(), "changed": changed,
            "hidden": [start_straight()]}


def start_straight():
    """La ligne droite du départ dans la rue du nord (px de carte, un point tous les
    16 px) : une route large dont le ruban n'est pas dessiné (l'arche la prend)"""
    from decks import centre_line
    pts = centre_line([Q.P(FIFTH_U - 80, N_V), Q.P(CPW_U + 80, N_V)])
    return [[round(float(a), 1), round(float(b), 1)] for a, b in pts]


def way_line(roads):
    """L'allée (pour les panneaux, avant `build`)"""
    return cq.way_line(Q, roads)


# ---- Le sol peint (un décalque) ----

TEXELS = 768
TEXEL = 1.875
ASPHALT = kit.ASPHALT
LANE = kit.LINE
CONCRETE = kit.STYLES["newyork"]["slabs"][0]
LAWN = (86, 142, 62)
LAWN_STRIPE = (96, 152, 68)
PATH = (196, 188, 168)
PATH_EDGE = (160, 152, 132)
WATER = (52, 104, 150)
WATER_LIGHT = (84, 138, 180)
WATER_EDGE = (120, 116, 104)
WORKS_ORANGE = (226, 110, 40)
DETOUR = kit.ASPHALT
KERB_RED = (196, 40, 44)


def decals():
    """Le sol du domaine peint : un décalque (image RGBA, entrée)"""
    from PIL import Image
    from scipy.spatial import cKDTree
    X, Y, U, V, res, x0, y0 = cq.texel_grid(Q, TEXELS, 0, 1, TEXEL)

    def col(c):
        return np.array(c, np.float32)

    inside = (U >= 0) & (U <= W) & (V >= 0) & (V <= H)
    # (les aplats : le béton et la chaussée ; les trottoirs en relief, leurs dalles, les
    # lignes et les passages piétons : city_sidewalks.py)
    rgb = np.broadcast_to(col(CONCRETE), (res, res, 3)).copy()
    road = np.zeros((res, res), bool)
    for kind, c, a, b in STREETS:
        across, s = (V - c, U) if kind == "h" else (U - c, V)
        road |= (np.abs(across) <= HALF + 2) & (s >= a - HALF - 2) & (s <= b + HALF + 2)
    rgb = np.where(road[..., None], col(ASPHALT), rgb)
    # (le parc : la pelouse rayée, les allées, le lac)
    u0, v0, u1, v1 = PARK
    park = (U >= u0) & (U <= u1) & (V >= v0) & (V <= v1)
    stripe = np.mod(U + V * 0.3, 28) < 14
    rgb = np.where(park[..., None], np.where(stripe[..., None], col(LAWN_STRIPE),
                                             col(LAWN)), rgb)
    pts = np.stack([U.ravel(), V.ravel()], 1)
    segs = [park_paths()] + [list(s) for s in PATHS]
    dense = np.vstack([cq.densify(np.array(s, float), 12) for s in segs])
    dist, _ = cKDTree(dense).query(pts)
    dist = dist.reshape(res, res)
    path = park & (dist <= 9)
    rgb = np.where(path[..., None], np.where((dist > 7.5)[..., None], col(PATH_EDGE),
                                             col(PATH)), rgb)
    lu, lv, la, lb = LAKE
    e = np.sqrt(((U - lu) / la) ** 2 + ((V - lv) / lb) ** 2)
    rgb = np.where((e <= 1.06)[..., None], col(WATER_EDGE), rgb)
    ripple = (np.sin(U * 0.35 + np.sin(V * 0.08) * 3) > 0.92)
    rgb = np.where((e <= 1.0)[..., None], np.where(ripple[..., None], col(WATER_LIGHT),
                                                   col(WATER)), rgb)
    # (le kiosque et la fontaine : leurs places dallées)
    for (cu, cv), r in ((BANDSTAND, 34), (FOUNTAIN, 40)):
        rgb = np.where((np.hypot(U - cu, V - cv) <= r)[..., None], col(PATH), rgb)
    # (la déviation dans le parc : une chaussée provisoire, ses vibreurs rouges et
    # blancs ; les travaux sur Central Park West hachurés d'orange)
    line = track_line()
    seg = np.array([p for p in line if Q.y0 + DETOUR_V0 - 80 < p[1] < Q.y0 + DETOUR_V1 + 80
                    and Q.x0 + CPW_U + 4 < p[0] < Q.x0 + DETOUR_U + HALF + 60])
    if len(seg):
        dd, _ = cKDTree(cq.densify(seg, 6) - [Q.x0, Q.y0]).query(pts)
        dd = dd.reshape(res, res)
        det = (dd <= HALF - 0.5) & ~road
        rgb = np.where(det[..., None], col(DETOUR), rgb)
        # (au milieu des blocs nets de city_sidewalks.py, vus jusqu'à la portée des rues :
        # ses texels n'en dépassent pas)
        kerb = (dd > HALF - 2.8) & det & (U > u0)
        blocks = kerbs()
        _, near = cKDTree([k[:2] for k in blocks]).query(pts)
        red = np.array([k[4] for k in blocks])[near].reshape(res, res)
        rgb = np.where(kerb[..., None], np.where(red[..., None], col(KERB_RED),
                                                 col(LANE)), rgb)
    works = (np.abs(U - CPW_U) <= HALF) & (V > DETOUR_V0 + 20) & (V < DETOUR_V1 - 20)
    hatch = np.mod(U + V, 20) < 6
    rgb = np.where((works & hatch)[..., None], col(WORKS_ORANGE), rgb)
    img = np.dstack([np.clip(np.round(rgb), 0, 255),
                     np.where(inside, 255, 0)]).astype(np.uint8)
    return [(Image.fromarray(img), {
        "x": int(round(x0)), "y": int(round(y0)), "size": int(round(res * TEXEL)),
        "fade": 2, "bare": True, "smooth": True, "crisp": True})]


# ---- La course ----

def race_data(base):
    return cq.race_data(Q, base)


def race_full(base):
    return cq.race_full(Q, base)


def check(base):
    return cq.check(Q, base)


# ---- La lumière la nuit ----

#: Les panneaux lumineux, les lampadaires, les bouches de métro, les kiosques :
#: (couleur, force avant l'exposition, étalement en cases)
LIGHTS = {BILLBOARD: ((255, 120, 220), 1.4, 2.6), LAMP: ((255, 214, 150), 0.9, 1.6),
          SUBWAY: ((150, 255, 170), 0.8, 1.4), KIOSK: ((255, 220, 150), 0.8, 1.4),
          DECO: ((255, 200, 140), 0.5, 3.0), GLASS: ((150, 200, 255), 0.5, 3.0),
          LIME: ((255, 210, 160), 0.45, 3.0)}
GLOW_PAD = 4
#: Un lampadaire de rue (ceux du parc sont plus petits) : sa lumière tombe sur la piste,
#: sous son bras et au-delà (px du pied), assez large pour rejoindre les suivantes
#: (sa couleur, force, étalement en cases) ; l'asphalte est très sombre : leur lumière
#: monte plus haut que celle du reste de l'île
STREET_LAMP, STREET_OUT = 90, 42
STREET_POOL = ((255, 228, 180), 1.25, 2.3)
STREET_STRONGEST = 1.0


def light(props, prop_types, cell, exposure, strongest):
    """La lumière que les panneaux, lampadaires, bouches de métro et le pied des tours
    répandent autour d'eux la nuit, et sa boîte"""
    from neon_rooftop import splash_light
    kind = prop_types.index("villeprop")
    spots, pools = [], []
    for p in props:
        if p[0] == kind and len(p) > 5 and p[5] in LIGHTS and \
                cq.distance_to_box(Q, np.array(p[1]), np.array(p[2])) <= 0:
            if p[5] == LAMP and p[3] >= STREET_LAMP:
                turn = math.radians(p[4])
                pools.append((p[1] - math.sin(turn) * STREET_OUT,
                              p[2] - math.cos(turn) * STREET_OUT, *STREET_POOL))
            else:
                spots.append((p[1], p[2], *LIGHTS[p[5]]))
    # (les deux sur la même boîte : celle de tous)
    dark = [(x, y, (0, 0, 0), 0.0, 1.0) for x, y, *_ in spots + pools]
    glow, box = splash_light(spots + dark, cell, exposure, strongest, GLOW_PAD)
    if glow is None:
        return None, None
    lamps, _ = splash_light(pools + dark, cell, exposure, STREET_STRONGEST, GLOW_PAD)
    return 1 - (1 - glow) * (1 - lamps), box


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    view_out = None
    if "--view" in sys.argv:
        view_out = sys.argv[sys.argv.index("--view") + 1]
        args = [a for a in args if a != view_out]
    base = args[0] if args else os.path.join(HERE, "..", "..", "src", "assets", "hub",
                                             "island1")
    from check_island import load
    info, heights, _, _, _ = load(base)
    # (le plan du sol tel qu'exporté : relu de l'île)
    xx, yy = np.meshgrid(np.arange(BOX[0], BOX[2], 16), np.arange(BOX[1], BOX[3], 16))
    hh = heights[(yy // 16).astype(int), (xx // 16).astype(int)]
    A = np.stack([np.ones(hh.size), (xx - BOX[0]).ravel(), (yy - BOX[1]).ravel()], 1)
    Q.plane = tuple(np.linalg.lstsq(A, hh.ravel(), rcond=None)[0])
    found, told = check(base)
    print(told)
    for p in found:
        print("  ! " + p)
    if view_out:
        rng = np.random.default_rng(SEED + 1)
        types = info["propTypes"] + [t for t in ("villeprop",)
                                     if t not in info["propTypes"]]
        cq.view(Q, base, view_out, pieces(types, rng), foot=lambda p: FOOT.get(
            p[5]) if len(p) > 5 and types[p[0]] == "villeprop" else None)
