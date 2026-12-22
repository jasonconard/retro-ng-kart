"""
La Visite Urbaine (« Visite Urbaine », id `urban-tour`) : le quartier PARISIEN
HAUSSMANNIEN de la ville et son circuit INTÉGRÉ À L'ÎLE (chantier 4.8, cadrage du
joueur du 2026-12-22 ; ce qu'il a en commun avec Retro City : city_quarters.py). Il
remplace la carte à part du même nom (ses records et sa coupe gardent l'id).

- **Le domaine** (`BOX`, 1 200 x 1 200 px) dans la ville au sud de Retro City, à
  l'ouest de la route de l'usine (route 2), au sud de la place de l'ancienne Visite
  Urbaine (sa tour de l'horloge, sa fontaine, son kiosque à musique restent au nord) :
  son sol en plan incliné, entièrement redessiné.
- **Les immeubles haussmanniens** (`parisprop` 1, 2, 4 : une section de façade de
  60 px, six niveaux ~70 px, balcons filants au 2e et au 5e, toit de zinc et ses
  lucarnes, cheminées ; en pied, un café à sa terrasse ou des boutiques sous leurs
  stores) le long de toutes les rues, les ROTONDES aux angles (8), des cours dedans.
- **Les boulevards et avenues** : trottoirs larges, PLATANES d'alignement (16),
  kiosques à journaux (32), colonnes Morris (64), lampadaires (128), une bouche de
  métro Guimard (256), bancs, terrasses de café (`tourprop` 2, 4).
- **La galerie marchande** (`GALLERY`) : un passage couvert de 88 px sous une
  verrière en berceau (1024), bordé de boutiques éclairées (512), ses deux portails
  (2048) ; la piste le traverse du sud au nord.
- **Le restaurant** (`RESTO`, la brasserie « Chez Pepper ») où l'on entre : sa façade
  ouverte sous son store (8192), ses murs (4096), son toit et sa verrière (16384) ;
  la salle et ses tables (32768), le comptoir de zinc (65536), le passe (1048576) ;
  la cuisine, ses pianos et leurs casseroles (131072), ses plans de travail (524288)
  et LE CUISINIER (262144). La piste traverse la salle entre les tables puis la
  cuisine et sort par la porte de derrière (le circuit du cuisinier).
- **Le tracé** (`TRACK`, ~3 400 px, demi-largeur 34) : départ vers l'ouest sur le
  boulevard du nord, l'avenue de l'ouest vers le sud, le boulevard du sud vers l'est,
  la galerie vers le nord, la petite place, le restaurant vers l'est (salle,
  cuisine), la rue de derrière vers le nord.
- **L'allée** depuis la route 2 entre par l'est dans le boulevard du nord.

Tout est fait EN DERNIER de l'export (`build`), après Retro City : rien d'autre ne
bouge que le domaine et son allée. Le site de la course est mis sur sa ligne de
départ dans island.json seulement.

Ses nombres au hasard : SEED + 10300.

usage : .venv/bin/python tools/hub/visite_urbaine.py [dossier de l'île] [--view out.png]
"""

import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import city_quarters as cq  # noqa: E402

SEED = 1987 + 10300
ID = "urban-tour"
NAME = "Visite Urbaine"

BOX = (3400.0, 13830.0, 4600.0, 15030.0)
W, H = BOX[2] - BOX[0], BOX[3] - BOX[1]
#: La demi-largeur de la piste (px), les trottoirs des boulevards (px)
HALF = 34.0
SIDEWALK = 24.0
#: Les axes (px du domaine) : le boulevard du nord, l'avenue de l'ouest, le boulevard
#: du sud, la galerie, la place et le restaurant, la rue de derrière
N_V, W_U, S_V, GAL_U, RESTO_V, BACK_U = 180.0, 180.0, 1020.0, 560.0, 560.0, 1100.0
#: La galerie : son passage (u0, u1), sa verrière de v0 à v1 ; ses ailes de boutiques
#: (profondeur, px)
GALLERY = (516.0, 604.0, 680.0, 960.0)
GALLERY_WING = 60.0
#: Le restaurant : sa salle (u0..u1), sa cuisine (u1..u2), du nord au sud (v0..v1)
RESTO = (790.0, 930.0, 1040.0, 484.0, 636.0)
START_U = 760.0

QUARTER = cq.Quarter(
    ID, NAME, BOX,
    track=[(START_U, N_V),
           (W_U, N_V, 60),
           (W_U, S_V, 60),
           (GAL_U, S_V, 60),
           (GAL_U, RESTO_V, 60),
           (BACK_U, RESTO_V, 60),
           (BACK_U, N_V, 60),
           (START_U, N_V)],
    half=HALF, start=(START_U, N_V), heading=(-1, 0),
    entry=(W, N_V), inside=(W - 60, N_V),
    marks=(0.09, 0.2, 0.32, 0.44, 0.56, 0.66, 0.76, 0.88))
Q = QUARTER
#: Les points de passage jusqu'aux immeubles : les trottoirs sont roulables
Q.past = 30.0
#: L'allée : de la route de l'usine vers l'ouest le long d'une rue de la ville, puis
#: au sud le long d'une autre, jusqu'au boulevard du nord (px de carte : les rues la
#: rejoignent, cq.way_line)
Q.way = [(4785.0, 13800.0), (4740.0, 13800.0), (4650.0, 13800.0, 40.0),
         (4650.0, Q.y0 + N_V, 40.0), Q.P(W - 60, N_V)]


def track_line():
    return cq.track_line(Q)


def length(pts):
    return cq.length(pts)


def site():
    return cq.site(Q)


def way_line(roads):
    return cq.way_line(Q, roads)


# ---- Les pièces (`parisprop`, hub-props.ts PARIS : une variante chacune) ----

HAUSS, CAFE, SHOP, CORNER, PLANE, KIOSK, MORRIS, LAMP = 1, 2, 4, 8, 16, 32, 64, 128
METRO, GAL_WALL, GAL_ROOF, GAL_PORTAL = 256, 512, 1024, 2048
R_WALL, R_FRONT, R_ROOF, TABLE, BAR, STOVE, CHEF, COUNTER, R_PASS = \
    4096, 8192, 16384, 32768, 65536, 131072, 262144, 524288, 1048576
ILOT_BIT = 2097152
#: Une section de façade (px : 40 unités à l'échelle 100) et sa profondeur (px)
SECTION = 60.0
DEPTH = 36.0
#: L'empreinte d'une rotonde (px, demi-côté)
CORNER_HALF = 27.0
#: Le mur de la galerie et du restaurant : une section (px : 20 unités à l'échelle 100)
WALL_PX = 30.0
#: Les côtés des rues bordés d'immeubles : (u0, v0, u1, v1) le segment de la ligne de
#: façade, l'avant (vers la rue)
TREE_STEP = 46.0


def _frontages():
    """Les lignes de façade (u0, v0, u1, v1, avant (dx, dy)) : le long des deux côtés
    de chaque rue, à HALF + SIDEWALK de son axe (les façades de la galerie et du
    restaurant à part) ; les rues hors du tracé fermées par une façade en travers"""
    off = HALF + SIDEWALK
    g0, g1, gv0, gv1 = GALLERY
    east_wing = g1 + GALLERY_WING
    return [
        # (le boulevard du nord : son côté nord de bout en bout, son côté sud entre
        # l'avenue et la rue de derrière)
        (0, N_V - off, W, N_V - off, (0, 1)),
        (W_U + off, N_V + off, BACK_U - off, N_V + off, (0, -1)),
        # (l'avenue de l'ouest : son côté ouest, son côté est)
        (W_U - off, N_V - off, W_U - off, S_V + off, (1, 0)),
        (W_U + off, N_V + off, W_U + off, S_V - off, (-1, 0)),
        # (le boulevard du sud : son côté sud, son côté nord jusqu'à la galerie, sa
        # façade du bout, en travers, après l'entrée de la galerie)
        (W_U - off, S_V + off, GAL_U + off, S_V + off, (0, -1)),
        (W_U + off, S_V - off, g0 - GALLERY_WING, S_V - off, (0, 1)),
        (GAL_U + off, S_V - off, GAL_U + off, S_V + off, (-1, 0)),
        # (la rue de derrière : son côté est, son côté ouest au nord du restaurant, sa
        # façade du bout au sud, en travers)
        (BACK_U + off, N_V + off, BACK_U + off, RESTO_V + off, (-1, 0)),
        (BACK_U - off, N_V + off, BACK_U - off, RESTO[3] - 16, (1, 0)),
        (RESTO[2] + 16, RESTO_V + off, BACK_U + off, RESTO_V + off, (0, -1)),
        # (la place : son côté nord, son côté ouest, son côté sud de la galerie au
        # restaurant, l'est du débouché de la galerie)
        (GAL_U - off, RESTO_V - off, RESTO[0] - 16, RESTO_V - off, (0, 1)),
        (GAL_U - off, RESTO_V - off, GAL_U - off, gv0 - 4, (1, 0)),
        (east_wing, RESTO_V + off, RESTO[0] - 16, RESTO_V + off, (0, -1)),
        (GAL_U + off, RESTO_V + off, GAL_U + off, gv0 - 4, (-1, 0)),
    ]


#: Les rotondes d'angle (u, v du coin des façades, le coin vers la rue (du, dv))
CORNERS = [(W_U + HALF + SIDEWALK, N_V + HALF + SIDEWALK, -1, -1),
           (W_U + HALF + SIDEWALK, S_V - HALF - SIDEWALK, -1, 1),
           (BACK_U - HALF - SIDEWALK, N_V + HALF + SIDEWALK, 1, -1),
           (W_U - HALF - SIDEWALK, N_V - HALF - SIDEWALK, 1, 1),
           (W_U - HALF - SIDEWALK, S_V + HALF + SIDEWALK, 1, -1),
           (BACK_U + HALF + SIDEWALK, N_V - HALF - SIDEWALK, -1, 1)]
#: Le remplissage des îlots (le dessus des cours, vu de haut) : une pièce tous les
#: ILOT px dans les grands îlots (u0, v0, u1, v1)
ILOT = 64.0
ILOTS = [(W_U + 58 + 40, N_V + 58 + 40, BACK_U - 58 - 40, RESTO_V - 58 - 30),
         (W_U + 58 + 40, RESTO_V - 58 - 30, GAL_U - 58 - 40, S_V - 58 - 40),
         (GALLERY[1] + GALLERY_WING + 50, RESTO_V + 58 + 40, W - 40, H - 40),
         (BACK_U + 58 + 40, N_V + 58 + 40, W - 30, RESTO_V + 58)]


def facades(rng):
    """Les sections de façade, leurs rotondes d'angle, le remplissage des îlots :
    (variante, u, v, avant)"""
    out = []
    for u0, v0, u1, v1, front in _frontages():
        n = max(1, int(round(math.hypot(u1 - u0, v1 - v0) / SECTION)))
        # (la ligne de façade : le centre des sections DEPTH / 2 en retrait)
        bu, bv = -front[0] * DEPTH / 2, -front[1] * DEPTH / 2
        for k in range(n):
            t = (k + 0.5) / n
            u, v = u0 + (u1 - u0) * t + bu, v0 + (v1 - v0) * t + bv
            if not (12 < u < W - 12 and 12 < v < H - 12):
                continue
            if _in_reserved(u, v) or any(
                    math.hypot(u - cu, v - cv) < CORNER_HALF + SECTION / 2
                    for cu, cv, _, _ in CORNERS):
                continue
            roll = rng.uniform()
            kind = CAFE if roll < 0.18 else SHOP if roll < 0.5 else HAUSS
            out.append((kind, u, v, front))
    for cu, cv, du, dv in CORNERS:
        out.append((CORNER, cu - du * CORNER_HALF * 0.7, cv - dv * CORNER_HALF * 0.7,
                    (du, dv)))
    for u0, v0, u1, v1 in ILOTS:
        for u in np.arange(u0, u1 + 1, ILOT):
            for v in np.arange(v0, v1 + 1, ILOT):
                if not _in_reserved(u, v):
                    out.append((ILOT_BIT, u, v, 0.0))
    return out


def _in_reserved(u, v):
    """Dans la galerie, le restaurant ou leurs abords (leurs pièces à eux)"""
    g0, g1, gv0, gv1 = GALLERY
    if g0 - GALLERY_WING - 8 < u < g1 + GALLERY_WING + 8 and gv0 - 10 < v < gv1 + 30:
        return True
    r0, _, r2, rv0, rv1 = RESTO
    if r0 - 14 < u < r2 + 14 and rv0 - 14 < v < rv1 + 14:
        return True
    return False


def pieces(prop_types, rng):
    """Les pièces du domaine"""
    p = cq.Pieces(Q, prop_types)
    for kind, u, v, front in facades(rng):
        p.add("parisprop", kind, u, v, 100, front if kind != ILOT_BIT else
              int(rng.integers(0, 4)) * 90)
    # --- La galerie : ses deux ailes de boutiques le long du passage, sa verrière,
    # ses deux portails
    g0, g1, gv0, gv1 = GALLERY
    n = int(round((gv1 - gv0) / WALL_PX))
    for k in range(n):
        v = gv0 + (k + 0.5) * (gv1 - gv0) / n
        p.add("parisprop", GAL_WALL, g0 - 3, v, 100, (1, 0))
        p.add("parisprop", GAL_WALL, g1 + 3, v, 100, (-1, 0))
    for k in range(int(round((gv1 - gv0) / SECTION))):
        v = gv0 + (k + 0.5) * SECTION
        p.add("parisprop", GAL_ROOF, (g0 + g1) / 2, v, 100, 0)
        # (les immeubles au-dessus des boutiques, de part et d'autre)
        p.add("parisprop", HAUSS, g0 - GALLERY_WING + DEPTH / 2 - 6, v, 100, (-1, 0))
        p.add("parisprop", HAUSS, g1 + GALLERY_WING - DEPTH / 2 + 6, v, 100, (1, 0))
    p.add("parisprop", GAL_PORTAL, (g0 + g1) / 2, gv1, 100, (0, 1))
    p.add("parisprop", GAL_PORTAL, (g0 + g1) / 2, gv0, 100, (0, -1))
    # (des boutiques au sud des portails, le long du boulevard du sud)
    # --- Le restaurant : la façade ouverte à l'ouest, le mur de derrière ouvert à
    # l'est, les murs nord et sud, le passe entre la salle et la cuisine, le toit
    r0, r1, r2, rv0, rv1 = RESTO
    p.add("parisprop", R_FRONT, r0, RESTO_V, 100, (-1, 0))
    p.add("parisprop", R_FRONT, r2, RESTO_V, 100, (1, 0))
    p.add("parisprop", R_PASS, r1, RESTO_V, 100, (-1, 0))
    n = int(round((r2 - r0) / WALL_PX))
    for k in range(n):
        u = r0 + (k + 0.5) * (r2 - r0) / n
        p.add("parisprop", R_WALL, u, rv0, 100, (0, -1))
        p.add("parisprop", R_WALL, u, rv1, 100, (0, 1))
    n = int(round((r2 - r0) / SECTION))
    for k in range(n):
        u = r0 + (k + 0.5) * (r2 - r0) / n
        p.add("parisprop", R_ROOF, u, RESTO_V, 100 * (r2 - r0) / n / SECTION, 0)
    # (la salle : les tables de part et d'autre de l'allée, le comptoir)
    for u in np.arange(r0 + 18, r1 - 10, 22):
        for v in (rv0 + 14, rv0 + 34, rv1 - 34, rv1 - 14):
            p.add("parisprop", TABLE, u, v, 100, int(rng.integers(0, 4)) * 90)
    p.add("parisprop", BAR, (r0 + r1) / 2 + 10, rv0 + 6, 100, (0, 1))
    # (la cuisine : les pianos et les plans de travail le long des murs, les
    # cuisiniers derrière eux)
    for u in np.arange(r1 + 18, r2 - 10, 26):
        p.add("parisprop", STOVE, u, rv0 + 10, 100, (0, 1))
        p.add("parisprop", COUNTER, u, rv1 - 10, 100, (0, -1))
    p.add("parisprop", CHEF, r1 + 44, rv0 + 26, 100, (0, 1))
    p.add("parisprop", CHEF, r1 + 70, rv1 - 26, 100, (0, -1))
    # --- Les platanes d'alignement, les lampadaires, le mobilier des trottoirs
    off = HALF + SIDEWALK / 2
    lines = [("h", N_V - off, 30, W - 20), ("h", N_V + off, W_U + 60, BACK_U - 60),
             ("v", W_U - off, N_V + 40, S_V - 20), ("v", W_U + off, N_V + 60, S_V - 60),
             ("h", S_V + off, W_U + 40, GAL_U - 20),
             ("h", S_V - off, W_U + 60, GALLERY[0] - GALLERY_WING - 10),
             ("v", BACK_U + off, N_V + 60, RESTO_V - 20)]
    for kind, c, a, b in lines:
        for k, s in enumerate(np.arange(a, b, TREE_STEP)):
            u, v = (s, c) if kind == "h" else (c, s)
            if _in_reserved(u, v):
                continue
            if k % 3 == 1:
                p.add("parisprop", LAMP, u, v, 100, 0)
            elif k % 7 == 3:
                p.add("parisprop", MORRIS if k % 2 else KIOSK, u, v, 100,
                      (0, 1) if kind == "h" else (1, 0))
            else:
                p.add("parisprop", PLANE, u, v, rng.uniform(92, 108), rng.uniform(0, 360))
    # (des bancs et des terrasses : devant les cafés, sur le trottoir)
    for kind, u, v, front in facades(np.random.default_rng(SEED + 3)):
        if kind != CAFE:
            continue
        tu, tv = u + front[0] * (DEPTH / 2 + 8), v + front[1] * (DEPTH / 2 + 8)
        for s in (-14, 14):
            p.add("tourprop", 2 if s < 0 else 4, tu + front[1] * s, tv - front[0] * s,
                  70, 0)
    # (la bouche de métro sur le trottoir du boulevard du nord ; des lampadaires et
    # des platanes sur la place)
    p.add("parisprop", METRO, 960, N_V - off, 100, (0, 1))
    for u in (650, 720):
        p.add("parisprop", PLANE, u, RESTO_V - HALF - 18, 100, rng.uniform(0, 360))
    # --- Les drapeaux au départ
    p.add("tinaprop", 4, START_U - 4, N_V + HALF + 5, 100, 0)
    p.add("tinaprop", 4, START_U - 4, N_V - HALF - 5, 100, 0)
    return p.out


# ---- Le domaine sur l'île ----

def build(fin, hq, attrs, biomes, props, prop_types, names, roads, cell, height_unit,
          seed=SEED):
    """Le domaine, ses rues, ses immeubles, sa galerie et son restaurant sur l'île
    exportée (en dernier). Renvoie un dict : hq, attrs, biomes, props, ways, map,
    door, site, halls, hidden"""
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
    print("visite urbaine: domaine (%d, %d)-(%d, %d), sol %.1f px + %.3f u + %.3f v, "
          "%d décors retirés, tracé %.0f px, %d pièces" % (
              *BOX, *Q.plane, removed, cq.along(line)[-1], len(props) - kept))
    return {"hq": hq, "attrs": attrs, "biomes": biomes, "props": props, "ways": ways,
            "map": [[[round(float(a), 1), round(float(b), 1)] for a, b in line]],
            "door": ways[0][0], "site": site(), "changed": changed,
            "halls": halls(), "hidden": [start_straight()]}


def halls():
    """La galerie et le restaurant sous leur toit (island.json `halls` : x0, y0, x1,
    y1 : pas de pluie dessous)"""
    g0, g1, gv0, gv1 = GALLERY
    r0, _, r2, rv0, rv1 = RESTO
    return [[int(Q.x0 + g0), int(Q.y0 + gv0), int(Q.x0 + g1), int(Q.y0 + gv1)],
            [int(Q.x0 + r0), int(Q.y0 + rv0), int(Q.x0 + r2), int(Q.y0 + rv1)]]


def start_straight():
    """La ligne droite du départ sur le boulevard du nord : une route large sans ruban
    (l'arche la prend)"""
    from decks import centre_line
    pts = centre_line([Q.P(BACK_U - 80, N_V), Q.P(W_U + 80, N_V)])
    return [[round(float(a), 1), round(float(b), 1)] for a, b in pts]


# ---- Le sol peint (un décalque) ----

TEXELS = 768
TEXEL = 1.6
ASPHALT = (74, 74, 80)
PAVE = (118, 112, 106)
PAVE_DARK = (96, 92, 88)
LANE = (230, 230, 222)
SIDEWALK_C = (188, 180, 164)
SIDEWALK_JOINT = (166, 158, 142)
CURB = (140, 134, 124)
GRILLE = (60, 64, 60)
MOSAIC = (226, 214, 190)
MOSAIC_DARK = (160, 60, 50)
TILE_W = (232, 230, 222)
TILE_B = (40, 40, 44)
PARQUET = (150, 98, 56)
PARQUET_DARK = (124, 78, 44)
COURT = (150, 140, 120)


def decals():
    """Le sol du domaine peint : un décalque (image RGBA, entrée)"""
    from PIL import Image
    X, Y, U, V, res, x0, y0 = cq.texel_grid(Q, TEXELS, 0, 1, TEXEL)
    rng = np.random.default_rng(SEED + 7)
    noise = cq.grain(rng, res)

    def col(c):
        return np.array(c, np.float32)

    inside = (U >= 0) & (U <= W) & (V >= 0) & (V <= H)
    # (les cours et le dessous des immeubles : du pavé terne)
    rgb = np.broadcast_to(col(COURT), (res, res, 3)).copy()
    # (les trottoirs : de grandes dalles claires)
    streets = [("h", N_V, W_U, W), ("v", W_U, N_V, S_V), ("h", S_V, W_U, GAL_U),
               ("v", GAL_U, RESTO_V, S_V), ("h", RESTO_V, GAL_U, BACK_U),
               ("v", BACK_U, N_V, RESTO_V)]
    side = np.zeros((res, res), bool)
    road = np.zeros((res, res), bool)
    curb = np.zeros((res, res), bool)
    for kind, c, a, b in streets:
        across, s = (V - c, U) if kind == "h" else (U - c, V)
        span = (s >= a - HALF - SIDEWALK) & (s <= b + HALF + SIDEWALK)
        side |= span & (np.abs(across) <= HALF + SIDEWALK)
        road |= span & (np.abs(across) <= HALF)
        curb |= span & (np.abs(across) > HALF) & (np.abs(across) <= HALF + 1.5)
    joint = (np.mod(U, 9) < 0.9) | (np.mod(V, 9) < 0.9)
    rgb = np.where(side[..., None], np.where(joint[..., None], col(SIDEWALK_JOINT),
                                             col(SIDEWALK_C)), rgb)
    rgb = np.where(curb[..., None], col(CURB), rgb)
    # (les chaussées : les boulevards en asphalte, la place et l'avenue de l'ouest en
    # pavés)
    sett = ((np.mod(U, 4.5) < 0.7) | (np.mod(V + np.floor(U / 4.5) * 2.2, 4.5) < 0.7))
    paved = road & (((U > GAL_U - HALF - 2) & (V > RESTO_V - HALF - 2) &
                     (V < RESTO_V + HALF + 2)) | (np.abs(U - W_U) <= HALF))
    rgb = np.where(road[..., None], col(ASPHALT) * (1 + 0.05 * noise[..., None]), rgb)
    rgb = np.where(paved[..., None], np.where(sett[..., None], col(PAVE_DARK),
                                              col(PAVE)), rgb)
    # (les lignes du boulevard : un tireté au milieu)
    for kind, c, a, b in streets[:1]:
        across, s = (V - c, U) if kind == "h" else (U - c, V)
        m = road & (np.abs(across) < 0.9) & (np.mod(s, 20) < 10) & ~paved
        rgb = np.where(m[..., None], col(LANE), rgb)
    # (les grilles d'arbres sur les trottoirs : des carrés sombres sous les platanes)
    # (la galerie : un sol de mosaïque ; le restaurant : un carrelage noir et blanc
    # dans la salle, un parquet sous les tables, des carreaux clairs en cuisine)
    g0, g1, gv0, gv1 = GALLERY
    gal = (U >= g0 - GALLERY_WING) & (U <= g1 + GALLERY_WING) & (V >= gv0) & (V <= gv1)
    passage = (U >= g0) & (U <= g1) & (V >= gv0 - 4) & (V <= gv1 + 4)
    lozenge = (np.mod(np.abs(U - (g0 + g1) / 2) + V, 18) < 2.2) | \
        (np.mod(np.abs(U - (g0 + g1) / 2) - V, 18) < 2.2)
    rgb = np.where((gal & ~passage)[..., None], col(PARQUET), rgb)
    rgb = np.where(passage[..., None], np.where(lozenge[..., None], col(MOSAIC_DARK),
                                                col(MOSAIC)), rgb)
    r0, r1, r2, rv0, rv1 = RESTO
    room = (U >= r0) & (U <= r1) & (V >= rv0) & (V <= rv1)
    kitchen = (U > r1) & (U <= r2) & (V >= rv0) & (V <= rv1)
    chequer = (np.floor(U / 4) + np.floor(V / 4)) % 2 > 0
    rgb = np.where(room[..., None], np.where(chequer[..., None], col(TILE_B),
                                             col(TILE_W)), rgb)
    planks = (np.mod(V, 3.2) < 0.7)
    under = room & (np.abs(V - RESTO_V) > HALF + 2)
    rgb = np.where(under[..., None], np.where(planks[..., None], col(PARQUET_DARK),
                                              col(PARQUET)), rgb)
    joints = (np.mod(U, 5) < 0.6) | (np.mod(V, 5) < 0.6)
    rgb = np.where(kitchen[..., None], np.where(joints[..., None], col(SIDEWALK_JOINT),
                                                col(TILE_W)), rgb)
    rgb = cq.start_paint(Q, rgb, X, Y)
    rgb = rgb * (1 + 0.03 * noise)[..., None]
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

LIGHTS = {LAMP: ((255, 210, 140), 0.9, 1.6), CAFE: ((255, 200, 130), 0.7, 1.8),
          SHOP: ((255, 220, 170), 0.5, 1.6), GAL_WALL: ((255, 214, 160), 0.6, 1.4),
          GAL_PORTAL: ((255, 214, 160), 0.9, 2.0), R_FRONT: ((255, 200, 130), 1.0, 2.0),
          R_ROOF: ((255, 210, 150), 0.6, 2.2), KIOSK: ((255, 220, 160), 0.6, 1.2),
          METRO: ((255, 190, 110), 0.7, 1.4)}
GLOW_PAD = 4


def light(props, prop_types, cell, exposure, strongest):
    """La lumière que les lampadaires, cafés, boutiques, la galerie et le restaurant
    répandent autour d'eux la nuit, et sa boîte"""
    from neon_rooftop import splash_light
    kind = prop_types.index("parisprop")
    spots = []
    for p in props:
        if p[0] == kind and len(p) > 5 and p[5] in LIGHTS and \
                cq.distance_to_box(Q, np.array(p[1]), np.array(p[2])) <= 0:
            colour, power, spread = LIGHTS[p[5]]
            spots.append((p[1], p[2], colour, power, spread))
    return splash_light(spots, cell, exposure, strongest, GLOW_PAD)


#: Les empreintes (demi-côtés, unités de modèle à l'échelle 100 : hub-props.ts PARIS)
FOOT = {HAUSS: (20, 12), CAFE: (20, 12), SHOP: (20, 12), CORNER: (18, 18),
        GAL_WALL: (10, 2), GAL_ROOF: (30, 20), GAL_PORTAL: (30, 3), R_WALL: (10, 1.5),
        R_FRONT: (50, 2), R_PASS: (50, 1.5), R_ROOF: (20, 50), TABLE: (2.5, 2.5),
        BAR: (14, 2.5), STOVE: (6, 4), COUNTER: (8, 3), ILOT_BIT: (21, 21)}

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
        types = info["propTypes"] + [t for t in ("parisprop",)
                                     if t not in info["propTypes"]]
        cq.view(Q, base, view_out, pieces(types, rng), foot=lambda p: FOOT.get(
            p[5]) if len(p) > 5 and types[p[0]] == "parisprop" else None)
