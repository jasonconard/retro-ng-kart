"""
L'île du prélude (2026-12-22) : là où commence le jeu. Une petite île à part au sud de
la grande, dans la mer que la 2e rangée de régions a ajoutée (island1_map.py
`grow_south`), en face du marais : une CUVETTE entourée de falaises de grès (le biome
`sandstone`, celui des piliers : sol vert, roche ocre), son fond plat où le mentor
apprend à conduire, ses trois leçons, l'arène de son gardien devant la porte du tunnel.
On n'en sort que par le TUNNEL sous la mer, fermé tant que le gardien n'est pas battu
(le moteur : hub/prelude/), qui débouche au pied d'une butte de grès sur la côte du
marais, le BELVÉDÈRE (« Butte du Belvédère ») : la grande île commence là.

Où (px) : la cuvette autour de CENTER, son fond une ellipse (FLOOR, à FLOOR_H px), les
falaises en anneau jusqu'à la côte (COAST, une ellipse bruitée), le haut de l'anneau à
RIM px. Tout est levé dans la mer (rien de l'ancienne île n'y était) ; seule la côte
du marais change sous la butte et la route qui la relie à la route du marais.

Appelé par l'export d'island1_map.py après les piliers de grès (le dernier de tout ;
ses tirages par position, SEED + 9600 : rien d'autre ne bouge) :

- `raise_island` : la terre, le fond de la cuvette, les falaises à pic (dedans comme
  dehors : plus de 70°, des murs pour le kart, racer.service.ts), le haut de l'anneau,
  l'étang et sa cascade (FALL) ; le fond aplani sous les leçons et les arènes.
- `lay_tunnel` : le tunnel sous la mer, cinq galeries (`open`, `roof` : hub-tunnels.ts
  galleryGround, comme la mine de Gorge rouage) bout à bout le long d'un axe nord-sud
  (TUNNEL_X) : un palier à la porte de la cuvette (`lock` : « prelude », fermée par le
  moteur tant que le prélude n'est pas fini), la descente sous l'anneau, la traversée
  à TUBE_FLOOR px sous la mer, la montée sous la butte, un palier à la sortie. Les
  portails (`tunnel`), les sections (`tunnelsection`, penchées sur les pentes : island.ts
  SLOPED_PROPS), les bandes des portails (A_PORTAL : les facettes que le portail cache).
- `raise_mound` : la butte du Belvédère sur la côte du marais (de quoi couvrir la
  montée du tunnel), la terrasse de sortie, la route jusqu'à celle du marais, le sentier
  jusqu'au sommet.
- `dress` : des pins et des aiguilles de grès sur l'anneau et dans la cuvette (hors des
  leçons), herbes et fleurs ; le mentor (`villager`) ; les plantes du marais sous la
  butte enlevées.
- `lessons` : les parcours des leçons (portes de drift, tremplin et cibles, stand de
  tir), écrits pour le moteur dans src/app/engine/hub/prelude/prelude-courses.data.ts.
- `check` (check_island.py, « prelude island ») : l'île d'un seul tenant, sa cuvette
  fermée par des murs, son tunnel couvert partout, ses portails, ses arènes plates.
"""

import json
import math
import os

import numpy as np
from scipy import ndimage

from local_random import local_uniform

A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 0x10, 0x20, 0x40, 0x80
#: Les drapeaux des tunnels (tunnels.py) : le tube, les bandes des portails
A_TUNNEL, A_PORTAL = 1, 2

#: La cuvette (px) : son milieu, son fond (demi-axes est-ouest, nord-sud), sa hauteur,
#: la côte (demi-axes), son bruit (px : lent, grain), le haut de l'anneau (px, ± son
#: bruit lent)
CENTER = (11040.0, 21360.0)
FLOOR = (1480.0, 760.0)
FLOOR_H = 16.0
FLOOR_WOBBLE = 2.5
COAST = (1900.0, 1300.0)
COAST_WOBBLE = (70.0, 18.0)
RIM = 232.0
RIM_WOBBLE = 22.0
#: Les falaises : la paroi intérieure (px de large : du fond au haut), l'extérieure (de
#: la mer au haut) ; le bord du fond bruité (px)
INNER_WALL = 24.0
OUTER_WALL = 30.0
FLOOR_EDGE_WOBBLE = 36.0
#: Le promontoire nord du tunnel (px : son milieu x, sa demi-largeur, sa saillie)
BULGE = (11600.0, 380.0, 190.0)
#: La fenêtre de l'île (cellules : lignes j0, j1, colonnes i0, i1)
WINDOW = (1240, 1460, 560, 820)

#: Le départ du jeu et le mentor (px ; cap du kart en degrés : 0 vers le bas de la
#: carte, dx = sin, dy = cos)
#: (2026-12-28 : devant l'arche de la kermesse, qu'on passe en arrivant)
SPAWN = (9690.0, 21362.0, 90)
MENTOR = {"id": "mentor", "name": "Tante Rustine", "at": (10010.0, 21268.0),
          "lines": ["Bienvenue dans la cuvette ! Approche, petit pilote."]}
#: Le mentor : son échelle (%, comme Brumaire, npcs.py), le haut de son chapeau
MENTOR_SCALE = 49
VILLAGER_TOP = 9.6
UNIT = 1.5

#: La leçon 1, conduite et drift : une boucle de portes autour de DRIFT_LOOP (px :
#: milieu, rayons), à prendre dans le sens des aiguilles d'une montre vue de haut
#: (y vers le bas : l'angle croît), une porte à chaque DRIFT_ANGLES, leur demi-largeur. Assez large
#: pour l'île en 200cc (2026-12-25 : 260 x 210 ne se bouclait pas à fond)
#: (2026-12-28, la kermesse : sous l'allée principale, kermesse.py)
DRIFT_LOOP = (10560.0, 21745.0, 390.0, 265.0)
#: (2026-12-28 : des cônes dans les virages seulement, deux à l'est, deux à l'ouest :
#: leurs angles sur l'ellipse, passé l'entrée du virage)
DRIFT_ANGLES = (-10, 32, 170, 212)
DRIFT_HALF = 48.0
#: La leçon 2, saut : le pied du tremplin, son cap (vers le sud : par-dessus le bord
#: ouest de l'étang), l'élan (px avant)
JUMP_FOOT = (12122.0, 21452.0)
JUMP_WAY = (0, 1)
JUMP_RUN = 250.0
#: Le tremplin et les cibles : challenge-courses.ts RAMP et JUMP_TARGETS, les cibles un
#: peu plus grandes (une leçon), toutes sur l'herbe au-delà de l'eau (un vol : 118 px à
#: demi-vitesse, 245 à fond en 200cc)
RAMP_LENGTH, RAMP_HEIGHT, RAMP_HALF = 64.0, 20.0, 24.0
JUMP_TARGETS = [(158, 32, 34, 1), (200, -32, 34, 1.5), (246, 4, 32, 2)]
#: La leçon 3, objets : le stand de tir (une arène des combats, hub-boss.ts : son
#: milieu, son rayon), l'arène du gardien devant la porte (son milieu, son rayon)
RANGE = (10760.0, 20890.0, 200.0)
GUARDIAN = (11850.0, 21040.0, 250.0)
#: L'étang et sa cascade, à l'est de la cuvette : l'étang (px : milieu, rayon), le
#: ruisseau du haut de l'anneau jusqu'à la lèvre (px), son eau sous le haut (px)
POND = (12200.0, 21584.0, 96.0)
FALL = [(12800.0, 21650.0), (12690.0, 21600.0), (12600.0, 21584.0)]
STREAM_HALF = 18.0
STREAM_DOWN = 4.0
SPRING_R = 40.0
#: Le fond aplani sous les leçons et les arènes (px de plus que leur bord)
FLAT_PAD = 60.0

#: Le tunnel (px) : son axe (x), sa porte dans la cuvette (le bord du fond), ses paliers
#: (px de long), le plancher sous la mer, les pentes (part), la marge sous la mer et
#: sous la côte du marais (px au-delà de la dernière terre), le palier de sortie
TUNNEL_X = 11600.0
STUB = 96.0
TUBE_FLOOR = -56.0
#: La montée (part) sous la butte, jusqu'au portail de sortie à EXIT_Y (px) : la sortie
#: en hauteur, sur la corniche du belvédère (son plancher : ce que la montée donne)
RISE_GRADE = 0.19
EXIT_Y = 18690.0
SEA_MARGIN = 60.0
LAND_MARGIN = 12.0
#: Les changements de pente adoucis : les pentes (pour cent) des sections de part et
#: d'autre d'une rampe (une marche de 7 % au plus d'une section à la suivante : ni
#: bosse au sol ni caméra dans la voûte)
EASE = [6, 12]
#: La montée commence tant de sections avant m2 (sa première pente douce encore sous la
#: mer : le plancher y reste à 50 px sous son fond), le palier de sortie (sections ; le
#: portail couvre le bout du tube) ; l'écart (px) permis au plancher de la sortie
RISE_EARLY = 1
RISE_SLACK = 1.0
EXIT_STUB = 1
#: La mer pas dessinée au-dessus du tunnel tant que la caméra y est (island.json
#: `seaPassages`, sea_passage) : la demi-largeur de ses boîtes (px : au-delà de la coque
#: du tube, 45 px, d'une maille des vagues au moins), la caméra dans le tube sous tant de
#: px au-dessus du plancher (sa coque) ; devant les portails : sur tant de px, sous tant
#: de px au-dessus du plancher
PASSAGE_HALF = 96
PASSAGE_TOP = 48
PASSAGE_APPROACH = 200
PASSAGE_APPROACH_TOP = 110
DRIVE_HALF, TUBE_HALF, ROOF = 30.0, 48.0, 40.0
#: La couverture au-dessus du tube (px) au moins, le portail (tunnels.py STRIP, HEAD,
#: HEAD_HALF, SIDE, SECTION)
COVER = 56.0
STRIP = (24.0, 26.0, 56.0)
HEAD, HEAD_HALF, SIDE = 64.0, 75.0, 1.3
#: La corniche devant la sortie : sa longueur (px, au plancher de la sortie), sa
#: demi-largeur à plat ; la route qui en descend (part), son remblai (px par px)
TERRACE_LEN = 150.0
TERRACE_HALF = 72.0
DESCENT_GRADE = 0.12
EMBANK_SIDE = 1.1
#: Le dos relevé au-dessus de la montée, sur ses côtés (px par px)
RIDGE_SIDE = 0.9
#: La route de la corniche au marais : ses coudes (px du portail de sortie), puis la
#: route du marais
ROAD_BENDS = [(50, -75), (110, -86), (220, -110), (300, -250), (300, -440)]
#: Le labo toxique (sa fosse, sa halle : island.json pits) et sa marge : jamais touché
LAB_BOX = (9984.0, 17744.0, 11520.0, 18512.0, 24.0)
#: La paroi autour de la porte de la cuvette (px par px : à pic, plus de 70°)
GATE_SIDE = 5.0
#: Un point de falaise au plus si loin de la médiane de ses voisins (px :
#: check_island.py SPIKE, 60, avec de la marge)
SPIKE_MAX = 45.0
SECTION = 48.0
CUT_HALF = 46.0
#: Les variantes des sections (hub-props.ts tunnelSectionParts) : la lampe ; les pentes
#: des accessoires penchés (gorge_back.py slope_hue)
LAMP = 1
SLOPE_SPAN = 32
SLOPE_ZERO, SLOPE_CODES, LIFT_ZERO = 64, 128, 32

#: La butte du Belvédère (px : milieu, demi-axes, hauteur), son sommet aplani, la
#: terrasse devant la sortie (px : longueur, demi-largeur), la route jusqu'à la route
#: du marais (son bout : le point de route le plus proche de ROAD_TO), le sentier
#: jusqu'au sommet
MOUND = (11600.0, 18940.0, 330.0, 420.0, 156.0)
MOUND_TOP = 146.0
ROAD_TO = (11760.0, 17790.0)
ROAD_HALF = 26.0
TRAIL_HALF = 13.0
TRAIL = [(11660.0, 18640.0), (11800.0, 18700.0), (11880.0, 18860.0),
         (11860.0, 19040.0), (11740.0, 19140.0), (11630.0, 19110.0)]
#: Le belvédère : la corniche devant la sortie (son milieu, px du portail)
BELVEDERE_AHEAD = 96.0
#: La fenêtre de la butte (cellules : lignes j0, j1, colonnes i0, i1)
MOUND_WINDOW = (1100, 1230, 690, 760)

#: Le hameau au pied de la corniche (« Le Bout-du-Tunnel », 2026-12-22) : sur le replat
#: du marais à l'est de la route qui descend de la corniche, vu d'en haut. Sa place (px :
#: le puits au milieu, son rayon aplani), la ruelle de la route à la place (px), sa
#: demi-largeur ; tout dans r5-8 et r5-9 (x < 12 288)
HAMLET_NAME = "Le Bout-du-Tunnel"
HAMLET_SQUARE = (12045.0, 18385.0, 46.0)
HAMLET_LANE = [(11912.0, 18386.0), (11960.0, 18386.0), (12000.0, 18385.0)]
HAMLET_LANE_HALF = 15.0
#: Les maisons (type, px, échelle % : celles du village de départ, island1_map.py
#: place_buildings), tournées vers le puits ; leur jardin derrière (px : profondeur,
#: demi-largeur de plus que la maison, clôture ou haie)
HAMLET_HOUSES = [("house", 12008.0, 18280.0, 136), ("house2", 12130.0, 18306.0, 132),
                 ("cottage", 12160.0, 18404.0, 140), ("house", 12112.0, 18494.0, 134),
                 ("cottage", 12012.0, 18492.0, 138)]
HAMLET_GARDEN = (52.0, 6.0)
#: Les empreintes des maisons (unités de modèle, island1_map.py FOOTPRINTS), l'échelle
#: des décors (HUB_PROP_SCALE)
HAMLET_FOOTPRINTS = {"house": (15, 12), "house2": (15, 12), "cottage": (12, 10)}
PROP_K = 1.5
#: Les plantes et petites choses enlevées dans le hameau (px du puits), le long de la
#: ruelle (px de son axe)
HAMLET_CLEAR = 215.0
LANE_CLEAR = 30.0
#: Le panneau « vers le village » au coin de la ruelle (px), sa flèche vers le nord le
#: long de la route (signposts.py : POST, LEVELS, SITE_SHIFT, KM_SHIFT ; le village :
#: le 1er site), sa distance (km, par la route) ; la lanterne de la place (px, échelle)
HAMLET_SIGN = (11946.0, 18352.0)
SIGN_POST, SIGN_LEVEL, SIGN_SITE, SIGN_KM = 1, 2, 1024, 1024 * 64
#: (11,5 km par la route : au nord jusqu'au carrefour, puis à l'ouest par Circuit Tina)
HAMLET_VILLAGE_KM = 12
HAMLET_LAMP = (12080.0, 18366.0, 42)

#: Les pièces de grès (sandstone_biome.py : variantes de `sandstoneprop`)
NEEDLE, TOWER, STUMP, PINE, BOULDER, FENCE = 1, 2, 4, 32, 64, 128
#: Les aiguilles de la cuvette (px, échelle %), loin des leçons
NEEDLES = [(9760.0, 21720.0, 110), (11240.0, 21660.0, 95), (12330.0, 21060.0, 125),
           (11950.0, 21900.0, 115), (11060.0, 22020.0, 90), (9900.0, 21000.0, 105),
           (12260.0, 21280.0, 80)]
#: Les pins et l'herbe : une grille (px), la part gardée (anneau, fond)
STEP = 52
PINE_FILL = (0.34, 0.05)
GRASS_FILL = 0.35
#: Les plantes et petites choses enlevées sous la butte et la route
SMALL = {"pine", "oak", "birch", "palm", "jungletree", "cactus", "deadtree", "bush",
         "rock", "boulder", "reed", "mushroom", "grass", "flowers", "fern", "pebbles",
         "deadwood", "log", "bones", "reeds", "birds", "butterflies", "crabs",
         "scorpion", "lizard", "turtle", "frog", "foam", "swampglow", "willow",
         "lilypad", "firefly", "mist", "heron", "crocodile", "dragonfly"}

HERE = os.path.dirname(os.path.abspath(__file__))
COURSES_TS = os.path.join(HERE, "..", "..", "src", "app", "engine", "hub", "prelude",
                          "prelude-courses.data.ts")


def _smoothstep(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def _noise(shape, scale_cells, seed, j0, i0):
    """Un bruit lent (0..1) tiré par position (sandstone_biome.py _slow_noise)"""
    from sandstone_biome import _slow_noise
    return _slow_noise(shape, scale_cells, seed, j0, i0)


def _ellipse(X, Y, center, axes):
    """La distance (px, approchée) au bord d'une ellipse : + dedans, - dehors"""
    cx, cy = center
    ax, ay = axes
    r = np.hypot((X - cx) / ax, (Y - cy) / ay)
    return (1 - r) * np.minimum(ax, ay) * np.where(r < 1, 1.0, 1.0)


def _grid(window):
    j0, j1, i0, i1 = window
    Y, X = np.mgrid[j0:j1, i0:i1].astype(np.float64)
    return (slice(j0, j1), slice(i0, i1)), X, Y


def facing(dx, dy):
    """La rotation (degrés) qui tourne l'avant (+y) d'un modèle vers (dx, dy) de la
    carte (npcs.py facing)"""
    return math.degrees(math.atan2(-dx, -dy)) % 360


def slope_hue(variant, grade):
    """La teinte d'un accessoire penché : sa variante, sa pente le long de son +y"""
    code = SLOPE_ZERO + int(round(grade * 100)) + SLOPE_CODES * LIFT_ZERO
    return variant + SLOPE_SPAN * code


def _despike(h, mask, sea, spike=SPIKE_MAX, rounds=6):
    """Les coins des falaises qui pointent (un point loin de la médiane de ses voisins :
    check_island.py SPIKE) ramenés vers elle, sous `mask` seulement ; un point de mer
    au pied d'un coin trop haut : la terre autour de lui abaissée (une encoche)"""
    j, i = np.nonzero(mask)
    sub = (slice(j.min() - 2, j.max() + 3), slice(i.min() - 2, i.max() + 3))
    m = mask[sub]
    wet = sea[sub]
    box = np.ones((3, 3), bool)
    for _ in range(rounds):
        hs = h[sub]
        med = ndimage.median_filter(hs, 3)
        bad = m & (np.abs(hs - med) > spike)
        low = wet & (med - hs > spike) & ndimage.binary_dilation(m, box)
        if not bad.any() and not low.any():
            break
        hs = np.where(bad, med, hs)
        notch = ndimage.binary_dilation(low, box) & m
        h[sub] = np.where(notch, hs * 0.5, hs)


def _bilinear(h, cell, x, y):
    return ndimage.map_coordinates(h, [np.atleast_1d(np.asarray(y, float)) / cell,
                                       np.atleast_1d(np.asarray(x, float)) / cell],
                                   order=1, mode="nearest")


# ---------------------------------------------------------------------------
# La terre : la cuvette et ses falaises
# ---------------------------------------------------------------------------

def _flat_spots():
    """Les disques aplanis au niveau du fond (px : x, y, rayon) : le départ, les
    leçons, les arènes"""
    cx, cy, rx, ry = DRIFT_LOOP
    fx, fy = JUMP_FOOT
    wx, wy = JUMP_WAY
    spots = [(SPAWN[0], SPAWN[1], 120.0), (cx, cy, max(rx, ry) + DRIFT_HALF),
             (fx - wx * JUMP_RUN / 2, fy - wy * JUMP_RUN / 2, JUMP_RUN / 2 + 30),
             (fx + wx * 180, fy + wy * 180, 200.0),
             (RANGE[0], RANGE[1], RANGE[2]), (GUARDIAN[0], GUARDIAN[1], GUARDIAN[2])]
    return spots


def raise_island(h, fin, names, cell, seed):
    """La terre levée dans la mer (voir le module) : `h` (px) et `fin` (water, sea,
    biome, attrs) changés sur place. Renvoie la zone : masques sur l'île entière (`zone`
    l'île, `floor` le fond de la cuvette, `rim` le haut de l'anneau, `wall` les
    falaises, `pond`), la cascade (lèvre, sens)"""
    win, Xc, Yc = _grid(WINDOW)
    j0, i0 = WINDOW[0], WINDOW[2]
    shape = Xc.shape
    X, Y = Xc * cell, Yc * cell
    sea_before = fin["water"][win] & (fin["biome"][win] == names.index("sea"))
    slow, grain = COAST_WOBBLE
    wob = (_noise(shape, 20, seed + 1, j0, i0) - 0.5) * 2 * slow + \
        (_noise(shape, 4, seed + 2, j0, i0) - 0.5) * 2 * grain
    d_coast = _ellipse(X, Y, CENTER, COAST) + wob
    # (le promontoire nord, où passe le tunnel : l'anneau plus épais au-dessus de sa
    # descente, la mer plus loin)
    bx, bw, bh = BULGE
    d_coast = d_coast + bh * np.exp(-((X - bx) / bw) ** 2) * (Y < CENTER[1])
    land = (d_coast > 0) & sea_before
    lab, _ = ndimage.label(land)
    land = lab == lab[int((CENTER[1] / cell) - j0), int((CENTER[0] / cell) - i0)]
    land = ndimage.binary_fill_holes(land)
    edge_wob = (_noise(shape, 9, seed + 3, j0, i0) - 0.5) * 2 * FLOOR_EDGE_WOBBLE
    inside = (_ellipse(X, Y, CENTER, FLOOR) + edge_wob) > 0
    # (le bord du fond arrondi autour des leçons : pas d'encoche de falaise devant elles)
    for x, y, r in _flat_spots():
        inside |= np.hypot(X - x, Y - y) < r + FLAT_PAD
    inside &= land
    inside = ndimage.binary_opening(ndimage.binary_closing(inside, iterations=2),
                                    iterations=1)
    # (les distances vraies, px : dans le fond, hors du fond)
    d_in = ndimage.distance_transform_edt(inside) * cell
    d_out = ndimage.distance_transform_edt(~inside) * cell
    d_floor = np.where(inside, d_in, -d_out)
    rim = RIM + (_noise(shape, 40, seed + 4, j0, i0) - 0.5) * 2 * RIM_WOBBLE
    floor = FLOOR_H + (_noise(shape, 12, seed + 5, j0, i0) - 0.5) * 2 * FLOOR_WOBBLE
    for x, y, r in _flat_spots():
        near = _smoothstep((np.hypot(X - x, Y - y) - r) / FLAT_PAD)
        floor = FLOOR_H + (floor - FLOOR_H) * near
    # Les falaises à pic : du fond au haut sur INNER_WALL px, de la mer au haut sur
    # OUTER_WALL (droites : plus de 70° partout, des murs pour le kart)
    inner = floor + (rim - floor) * np.clip((d_out - cell * 0.25) / INNER_WALL, 0, 1)
    d_sea = ndimage.distance_transform_edt(land) * cell
    outer = rim * np.clip((d_sea - cell * 0.5) / OUTER_WALL, 0, 1)
    g = np.minimum(inner, np.maximum(outer, 0.0))
    g = np.where(inside, floor, g)
    g = np.where(land, g, h[win])
    # --- L'étang et sa cascade : le ruisseau creusé dans le haut de l'anneau, sa source
    px, py, pr = POND
    pond = (np.hypot(X - px, Y - py) < pr) & land
    surface = FLOOR_H - 3.0
    from sandstone_biome import _corridor
    # (la lèvre : sur la rangée de l'étang, le dernier point du haut avant la paroi en
    # venant de la source ; la cascade y tombe tout droit vers l'ouest dans la rigole)
    row = int(round(py / cell)) - j0
    lip_i = None
    for i in range(int(FALL[0][0] / cell) - i0, int(px / cell) - i0, -1):
        if d_floor[row, i] > -(INNER_WALL + cell):
            lip_i = i + 2
            break
    lip = ((lip_i + i0) * cell, (row + j0) * cell)
    line = [(x / cell, y / cell, 0) for x, y in FALL[:-1]] + \
        [(lip[0] / cell + 2, lip[1] / cell, 0), (lip[0] / cell, lip[1] / cell, 0)]
    sd, _, along = _corridor(line, Xc, Yc)
    stream = (sd * cell < STREAM_HALF) & land & (d_floor < -INNER_WALL - cell * 0.5)
    spring = (np.hypot(X - FALL[0][0], Y - FALL[0][1]) < SPRING_R) & land
    top = float(np.median(g[spring | stream]))
    water_top = top - STREAM_DOWN
    bed = stream | spring
    g = np.where(bed, np.minimum(g, water_top), g)
    g = np.where(ndimage.binary_dilation(bed, iterations=1) & ~bed & land,
                 np.minimum(g, top - 1.0), g)
    # (de la lèvre à l'étang : le fond creusé jusqu'à l'eau de l'étang, une rigole)
    run = _corridor([(lip[0] / cell, lip[1] / cell, 0),
                     (px / cell, py / cell, 0)], Xc, Yc)[0]
    # (jusqu'au pied de la paroi sous la lèvre : la chute tout droit, d'un seul jet)
    channel = (run * cell < STREAM_HALF) & (X < lip[0] - cell * 1.5) & land & ~bed & \
        (d_floor > -INNER_WALL - cell)
    g = np.where(pond | channel, surface, g)
    water = (pond | channel | bed) & land
    g = np.where(pond | channel, surface, np.where(bed, water_top, g))
    hw = h[win]
    h[win] = np.where(land, g, hw)
    # --- Écrit dans l'île
    fin["water"][win] = np.where(land, water, fin["water"][win])
    fin["sea"][win] = np.where(land, False, fin["sea"][win])
    b = fin["biome"][win]
    fin["biome"][win] = np.where(land, names.index("sandstone"), b)
    a = fin["attrs"][win]
    fin["attrs"][win] = np.where(land, np.where(water, A_WATER, 0), a).astype(np.uint8)

    def full(m):
        out = np.zeros(h.shape, m.dtype)
        out[win] = m
        return out

    wall = land & (d_floor <= 0) & ~water & (
        ndimage.maximum_filter(g, 3) - ndimage.minimum_filter(g, 3) > 60)
    rim_m = land & (d_floor < -INNER_WALL) & (d_sea > OUTER_WALL) & ~water
    # (la lèvre : le dernier point du ruisseau avant le vide, son sens vers l'étang)
    n = abs(px - lip[0])
    way = (-1.0, 0.0)
    return {"zone": full(land), "floor": full(land & (d_floor > 0)),
            "rim": full(rim_m), "wall": full(wall), "pond": full(pond),
            "water": full(water), "fall": {"lip": lip, "way": way, "n": n},
            "window": win}


# ---------------------------------------------------------------------------
# Le tunnel sous la mer
# ---------------------------------------------------------------------------

def _axis_points(fin, cell, y0, y1, step=8.0):
    ys = np.arange(y0, y1, -step if y1 < y0 else step)
    return ys


def tunnel_plan(h, fin, cell):
    """Les galeries du tunnel (px) le long de TUNNEL_X : [(a, b)] chacune ((x, y,
    plancher)), du palier de la porte de la cuvette au palier de sortie ; la porte, la
    sortie. Le tunnel est fait de SECTION px pleines (une section du modèle à l'échelle
    100, toutes pareilles : 2026-12-22, plus de section rétrécie ni de jour entre deux),
    chacune d'une pente en pour cent entier (sa pente exacte dans la teinte des
    accessoires penchés : bout à bout, leurs coupes se raccordent au pixel) ; les
    changements de pente adoucis section par section (EASE). Le plancher au fond dès
    SEA_MARGIN px avant la mer (sous toute la bande du tube), jusqu'à LAND_MARGIN px dans
    la terre du marais"""
    x = TUNNEL_X
    # La sortie, sur la corniche (EXIT_Y) ; la porte : le bord du fond de la cuvette
    # sur l'axe (le premier point du fond en montant vers le nord depuis le milieu de
    # l'arène du gardien), ramenée vers le nord jusqu'à un nombre entier de sections
    # depuis la sortie (sa paroi entaillée devant elle : lay_tunnel)
    ys = np.arange(GUARDIAN[1], GUARDIAN[1] - 1200, -4.0)
    g = _bilinear(h, cell, np.full(len(ys), x), ys)
    k = int(np.argmax(g > FLOOR_H + 6))
    edge_y = float(ys[k] + 6)
    exit_y = EXIT_Y
    count = int((edge_y - exit_y) // SECTION)
    gate_y = exit_y + count * SECTION
    # La mer : sur toute la bande du tube, la première rangée d'eau de mer au nord
    sea = fin["sea"] | (fin["water"] & (fin["biome"] == 0))

    def wet(y):
        js = int(round(y / cell))
        i_a, i_b = int((x - TUBE_HALF) // cell), int((x + TUBE_HALF) // cell) + 1
        return bool(sea[js, i_a:i_b].all())

    y = gate_y - STUB
    while not wet(y):
        y -= 8
    # (le plancher au fond dès SEA_MARGIN px avant la première rangée de mer : sous la
    # dernière terre de la falaise, la roche le couvre)
    m1 = y + SEA_MARGIN
    while wet(y):
        y -= 8
    land_y = y
    m2 = land_y - LAND_MARGIN
    stub = int(round(STUB / SECTION))
    run = SECTION / 100.0
    # La descente : la pente la plus douce qui atteint TUBE_FLOOR avant m1
    room = int((gate_y - m1) // SECTION) - stub
    down = None
    for grade in range(6, 40):
        ease = [e for e in EASE if e < grade]
        need = FLOOR_H - TUBE_FLOOR - 2 * run * sum(ease)
        n = max(0, int(math.ceil(need / (run * grade) - 1e-9)))
        if 2 * len(ease) + n <= room:
            down = ease + [grade] * n + ease[::-1]
            break
    if down is None:
        raise ValueError("prelude: no room for the tunnel's descent")
    bottom = FLOOR_H - run * sum(down)
    # La montée : jusqu'au palier de sortie, depuis la première section après m2 ; sa
    # pente (pour cent entier) au plus près de RISE_GRADE sur toute la longueur
    first_rise = int(math.ceil((gate_y - m2) / SECTION - 1e-9)) - RISE_EARLY
    rise_room = count - EXIT_STUB - first_rise
    target = bottom + RISE_GRADE * (rise_room - RISE_EARLY) * SECTION
    up = None
    best = math.inf
    for grade in range(10, 30):
        ease = [e for e in EASE if e < grade]
        n = int(round((target - bottom - 2 * run * sum(ease)) / (run * grade)))
        seq = ease + [grade] * max(0, n) + ease[::-1]
        if len(seq) > rise_room:
            continue
        # (la plus douce qui tombe à RISE_SLACK px du plancher voulu de la sortie)
        err = abs(bottom + run * sum(seq) - target)
        if err <= RISE_SLACK:
            up = seq
            break
        if err < best - 1e-6:
            best, up = err, seq
    if up is None:
        raise ValueError("prelude: no room for the tunnel's rise (%d sections, from "
                         "%.1f to %.1f)" % (rise_room, bottom, target))
    flat = count - stub - EXIT_STUB - len(down) - len(up)
    grades = [0] * stub + [-g_ for g_ in down] + [0] * flat + up + [0] * EXIT_STUB
    # Les galeries : les sections de même pente bout à bout
    galleries = []
    z = FLOOR_H
    yy = gate_y
    k = 0
    while k < len(grades):
        j = k
        while j < len(grades) and grades[j] == grades[k]:
            j += 1
        n = j - k
        zb = z + run * grades[k] * n
        yb = yy - n * SECTION
        galleries.append(((x, yy, z), (x, yb, zb)))
        z, yy, k = zb, yb, j
    exit_floor = z
    print("prelude: tunnel sections %d (gate %d, edge %d), grades %s, exit floor %.1f "
          "(target %.1f)" % (count, gate_y, edge_y, grades, exit_floor, target))
    grade = (FLOOR_H - bottom) / (len(down) * SECTION)
    return {"galleries": galleries, "gate": (x, gate_y), "exit": (x, exit_y),
            "drop_grade": grade, "coast": land_y, "exit_floor": exit_floor,
            "edge": edge_y, "sections": count, "grades": grades}


def _floor_at(galleries, y):
    """Le plancher du tunnel à la hauteur y de l'axe (px)"""
    for (ax, ay, az), (bx, by, bz) in galleries:
        lo, hi = min(ay, by), max(ay, by)
        if lo <= y <= hi:
            return az + (bz - az) * (ay - y) / (ay - by)
    return float("nan")


def sea_passage(plan):
    """island.json's `seaPassages` entry (hub-water.ts) : le tunnel sous la mer, une
    boîte par section (px : x0, y0, x1, y1) et la hauteur sous laquelle la caméra y est
    dans le tube (le haut de sa coque, PASSAGE_TOP au-dessus du plus haut de son
    plancher), plus une devant chaque portail (la caméra qui regarde dedans) : tant
    qu'elle est dans l'une, la mer (ses vagues, son plan) n'est pas dessinée au-dessus
    du tunnel (au niveau de la mer, elle coupait le tube : le « drap blanc »)"""
    x = TUNNEL_X
    half = PASSAGE_HALF
    parts = []
    for (ax, ay, az), (bx, by, bz) in plan["galleries"]:
        count = int(round(abs(ay - by) / SECTION))
        for k in range(count):
            y0 = ay + (by - ay) * k / count
            y1 = ay + (by - ay) * (k + 1) / count
            top = max(az + (bz - az) * k / count, az + (bz - az) * (k + 1) / count)
            parts.append([int(x - half), int(min(y0, y1)), int(x + half),
                          int(max(y0, y1)), int(math.ceil(top + PASSAGE_TOP))])
    gy, ey = plan["gate"][1], plan["exit"][1]
    for y0, y1, z in ((gy, gy + PASSAGE_APPROACH, FLOOR_H),
                      (ey - PASSAGE_APPROACH, ey, plan["exit_floor"])):
        parts.append([int(x - half), int(y0), int(x + half), int(y1),
                      int(math.ceil(z + PASSAGE_APPROACH_TOP))])
    return parts


def lay_tunnel(h, fin, attrs, cell, props, prop_types, plan, seed):
    """Le tunnel (voir le module) : le sol au-dessus du tube relevé à COVER px au moins
    (sur l'anneau et la butte : ils y sont), les faces des portails (le sol au-dessus
    d'eux ramené à HEAD px du plancher, remontant derrière), la bande des portails
    (A_PORTAL) et le tube (A_TUNNEL) ; les portails et les sections. Renvoie (props,
    les galeries pour island.json)"""
    gal = plan["galleries"]
    x = TUNNEL_X
    y_top, y_bot = plan["exit"][1], plan["gate"][1]
    j0 = int((y_top - 200) // cell)
    j1 = int((y_bot + 200) // cell) + 1
    i0 = int((x - 240) // cell)
    i1 = int((x + 240) // cell) + 1
    jj, ii = np.mgrid[j0:j1, i0:i1]
    X, Y = ii * float(cell), jj * float(cell)
    s = X - x
    sub = h[j0:j1, i0:i1]
    floor = np.vectorize(lambda yy: _floor_at(gal, yy))(Y)
    tube = (Y >= y_top) & (Y <= y_bot) & (np.abs(s) <= TUBE_HALF)
    # (le sol au-dessus du tube : jamais moins de COVER px au-dessus du plancher, sauf
    # la mer : son fond reste à 0, le plancher est assez bas sous elle)
    sea = (fin["sea"] | (fin["water"] & (fin["biome"] == 0)))[j0:j1, i0:i1]
    low = tube & ~sea & np.isfinite(floor) & (sub < floor + COVER)
    raised = int(low.sum())
    sub[:] = np.where(low, floor + COVER, sub)
    # (sous la butte, côté marais : ce dos relevé fondu sur les côtés, RIDGE_SIDE px
    # par px, pas un mur au bord de la bande)
    ridge = (Y < plan["coast"]) & (Y >= y_top) & ~sea & ~tube
    need = floor + COVER - (np.abs(s) - TUBE_HALF) * RIDGE_SIDE
    sub[:] = np.where(ridge & np.isfinite(need) & (sub < need), need, sub)
    # Les faces des portails : la porte (vers le sud, son sens de sortie +y), la sortie
    # (vers le nord, -y) ; devant, le sol au plancher (la terrasse, le fond de la
    # cuvette) ; au-dessus, le mur de tête
    before, after, half = STRIP
    strips = np.zeros(sub.shape, bool)
    # (la porte de la cuvette : sa paroi reste à pic autour du mur de tête, entaillée
    # devant elle jusqu'au bord du fond (la porte ramenée à un nombre entier de
    # sections : tunnel_plan), ses côtés à pic ; la sortie : une tranchée dans la butte)
    for (px, py), out, z, side, reach, cut in (
            (plan["gate"], 1.0, FLOOR_H, GATE_SIDE,
             plan["edge"] - plan["gate"][1] + cell, CUT_HALF),
            (plan["exit"], -1.0, plan["exit_floor"], SIDE, TERRACE_LEN, TERRACE_HALF)):
        t_out = (Y - py) * out
        inward = -t_out
        cap = z + HEAD + (np.maximum(0, inward - after) +
                          np.maximum(0, np.abs(s) - HEAD_HALF)) * side
        face = (inward >= 0) & (sub > cap) & ~sea
        sub[:] = np.where(face, cap, sub)
        # (devant : le plancher sur CUT_HALF px de part et d'autre, ses côtés à SIDE px
        # par px ; jusqu'où le sol rejoint le plancher)
        front = (t_out >= 0) & (t_out <= reach) & ~sea
        lim = np.maximum(0.0, np.abs(s) - cut) * side
        moved = np.clip(sub - z, -lim, lim) + z
        sub[:] = np.where(front, moved, sub)
        strips |= (np.abs(s) <= half) & (t_out <= before) & (t_out >= -after)
    a = attrs[j0:j1, i0:i1]
    a[:] = a | np.where(tube & ~strips, A_TUNNEL, 0).astype(np.uint8) | \
        np.where(strips, A_PORTAL, 0).astype(np.uint8)
    keep = np.zeros(h.shape, bool)
    keep[j0:j1, i0:i1] = tube | strips
    fin["keep"] = fin["keep"] | keep if "keep" in fin else keep
    # Les plantes sur la bande et devant les portails enlevées
    t_portal = prop_types.index("tunnel")
    t_section = prop_types.index("tunnelsection")

    def cleared(p):
        return abs(p[1] - x) <= HEAD_HALF + 12 and y_top - 240 <= p[2] <= y_bot + 240

    kept = [p for p in props if not cleared(p)]
    removed = len(props) - len(kept)
    new = [[t_portal, int(round(plan["gate"][0])), int(round(plan["gate"][1])), 100,
            int(round(facing(0, 1)))],
           [t_portal, int(round(plan["exit"][0])), int(round(plan["exit"][1])), 100,
            int(round(facing(0, -1)))]]
    rng = np.random.default_rng(seed)
    lamp = int(rng.integers(0, 2))
    count_all = 0
    for (ax, ay, az), (bx, by, bz) in gal:
        length = math.hypot(bx - ax, by - ay)
        # (des sections pleines, toutes de SECTION px à l'échelle 100 : le même profil
        # d'un bout à l'autre, bout à bout sans chevauchement ni jour)
        count = int(round(length / SECTION))
        grade = (bz - az) / length
        rot = int(round(facing(bx - ax, by - ay))) % 360
        for k in range(count):
            f = (k + 0.5) / count
            variant = LAMP if (count_all + k) % 2 == lamp else 0
            hue = slope_hue(variant, grade) if abs(grade) > 1e-6 else variant
            new.append([t_section, int(round(ax + (bx - ax) * f)),
                        int(round(ay + (by - ay) * f)), 100, rot, hue])
        count_all += count
    tunnels = []
    for k, ((ax, ay, az), (bx, by, bz)) in enumerate(gal):
        entry = {"a": [int(round(ax)), int(round(ay)), round(az, 1)],
                 "b": [int(round(bx)), int(round(by)), round(bz, 1)],
                 "half": DRIVE_HALF, "width": TUBE_HALF, "open": True, "roof": ROOF,
                 "shut": [k > 0, k < len(gal) - 1]}
        if k == 0:
            entry["lock"] = "prelude"
        tunnels.append(entry)
    print("prelude: tunnel %d galleries (%d, %d) to (%d, %d), %d px, %.1f %% down, "
          "%d %% up, floor %.0f px under the sea; %d points raised over it, %d "
          "sections, %d props removed" % (
              len(gal), plan["gate"][0], plan["gate"][1], plan["exit"][0],
              plan["exit"][1], plan["gate"][1] - plan["exit"][1],
              plan["drop_grade"] * 100, max(plan["grades"]), TUBE_FLOOR, raised,
              count_all, removed))
    return kept + new, tunnels


# ---------------------------------------------------------------------------
# La butte du Belvédère, sa route, son sentier
# ---------------------------------------------------------------------------

def _embank(h, fin, attrs, cell, line, z0, grade, half, flat=0.0):
    """Un remblai le long de `line` (px) : de z0 à son départ, descendant de `grade`
    jusqu'au sol ; plat sur `half` px de part et d'autre, ses côtés à EMBANK_SIDE px
    par px ; jamais sur la mer ; le sol seulement relevé"""
    from sandstone_biome import _dense
    from scipy.spatial import cKDTree
    path, s = _dense(line, 4.0)
    prof = z0 - grade * np.maximum(0.0, s - flat)
    keep = prof > 0
    path, prof = path[keep], prof[keep]
    if len(path) == 0:
        return np.zeros(h.shape, bool)
    reach = half + z0 / EMBANK_SIDE + 2 * cell
    j0, j1 = int((path[:, 1].min() - reach) // cell), int((path[:, 1].max() + reach) // cell) + 1
    i0, i1 = int((path[:, 0].min() - reach) // cell), int((path[:, 0].max() + reach) // cell) + 1
    yy, xx = np.mgrid[j0:j1, i0:i1] * float(cell)
    d, k = cKDTree(path).query(np.c_[xx.ravel(), yy.ravel()])
    d, k = d.reshape(xx.shape), k.reshape(xx.shape)
    need = prof[k] - np.maximum(0.0, d - half) * EMBANK_SIDE
    sub = h[j0:j1, i0:i1]
    sea = fin["sea"][j0:j1, i0:i1]
    up = ~sea & (need > sub)
    sub[:] = np.where(up, need, sub)
    # (plus de mare du marais sous lui)
    fin["water"][j0:j1, i0:i1] &= ~up
    a = attrs[j0:j1, i0:i1]
    attrs[j0:j1, i0:i1] = np.where(up, a & ~np.uint8(A_WATER | 0x0c), a)
    out = np.zeros(h.shape, bool)
    out[j0:j1, i0:i1] = up
    return out


def raise_mound(h, fin, attrs, biomes_fin, names, cell, roads, plan):
    """La butte sur la côte du marais (voir le module) : son relief (au moins COVER px
    au-dessus de la montée du tunnel), son biome (le grès, comme l'île d'en face), plus
    d'eau du marais dessous. Renvoie (les chemins : [(points px, demi-largeur, style)],
    les points sous eux, la zone de la butte)"""
    win, Xc, Yc = _grid(MOUND_WINDOW)
    X, Y = Xc * cell, Yc * cell
    mx, my, rx, ry, top = MOUND
    d = np.hypot((X - mx) / rx, (Y - my) / ry)
    dome = top * _smoothstep((1 - d) / 0.45)
    dome = np.minimum(dome, MOUND_TOP + (top - MOUND_TOP) * _smoothstep((0.25 - d) / 0.25))
    sub = h[win]
    sea = fin["sea"][win] | (fin["water"][win] & (fin["biome"][win] == 0))
    mound = (dome > sub + 1.0) & ~sea
    new = np.where(mound, dome, sub)
    h[win] = new
    # (plus d'eau sous la butte ni sur son pourtour : les mares du marais comblées)
    pad = ndimage.binary_dilation(mound, iterations=2) & ~sea
    wet = fin["water"][win] & pad
    h[win] = np.where(wet, np.maximum(h[win], 9.0), h[win])
    fin["water"][win] = np.where(pad, False, fin["water"][win])
    a = attrs[win]
    attrs[win] = np.where(pad, a & ~np.uint8(A_WATER | 0x0c), a)
    # (son sol reste celui du marais : l'aire du marais et son nom où ils étaient)
    zone = np.zeros(h.shape, bool)
    zone[win] = mound | pad
    # La route : de la terrasse de sortie à la route du marais (le point de route le
    # plus proche de ROAD_TO), le sentier jusqu'au sommet
    from sandstone_biome import _lay
    ex, ey = plan["exit"]
    best = None
    for road in roads:
        for p in road:
            dd = math.hypot(p[0] - ROAD_TO[0], p[1] - ROAD_TO[1])
            if best is None or dd < best[0]:
                best = (dd, (float(p[0]), float(p[1])))
    # (la route quitte la corniche par son bord est, loin du labo, et descend vers le
    # nord : son remblai, du plancher de la sortie au marais à DESCENT_GRADE, levé
    # avant qu'elle soit posée ; plat sur la corniche)
    start = (ex, ey - 40)
    line = [start] + [(ex + dx, ey + dy) for dx, dy in ROAD_BENDS] + [best[1]]
    on_terrace = TERRACE_HALF + 38
    zone |= _embank(h, fin, attrs, cell, line, plan["exit_floor"], DESCENT_GRADE,
                    ROAD_HALF + 10, flat=on_terrace)
    ways, under = [], np.zeros(h.shape, bool)
    # (les mares du marais sous la route et à ses abords comblées : la route sur la
    # terre ferme, pas de ruban sur l'eau)
    from sandstone_biome import _dense
    dense, _ = _dense(line, 8.0)
    from scipy.spatial import cKDTree
    fj0, fj1 = int(dense[:, 1].min() // cell) - 6, int(dense[:, 1].max() // cell) + 7
    fi0, fi1 = int(dense[:, 0].min() // cell) - 6, int(dense[:, 0].max() // cell) + 7
    yy, xx = np.mgrid[fj0:fj1, fi0:fi1] * float(cell)
    dd, _ = cKDTree(dense).query(np.c_[xx.ravel(), yy.ravel()])
    near = dd.reshape(xx.shape) < ROAD_HALF + 4 * cell
    pond = near & fin["water"][fj0:fj1, fi0:fi1] & ~fin["sea"][fj0:fj1, fi0:fi1] & \
        (fin["biome"][fj0:fj1, fi0:fi1] != 0)
    filled = int(pond.sum())
    h[fj0:fj1, fi0:fi1] = np.where(pond, np.maximum(h[fj0:fj1, fi0:fi1], 11.0),
                                   h[fj0:fj1, fi0:fi1])
    fin["water"][fj0:fj1, fi0:fi1] &= ~pond
    a = attrs[fj0:fj1, fi0:fi1]
    attrs[fj0:fj1, fi0:fi1] = np.where(pond, a & ~np.uint8(A_WATER | 0x0c), a)
    zone[fj0:fj1, fi0:fi1] |= pond
    print("prelude: the Belvedere's road from (%d, %d) to (%d, %d), %d pond points "
          "filled" % (start[0], start[1], best[1][0], best[1][1], filled))
    u, pts = _lay(h, attrs, cell, line, ROAD_HALF, 0.2, 5.0, True)
    under |= u
    ways.append((pts, ROAD_HALF, "road"))
    u, pts = _lay(h, attrs, cell, TRAIL, TRAIL_HALF, 0.32, 1.5, False)
    under |= u
    ways.append((pts, TRAIL_HALF, "trail"))
    return ways, under, zone


# ---------------------------------------------------------------------------
# Les décors, le mentor
# ---------------------------------------------------------------------------

def _free(taken, x, y, r):
    k = (int(x // 128), int(y // 128))
    for dk in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1),
               (-1, 1)):
        for tx, ty, tr in taken.get((k[0] + dk[0], k[1] + dk[1]), ()):
            if math.hypot(tx - x, ty - y) < r + tr:
                return False
    taken.setdefault(k, []).append((x, y, r))
    return True


def _keep_clear(x, y):
    """(x, y) sur une leçon, une arène, le départ ou le chemin du tunnel (px)"""
    for sx, sy, r in _flat_spots():
        if math.hypot(x - sx, y - sy) < r + 50:
            return True
    if abs(x - TUNNEL_X) < 120 and y < GUARDIAN[1]:
        return True
    return False


def dress(props, prop_types, h, attrs, z, mound, under, cell, seed):
    """Les décors de l'île et de la butte (voir le module), le mentor. Renvoie les
    décors et le personnage pour island.json"""
    t = {n: prop_types.index(n) for n in ("sandstoneprop", "grass", "flowers", "fern",
                                          "bush", "villager")}
    small = {prop_types.index(n) for n in SMALL if n in prop_types}
    clear = mound | ndimage.binary_dilation(under, iterations=2)
    kept = []
    for p in props:
        j, i = int(round(p[2] / cell)), int(round(p[1] / cell))
        if 0 <= j < h.shape[0] and 0 <= i < h.shape[1] and (
                z["zone"][j, i] or (clear[j, i] and p[0] in small)):
            continue
        kept.append(p)
    props = kept
    water = (attrs & A_WATER) > 0
    taken = {}
    new = []
    for x, y, scale in NEEDLES:
        new.append([t["sandstoneprop"], int(x), int(y), scale,
                    int(local_uniform(seed, int(x), int(y), n=1)[0] * 360), NEEDLE])
        _free(taken, x, y, 24 * scale / 100 + 10)
    j0, j1, i0, i1 = WINDOW
    zone, rim, floor, wall = z["zone"], z["rim"], z["floor"], z["wall"]
    for gy in range(j0 * cell // STEP, j1 * cell // STEP + 1):
        for gx in range(i0 * cell // STEP, i1 * cell // STEP + 1):
            u = local_uniform(seed + 1, gx, gy, n=6)
            x = (gx + 0.5 + (u[0] - 0.5) * 0.8) * STEP
            y = (gy + 0.5 + (u[1] - 0.5) * 0.8) * STEP
            j, i = int(round(y / cell)), int(round(x / cell))
            if not (j0 <= j < j1 and i0 <= i < i1) or not zone[j, i]:
                continue
            if water[j, i] or wall[j, i] or _keep_clear(x, y):
                continue
            fill = PINE_FILL[0] if rim[j, i] else (PINE_FILL[1] if floor[j, i] else 0)
            if u[2] < fill:
                scale = int(75 + u[3] * 60)
                if _free(taken, x, y, 6 * scale / 100 + 8):
                    new.append([t["sandstoneprop"], int(round(x)), int(round(y)), scale,
                                int(u[5] * 360), PINE])
                continue
            if u[2] < fill + 0.03 and rim[j, i]:
                scale = int(60 + u[3] * 70)
                if _free(taken, x, y, 12 * scale / 100):
                    new.append([t["sandstoneprop"], int(round(x)), int(round(y)), scale,
                                int(u[5] * 360), BOULDER])
                continue
            if u[2] < fill + GRASS_FILL:
                kind = ("grass", "flowers", "fern", "bush")[int(u[4] * 4) % 4]
                if _free(taken, x, y, 5):
                    new.append([t[kind], int(round(x)), int(round(y)),
                                int(70 + u[3] * 50), int(u[5] * 360), 0])
    # (la butte : quelques pins de grès, une barrière au belvédère)
    mx, my, rx, ry, _ = MOUND
    for k, (dx, dy) in enumerate(((-150, -60), (160, -120), (-120, 190), (140, 230),
                                  (-40, 300), (60, -280))):
        new.append([t["sandstoneprop"], int(mx + dx), int(my + dy), 110 + 8 * k,
                    (k * 67) % 360, PINE])
    # (la corniche du belvédère devant la sortie : une barrière sur son bord ouest, son
    # bord nord au-dessus du vide, son bord est hors du passage de la route)
    edge = TERRACE_HALF + 6
    north = EXIT_Y - TERRACE_LEN + 8
    for k in range(5):
        new.append([t["sandstoneprop"], int(TUNNEL_X - edge), int(EXIT_Y - 34 - 26 * k),
                    100, 90, FENCE])
    for k in range(6):
        new.append([t["sandstoneprop"], int(TUNNEL_X - 65 + 26 * k), int(north), 100, 0,
                    FENCE])
    for y in (EXIT_Y - 34, north + 14):
        new.append([t["sandstoneprop"], int(TUNNEL_X + edge), int(y), 100, 90, FENCE])
    # Le mentor, tourné vers le départ
    mx, my = MENTOR["at"]
    rot = int(round(facing(SPAWN[0] - mx, SPAWN[1] - my))) % 360
    new.append([t["villager"], int(mx), int(my), MENTOR_SCALE, rot])
    npc = {"id": MENTOR["id"], "name": MENTOR["name"], "lines": MENTOR["lines"],
           "x": int(mx), "y": int(my),
           "head": round(VILLAGER_TOP * UNIT * MENTOR_SCALE / 100, 1),
           "view": [int(SPAWN[0]), int(SPAWN[1])]}
    print("prelude: %d props (%d pines)" % (
        len(new), sum(1 for p in new if p[0] == t["sandstoneprop"] and p[5] == PINE)))
    return props + new, npc


# ---------------------------------------------------------------------------
# Le hameau au pied de la corniche (« Le Bout-du-Tunnel »)
# ---------------------------------------------------------------------------

#: Les décors gardés dans le hameau (le reste, plantes et petites choses, enlevé)
HAMLET_KEEP = {"tunnel", "tunnelsection", "sandstoneprop", "laboprop", "villager"}


class _Frame:
    """Le repère d'une maison (gardens.py Frame) : px de la carte depuis (u, v), u le
    long de sa façade, v derrière elle"""

    def __init__(self, x, y, rot):
        r = math.radians(rot)
        self.x, self.y, self.rot = x, y, rot
        self.back = (math.sin(r), math.cos(r))
        self.side = (math.cos(r), -math.sin(r))

    def at(self, u, v):
        return (self.x + u * self.side[0] + v * self.back[0],
                self.y + u * self.side[1] + v * self.back[1])

    def cells(self, u0, u1, v0, v1, cell, shape):
        """Les points (j, i) du rectangle (u, v), et ceux de son pourtour à `ring` près"""
        corners = [self.at(u, v) for u in (u0, u1) for v in (v0, v1)]
        xs, ys = [c[0] for c in corners], [c[1] for c in corners]
        j0, j1 = int(min(ys) // cell) - 1, int(max(ys) // cell) + 2
        i0, i1 = int(min(xs) // cell) - 1, int(max(xs) // cell) + 2
        jj, ii = np.mgrid[max(0, j0):min(shape[0], j1), max(0, i0):min(shape[1], i1)]
        dx, dy = ii * cell - self.x, jj * cell - self.y
        u = dx * self.side[0] + dy * self.side[1]
        v = dx * self.back[0] + dy * self.back[1]
        inside = (u >= u0) & (u <= u1) & (v >= v0) & (v <= v1)
        return jj[inside], ii[inside]


def hamlet(h, fin, attrs, cell, props, prop_types, seed):
    """Le hameau au pied de la corniche (HAMLET_*) : sa place et son puits, sa ruelle
    depuis la route de la corniche, cinq maisons du village tournées vers le puits (le
    sol aplani dessous), leur jardin clos derrière (potager, arbre fruitier, banc,
    corde à linge...), une lanterne sur la place, un panneau « vers le village » au coin
    de la ruelle. Les plantes du marais enlevées dessous. Renvoie (les décors, le chemin
    [(points px, demi-largeur, style)], les points changés)"""
    from sandstone_biome import _dense, _lay
    from scipy.spatial import cKDTree
    sx, sy, sr = HAMLET_SQUARE
    t = {n: prop_types.index(n) for n in (
        "house", "house2", "cottage", "well", "fence", "hedge", "croprow", "potager",
        "gardenprop", "lamppost", "signpost")}
    keep = {prop_types.index(n) for n in HAMLET_KEEP if n in prop_types}
    lane, _ = _dense(HAMLET_LANE, 4.0)
    tree = cKDTree(lane)
    kept, removed = [], 0
    for p in props:
        if p[0] not in keep and (math.hypot(p[1] - sx, p[2] - sy) < HAMLET_CLEAR or
                                 tree.query([p[1], p[2]])[0] < LANE_CLEAR):
            removed += 1
            continue
        kept.append(p)
    props = kept
    wet = (attrs & (A_WATER | A_BRIDGE | A_LAVA)) > 0
    before = h.copy()
    # La ruelle, de la route à la place (un chemin de terre, sur le relief lissé)
    _, pts = _lay(h, attrs, cell, HAMLET_LANE, HAMLET_LANE_HALF, 0.2, 3.0, False)
    # La place : aplanie à son milieu, fondue sur trois cellules
    j0, j1 = int((sy - sr) // cell) - 4, int((sy + sr) // cell) + 5
    i0, i1 = int((sx - sr) // cell) - 4, int((sx + sr) // cell) + 5
    jj, ii = np.mgrid[j0:j1, i0:i1]
    d = np.hypot(ii * cell - sx, jj * cell - sy)
    level = float(np.median(h[j0:j1, i0:i1][d <= sr]))
    k = _smoothstep((d - sr) / (3 * cell))
    sub = h[j0:j1, i0:i1]
    sub[:] = np.where(wet[j0:j1, i0:i1], sub, level + (sub - level) * k)
    new = []

    def put(kind, x, y, scale, rot, variant=None):
        p = [t[kind], int(round(x)), int(round(y)), int(round(scale)), int(round(rot)) % 360]
        if variant is not None:
            p.append(int(variant))
        new.append(p)

    def along(ax, ay, bx, by):
        """La rotation qui pose l'axe x d'une section de a vers b (gardens.py along)"""
        return math.degrees(math.atan2(-(by - ay), bx - ax))

    gardens = 0
    for n, (kind, x, y, scale) in enumerate(HAMLET_HOUSES):
        rot = facing(sx - x, sy - y)
        f = _Frame(x, y, rot)
        hx, hy = (v * PROP_K * scale / 100 for v in HAMLET_FOOTPRINTS[kind])
        # (le sol sous la maison aplani à sa médiane, son pourtour fondu à moitié)
        cj, ci = f.cells(-hx - cell, hx + cell, -hy - cell, hy + cell, cell, h.shape)
        target = float(np.median(h[cj, ci]))
        rj, ri = f.cells(-hx - 3 * cell, hx + 3 * cell, -hy - 3 * cell, hy + 3 * cell,
                         cell, h.shape)
        dry = ~wet[rj, ri]
        h[rj[dry], ri[dry]] = h[rj[dry], ri[dry]] * 0.5 + target * 0.5
        h[cj, ci] = target
        put(kind, x, y, scale, rot)
        # Son jardin derrière : clos (une haie, une clôture, l'une après l'autre), le mur
        # de la maison sur son devant ; raccourci tant qu'il touche l'eau
        depth, more = HAMLET_GARDEN
        u0, u1, v0 = -hx - more, hx + more, hy + 4
        while depth >= 30:
            gj, gi = f.cells(u0 - 4, u1 + 4, v0, v0 + depth + 4, cell, h.shape)
            if not wet[gj, gi].any():
                break
            depth -= 6
        if depth < 30:
            continue
        gardens += 1
        v1 = v0 + depth
        fence = "hedge" if n % 2 == 0 else "fence"
        corners = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
        for side in range(4):
            (au, av), (bu, bv) = corners[side], corners[(side + 1) % 4]
            ax, ay = f.at(au, av)
            bx, by = f.at(bu, bv)
            length = math.hypot(bx - ax, by - ay)
            m = max(1, round(length / 18))
            for q in range(m):
                s = (q + 0.5) / m
                u = au + (bu - au) * s
                # (le mur de la maison ferme le côté qui le longe)
                if side == 0 and abs(u) < hx + 2:
                    continue
                put(fence, ax + (bx - ax) * s, ay + (by - ay) * s,
                    100 / PROP_K * (length / m) / 16, along(ax, ay, bx, by))
        # (le potager sur une moitié : ses rangs le long de la façade ; l'arbre fruitier
        # et un banc, une balançoire ou une corde à linge sur l'autre)
        u = local_uniform(seed, int(x), int(y), n=4)
        left = u[0] < 0.5
        pu0, pu1 = (u0 + 7, -2) if left else (2, u1 - 7)
        row_rot = math.degrees(math.atan2(-f.side[1], f.side[0]))
        rows = 0
        vv = v0 + 10
        while vv < v1 - 6:
            a = pu0 + 9
            while a < pu1 - 8:
                cx, cy = f.at(a, vv)
                if rows == 1 and u[1] < 0.5:
                    put("potager", cx, cy, 64, row_rot, 1)
                else:
                    put("croprow", cx, cy, 64, row_rot, (n + rows) % 4)
                a += 17
            vv += 11
            rows += 1
        ou0, ou1 = (2, u1 - 7) if left else (u0 + 7, -2)
        tx, ty = f.at(ou0 + (ou1 - ou0) * 0.5, v0 + depth * 0.62)
        put("gardenprop", tx, ty, 96, u[2] * 360, 8)
        bx, by = f.at(ou0 + (ou1 - ou0) * 0.5, v0 + 10)
        put("gardenprop", bx, by, 92, rot + 90, (1, 2, 4)[n % 3])
        if u[3] < 0.5 and depth >= 44:
            cx, cy = f.at((pu0 + pu1) / 2, v0 + depth * 0.5)
            put("potager", cx, cy, 80, rot + 180, 4)
    # La place : le puits, la lanterne, un banc ; le panneau au coin de la ruelle (sa
    # flèche vers le nord, le long de la route de la corniche)
    put("well", sx, sy, 110, 0)
    lx, ly, ls = HAMLET_LAMP
    put("lamppost", lx, ly, ls, 200)
    bx, by = sx - 4, sy + sr - 6
    put("gardenprop", bx, by, 96, 180, 2)
    gx, gy = HAMLET_SIGN
    put("signpost", gx, gy, 104, 8, SIGN_POST)
    put("signpost", gx, gy, 104, facing(0, -1),
        SIGN_LEVEL + 0 * SIGN_SITE + HAMLET_VILLAGE_KM * SIGN_KM)
    changed = np.abs(h - before) > 0.01
    print("prelude: hamlet « %s » at (%d, %d), %d houses, %d gardens, %d props (%d "
          "removed), %d points changed" % (
              HAMLET_NAME, sx, sy, len(HAMLET_HOUSES), gardens, len(new), removed,
              int(changed.sum())))
    return props + new, [(pts, HAMLET_LANE_HALF, "trail")], changed


def falls(props, prop_types, h, attrs, z, cell, seed):
    """La cascade de l'anneau dans l'étang (waterfalls.py lay_fall)"""
    from waterfalls import lay_fall
    water = ((attrs & A_WATER) > 0) & ((attrs & (A_BRIDGE | A_LAVA)) == 0)
    rng, mist_rng = (np.random.default_rng(seed + k) for k in (0, 1))
    f = z["fall"]
    placed, fall = lay_fall(h, water, cell, f["lip"], np.asarray(f["way"]), prop_types,
                            rng, mist_rng)
    print("prelude: fall %s" % (fall,))
    return props + placed, ([fall] if fall else [])


# ---------------------------------------------------------------------------
# Les leçons : leurs parcours pour le moteur
# ---------------------------------------------------------------------------

def _rot(dx, dy):
    """Le cap du kart (degrés) d'un vecteur de la carte (challenge-courses.ts rotationOf)"""
    return math.degrees(math.atan2(dx, dy)) % 360


def lessons(h, cell):
    """Les parcours des leçons (challenge-courses.ts : DriftCourse, JumpCourse) et les
    places du stand de tir, de l'arène, du départ, du tunnel (px, hauteurs du sol)"""
    def z(x, y):
        return round(float(_bilinear(h, cell, x, y)[0]), 1)

    cx, cy, rx, ry = DRIFT_LOOP
    gates = []
    for deg in DRIFT_ANGLES:
        a = math.radians(deg)
        x, y = cx + rx * math.cos(a), cy + ry * math.sin(a)
        # (le sens : l'angle croît, y vers le bas — dans le sens des aiguilles d'une
        # montre vu de haut)
        tx, ty = -rx * math.sin(a), ry * math.cos(a)
        gates.append({"x": round(x), "y": round(y), "z": z(x, y),
                      "rotation": round(_rot(tx, ty)), "half": DRIFT_HALF})
    a0 = -math.pi / 2
    # (le départ : le haut de la boucle, entre la dernière porte et la première)
    sx, sy = cx + rx * math.cos(a0), cy + ry * math.sin(a0)
    drift = {"start": {"x": round(sx), "y": round(sy), "rotation": 90}, "gates": gates}
    fx, fy = JUMP_FOOT
    wx, wy = JUMP_WAY
    bx, by = fx + wx * RAMP_LENGTH, fy + wy * RAMP_LENGTH
    targets = []
    for ahead, side, r, mult in JUMP_TARGETS:
        # (à droite du cap positif : la carte a y vers le bas)
        x, y = bx + wx * ahead - wy * side, by + wy * ahead + wx * side
        targets.append({"x": round(x), "y": round(y), "z": z(x, y), "r": r, "mult": mult})
    zf = z(fx, fy)
    jump = {"start": {"x": round(fx - wx * JUMP_RUN), "y": round(fy - wy * JUMP_RUN),
                      "rotation": round(_rot(wx, wy))},
            "ramp": {"a": [round(fx), round(fy), zf],
                     "b": [round(bx), round(by), round(zf + RAMP_HEIGHT, 1)],
                     "half": RAMP_HALF},
            "targets": targets}
    return {"drift": drift, "jump": jump}


def write_courses(courses, places, path=COURSES_TS):
    """Les parcours et les places des leçons pour le moteur (prelude-courses.data.ts)"""
    body = json.dumps(courses, ensure_ascii=False, separators=(",", ":"))
    spots = json.dumps(places, ensure_ascii=False, separators=(",", ":"))
    text = (
        "// Généré par tools/hub/kermesse.py (prelude_island.py write_courses) : ne pas\n"
        "// modifier à la main.\n"
        "/* eslint-disable */\n"
        "import type { RegionCourses } from \"../challenges/challenge-courses\";\n"
        "import type { PreludePlaces } from \"./prelude-catalog\";\n\n"
        "/** Les parcours des leçons du prélude : portes de drift, tremplin et cibles */\n"
        "export const PRELUDE_COURSES: RegionCourses = %s;\n\n"
        "/** Les places du prélude : départ, mentor, leçons, arènes, tunnel, belvédère */\n"
        "export const PRELUDE_PLACES: PreludePlaces = %s;\n" % (body, spots))
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write(text)


# ---------------------------------------------------------------------------
# Tout, dans l'ordre (island1_map.py export)
# ---------------------------------------------------------------------------

def build(fin, hq, attrs, biomes, shore, props, prop_types, names, roads, cell,
          height_unit, seed, shore_field, wade_levels, wade_bits, ford_level=None,
          write=True):
    """L'île du prélude, sa butte et son tunnel, dans l'ordre (voir le module).
    Renvoie un dict : hq, attrs, biomes, shore, props, ways, tunnels, arenas (les
    combats : stand de tir, gardien), npc (le mentor), prelude (island.json), zone"""
    from road_surface import even_roads
    from sandstone_biome import _grown
    h = hq * height_unit
    # (le labo toxique et sa marge : jamais touchés, remis à la fin)
    lx0, ly0, lx1, ly1, lm = LAB_BOX
    lab = (slice(int((ly0 - lm) // cell), int((ly1 + lm) // cell) + 1),
           slice(int((lx0 - lm) // cell), int((lx1 + lm) // cell) + 1))
    lab_h = h[lab].copy()
    z = raise_island(h, fin, names, cell, seed)
    attrs = np.where(z["zone"], fin["attrs"], attrs).astype(np.uint8)
    plan = tunnel_plan(h, fin, cell)
    mound_win = MOUND_WINDOW
    ways, under, mound = raise_mound(h, fin, attrs, biomes, names, cell, roads, plan)
    props, npc = dress(props, prop_types, h, attrs, z, mound, under, cell, seed + 20)
    props, tunnels = lay_tunnel(h, fin, attrs, cell, props, prop_types, plan, seed + 10)
    props, laid_falls = falls(props, prop_types, h, attrs, z, cell, seed + 30)
    props, lane, _ = hamlet(h, fin, attrs, cell, props, prop_types, seed + 40)
    ways = ways + lane
    even_roads(h, attrs, cell, [w[0] for w in ways], [w[1] for w in ways],
               [w[2] for w in ways], props, prop_types)
    _despike(h, z["zone"] & ~z["water"] & ~fin["keep"], sea=fin["sea"])
    moved = int((np.abs(h[lab] - lab_h) > 0.01).sum())
    h[lab] = lab_h
    courses = lessons(h, cell)
    fin["h"] = np.where(np.isfinite(h), fin["h"] + (h - hq * height_unit), fin["h"])
    hq = np.round(h / height_unit).astype(np.int16)
    changed = z["zone"] | mound
    biomes = np.where(changed, fin["biome"], biomes).astype(np.uint8)
    # La ligne de côte et les hauts-fonds recalculés dans les deux fenêtres
    attrs = attrs.copy()
    shore = shore.copy()
    for (j0, j1, i0, i1) in (WINDOW, mound_win):
        pad = 12
        sub = (slice(j0 - pad, j1 + pad), slice(i0 - pad, i1 + pad))
        local = {k: (v[sub] if isinstance(v, np.ndarray) and v.shape[:2] == hq.shape
                     else v)
                 for k, v in fin.items() if k in ("water", "deck", "quay", "bridge",
                                                  "frozen")}
        new_shore = shore_field(local)
        inner = (slice(pad, -pad), slice(pad, -pad))
        shore[j0:j1, i0:i1] = new_shore[inner]
        a_sub = (attrs[sub] & ~np.uint8(0x0c)).astype(np.uint8)
        ford = None if ford_level is None else _grown(ford_level, hq.shape)[sub]
        wade = wade_levels(a_sub, hq[sub] * height_unit, fin["biome"][sub], names,
                           None if fin.get("quay") is None else
                           _grown(fin["quay"], hq.shape)[sub],
                           A_WATER, A_BRIDGE, A_LAVA, ford=ford)
        region = attrs[j0:j1, i0:i1]
        region[:] = (region & ~np.uint8(0x0c)) | wade_bits(wade)[inner]
        if fin.get("wade") is not None:
            fin["wade"][j0:j1, i0:i1] = wade[inner]
    fin["attrs"] = attrs
    gx, gy = plan["gate"]
    ex, ey = plan["exit"]
    xs = np.nonzero(z["zone"].any(axis=0))[0]
    ys = np.nonzero(z["zone"].any(axis=1))[0]
    box = [int(xs[0] * cell), int(ys[0] * cell), int(xs[-1] * cell), int(ys[-1] * cell)]
    arenas = [
        {"id": "prelude-range", "name": "Stand de tir", "zone": "prelude",
         "x": int(RANGE[0]), "y": int(RANGE[1]), "radius": int(RANGE[2]),
         "direction": 90},
        {"id": "gardien", "name": "Cuvette du Gardien", "zone": "prelude",
         "x": int(GUARDIAN[0]), "y": int(GUARDIAN[1]), "radius": int(GUARDIAN[2]),
         "direction": 0},
    ]
    places = {
        "box": box,
        "spawn": {"x": int(SPAWN[0]), "y": int(SPAWN[1]), "direction": SPAWN[2]},
        "mentor": {"x": int(MENTOR["at"][0]), "y": int(MENTOR["at"][1])},
        "range": {"x": int(RANGE[0]), "y": int(RANGE[1]), "radius": int(RANGE[2])},
        "guardian": {"x": int(GUARDIAN[0]), "y": int(GUARDIAN[1]),
                     "radius": int(GUARDIAN[2])},
        "gate": {"x": int(gx), "y": int(gy), "tunnel": 0},
        "exit": {"x": int(ex), "y": int(ey), "direction": 180},
        "belvedere": {"x": int(ex), "y": int(ey - BELVEDERE_AHEAD),
                      "z": round(float(plan["exit_floor"]), 1)},
        "length": int(gy - ey),
    }
    if write:
        write_courses(courses, places)
    print("prelude: island %s, floor %.0f px, rim ~%.0f px, gate (%d, %d), exit (%d, %d) "
          "at %.0f px, %d galleries; %d points kept under the lab" % (
              box, FLOOR_H, RIM, gx, gy, ex, ey, plan["exit_floor"], len(tunnels), moved))
    return {"hq": hq, "attrs": attrs, "biomes": biomes, "shore": shore, "props": props,
            "ways": ways, "tunnels": tunnels, "arenas": arenas, "npc": npc,
            "passage": sea_passage(plan),
            "prelude": places, "zone": z, "mound": mound, "falls": laid_falls}


# --- Le contrôle (check_island.py) ---------------------------------------------------

#: L'île au moins si grande (cellules) ; le fond de la cuvette à moins de FLAT_TOL px
#: du plat sous les arènes ; les murs de la cuvette au moins si hauts (px)
ZONE_MIN = 9000
FLAT_TOL = 3.0
WALL_MIN = 150.0


def check(info, h, attrs, biomes, props):
    """L'île du prélude d'une île exportée : (problèmes, rapport). Ses arènes plates, sa
    cuvette fermée (aucun chemin du fond au haut de l'anneau sans mur à pic), son tunnel
    couvert partout (la mer au-dessus : le plancher assez bas), ses deux portails, son
    mentor, la zone d'un seul tenant"""
    problems, report = [], {}
    cell = info["cell"]
    pre = info.get("prelude")
    if not pre:
        return ["prelude island: no `prelude` in island.json"], report
    ids = [b["id"] for b in info["biomes"]]
    j0, j1, i0, i1 = WINDOW
    win = (slice(j0, j1), slice(i0, i1))
    land = biomes[win] != ids.index("sea")
    lab, n = ndimage.label(land)
    cells = int(land.sum())
    if n != 1 or cells < ZONE_MIN:
        problems.append("prelude island: %d pieces, %d cells" % (n, cells))
    # (les arènes plates)
    flat = []
    for arena in [a for a in info.get("bosses", []) if a.get("zone") == "prelude"]:
        jj, ii = np.mgrid[0:h.shape[0], 0:h.shape[1]]
        r = int(math.ceil(arena["radius"] / cell))
        jc, ic = int(arena["y"] // cell), int(arena["x"] // cell)
        sub = h[jc - r:jc + r + 1, ic - r:ic + r + 1]
        yy, xx = np.mgrid[jc - r:jc + r + 1, ic - r:ic + r + 1]
        disc = np.hypot(xx * cell - arena["x"], yy * cell - arena["y"]) <= arena["radius"]
        spread = float(sub[disc].max() - sub[disc].min())
        flat.append("%s %.1f px" % (arena["id"], spread))
        if spread > FLAT_TOL * 2:
            problems.append("prelude island: the arena %s not flat (%.1f px)" % (
                arena["id"], spread))
    # (la cuvette fermée : du fond, on n'atteint pas le haut de l'anneau sans passer
    # une pente de plus de 70° — le kart ne monte pas plus raide, racer.service.ts)
    hw = np.asarray(h[win], float)
    gy, gx = np.gradient(hw, cell)
    steep = np.hypot(gx, gy) > math.tan(math.radians(68))
    sx, sy = pre["spawn"]["x"], pre["spawn"]["y"]
    seed_pt = (int(sy // cell) - j0, int(sx // cell) - i0)
    # (pas la bande du tunnel ni celle de ses portails : on y entre dans le tunnel)
    open_ground = land & ~steep & ((attrs[win] & (A_TUNNEL | A_PORTAL)) == 0)
    lab2, _ = ndimage.label(open_ground)
    basin = lab2 == lab2[seed_pt]
    basin_top = float(hw[basin].max())
    if basin_top > FLOOR_H + 40:
        problems.append("prelude island: the basin reaches %.0f px without a wall" %
                        basin_top)
    rim_h = float(np.percentile(hw[land & ~basin], 75)) if (land & ~basin).any() else 0
    if rim_h - FLOOR_H < WALL_MIN:
        problems.append("prelude island: its walls %.0f px high only" % (rim_h - FLOOR_H))
    # (le tunnel : ses galeries, le sol au-dessus du tube)
    tunnels = [t for t in info.get("tunnels", []) if t.get("lock") == "prelude"]
    gal = [t for t in info.get("tunnels", []) if abs(t["a"][0] - TUNNEL_X) < 2 and
           t.get("roof") is not None and abs(t["b"][0] - TUNNEL_X) < 2]
    if len(tunnels) != 1 or len(gal) < 5:
        problems.append("prelude island: %d locked galleries, %d galleries" % (
            len(tunnels), len(gal)))
    cover_min = math.inf
    under_sea = 0
    if gal:
        segs = [((t["a"][0], t["a"][1], t["a"][2]), (t["b"][0], t["b"][1], t["b"][2]))
                for t in gal]
        y_top = min(min(a[1], b[1]) for a, b in segs)
        y_bot = max(max(a[1], b[1]) for a, b in segs)
        for y in np.arange(y_top + STRIP[1] + 8, y_bot - STRIP[1] - 8, 16.0):
            fl = _floor_at(segs, y)
            for s in (-TUBE_HALF, 0, TUBE_HALF):
                j, i = int(round(y / cell)), int(round((TUNNEL_X + s) / cell))
                wet = (attrs[j, i] & A_WATER) and biomes[j, i] == ids.index("sea")
                top = 0.0 if wet else float(h[j, i])
                under_sea += int(bool(wet))
                cover_min = min(cover_min, top - fl)
        if cover_min < 50:
            problems.append("prelude island: the ground %.0f px over the tunnel only" %
                            cover_min)
    portals = [p for p in props if info["propTypes"][p[0]] == "tunnel" and
               abs(p[1] - TUNNEL_X) < 4]
    if len(portals) != 2:
        problems.append("prelude island: %d portals" % len(portals))
    if not any(npc.get("id") == "mentor" for npc in info.get("npcs", [])):
        problems.append("prelude island: no mentor")
    report["prelude island"] = (
        "%d cells in %d piece(s); basin up to %.0f px, rim ~%.0f px; arenas %s; tunnel "
        "%d galleries, ground %.0f px over it at least (%d points under the sea); %d "
        "portals" % (cells, n, basin_top, rim_h, ", ".join(flat), len(gal), cover_min,
                     under_sea, len(portals)))
    return problems, report
