"""
La toundra aux aurores (biome `tundra`, « Toundra », étape 4 de la feuille de route
graphique) : une plaine froide et rase entre la taïga et les neiges du massif du nord,
une zone complète. Pas de graine : le haut de la taïga du nord-est et la bande de roche
qui la sépare des neiges, au-dessus du lac aux champignons, repeints après tout le
reste (l'île garde sa taille, ses routes, ses lieux et tous ses autres décors à la même
place). L'endroit : la lisière haute de la taïga sous les neiges (x 12 700–15 700, y
3 500–4 900), sans route ni lieu (Skjaldvik au sud, le Valhalla à l'ouest, Frost Peak à
l'est restent à SITE_AWAY px), où une toundra pousse vraiment : au-dessus de la limite
des arbres.

Appelé par l'export d'island1_map.py après la bambouseraie (le dernier des décors) :

- `zone` : les cellules de taïga et de roche dans une ellipse déformée (CENTER,
  RADII, ZONE_WOBBLE de bosses lentes, un bruit fin), hors de l'eau et des routes,
  loin des lieux (SITE_AWAY) et des carrés des circuits ; son morceau principal, ses
  trous bouchés, ses bords adoucis.
- `paint` : ces cellules prennent le biome `tundra` (la mini-carte, les régions, le
  sol du moteur : hub-ground.ts, hub-style.ts STYLE_PALETTES, hub-grass.ts…).
- `dress` (tirages par position : local_random.py) : les arbres, buissons, fougères
  et champignons de la zone enlevés, gardés en lisière de moins en moins nombreux et
  de plus en plus petits sur EDGE_MIX px (la limite des arbres) ; les hiboux perchés
  sur les sapins enlevés avec eux ; une plaine semée sur une grille (PLANT_STEP px,
  décalée) : bouleaux nains en taches (`tundraprop` SHRUB), linaigrettes (COTTON),
  rochers à lichens (LICHEN), pierres et galets, quelques blocs enneigés, de rares os
  et bois de caribou (ANTLERS), des cairns (`alpinesite` CAIRN) sur les bosses ; rien
  sur l'eau, les sentiers ni contre ce qui est bâti.
- `places` : les découvertes de la zone (le carnet, carnet-catalog.ts, région
  « toundra »), à des points fixes : leurs pièces posées, le sol aplani dessous, les
  plantes autour enlevées.
- `fauna` : des bœufs musqués (`muskox`, par deux) et des lagopèdes (`ptarmigan`, par
  trois) dans la plaine.
- `check` (check_island.py, « tundra biome ») : la zone assez grande, d'un seul
  tenant ; plus un arbre en son cœur ; ses découvertes posées ; ses animaux dans le
  biome, hors des routes et de l'eau.
"""

import math

import numpy as np
from scipy import ndimage

from local_random import local_uniform

#: La zone : son centre (px), ses demi-axes (px), ses bosses lentes (part du rayon,
#: harmoniques 2 à 6), son bruit fin (px), sa distance aux lieux et aux circuits (px),
#: ses bords adoucis (cellules), ses biomes repeints
CENTER = (14150, 4230)
RADII = (1650, 720)
ZONE_WOBBLE = 0.1
ZONE_GRAIN = 60
SITE_AWAY = 520
SQUARE_AWAY = 200
SMOOTH = 3
FROM_BIOMES = ("taiga", "rock")
#: Skjaldvik (viking_village.py, son milieu) : la zone reste à SITE_AWAY px
EXTRA_SITES = [(13300, 5340)]
#: La plaine semée : sa grille (px, décalée de ±40 %), la lisière où les arbres de la
#: taïga restent, de plus en plus rares et petits (px dans la zone)
PLANT_STEP = 32
EDGE_MIX = 260
#: Sa densité : la part des points semés (cœur, lisière), les taches de bouleaux nains
#: (bruit lent au-dessus de ce seuil, ~380 px)
FILL = (0.3, 0.16)
DEPTH = 300
THICKET = 0.62
THICKET_SCALE = 380
#: Le mélange hors des taches : rochers à lichens, pierres, galets, linaigrettes,
#: blocs enneigés, os et bois ; le reste en bouleaux nains isolés
LICHEN_SHARE = 0.1
ROCK_SHARE = 0.12
PEBBLE_SHARE = 0.2
COTTON_SHARE = 0.26
SNOWY_SHARE = 0.03
BONES_SHARE = 0.012
#: Leurs échelles (%)
SHRUB_SCALE = (75, 125)
LICHEN_SCALE = (70, 130)
ROCK_SCALE = (45, 85)
PEBBLE_SCALE = (80, 130)
COTTON_SCALE = (80, 120)
SNOWY_SCALE = (40, 70)
BONES_SCALE = (70, 100)
#: Les cairns sur les bosses : une grille (px), la part gardée, la hauteur au-dessus
#: du voisinage (px, à CAIRN_REACH px)
CAIRN_STEP = 420
CAIRN_KEEP = 0.55
CAIRN_KNOLL = 3
CAIRN_REACH = 120
#: Loin des routes et sentiers (px de leur ligne), des pièces bâties (px), entre eux
ROAD_CLEAR = 36
BUILT_CLEAR = 18
APART = 14
#: Les variantes de `tundraprop` (hub-props.ts TUNDRA_PROP.bits)
SHRUB = 1
LICHEN = 2
ANTLERS = 4
LAVVU = 8
COTTON = 16
#: Les plantes de la taïga enlevées dans la zone (hors lisière), et les animaux
#: perchés sur elles
TAIGA_PLANTS = {"pine", "snowpine", "birch", "oak", "bush", "fern", "grass", "flowers",
                "woodland", "glowcluster", "glowshroom", "glowtall", "glowgiant",
                "mushroom", "deadtree"}
TREES = {"pine", "snowpine", "birch", "oak", "woodland", "glowgiant", "glowtall",
         "deadtree"}
PERCHED = {"owl"}
#: Tout ce qui pousse ou se pose (le reste est bâti : on sème autour)
PLANTS = {"pine", "snowpine", "oak", "birch", "palm", "jungletree", "sakura", "cactus",
          "deadtree", "bush", "rock", "boulder", "reed", "mushroom", "grass", "flowers",
          "fern", "bamboo", "pebbles", "deadwood", "log", "bones", "reeds", "lilypads",
          "woodland", "bamboogrove", "helmist", "glowcluster", "glowshroom",
          "glowtall", "glowgiant", "tundraprop", "mist", "foam"}
ANIMALS = {"birds", "butterflies", "fish", "crabs", "squirrel", "monkey", "crocodile",
           "scorpion", "reindeer", "fox", "owl", "frog", "flamingo", "turtle", "lizard",
           "ibex", "hare", "parrot", "bat", "penguin", "marmot", "dipper", "falcon",
           "marsbot", "jerboa", "yak", "wolf", "eagle", "macaque", "duck", "pigeon",
           "salamander", "snail", "treant", "redpanda", "crane", "muskox", "ptarmigan"}

A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 0x10, 0x20, 0x40, 0x80


def _ribbon_mask(shape, roads, cell):
    """Les cellules sous les lignes des rubans (polylignes px), un point tous les 8 px"""
    rows, cols = shape
    mask = np.zeros(shape, bool)
    for road in roads:
        pts = np.asarray(road, float).reshape(-1, 2)
        if len(pts) < 2:
            continue
        seg = np.hypot(*np.diff(pts, axis=0).T)
        s = np.concatenate([[0], np.cumsum(seg)])
        t = np.linspace(0, s[-1], max(2, int(s[-1] / 8) + 1))
        xs, ys = np.interp(t, s, pts[:, 0]), np.interp(t, s, pts[:, 1])
        j = np.clip(np.round(ys / cell).astype(int), 0, rows - 1)
        i = np.clip(np.round(xs / cell).astype(int), 0, cols - 1)
        mask[j, i] = True
    return mask


def _slow_noise(shape, cell, scale, seed, j0, i0):
    """Un bruit lent (0..1) sur la fenêtre `shape` qui commence à la cellule (j0, i0) :
    des valeurs par nœud d'une grille de `scale` px (tirées par position), lissées"""
    step = max(1, int(round(scale / cell)))
    rows, cols = shape
    gj = np.arange(j0 // step - 1, (j0 + rows) // step + 3)
    gi = np.arange(i0 // step - 1, (i0 + cols) // step + 3)
    grid = local_uniform(seed, gj[:, None], gi[None, :])[..., 0]
    jj = (np.arange(j0, j0 + rows) / step) - gj[0]
    ii = (np.arange(i0, i0 + cols) / step) - gi[0]
    fine = ndimage.map_coordinates(grid, np.meshgrid(jj, ii, indexing="ij"), order=1)
    fine = ndimage.gaussian_filter(fine, step * 0.5)
    lo, hi = np.percentile(fine, 2), np.percentile(fine, 98)
    return np.clip((fine - lo) / max(hi - lo, 1e-6), 0, 1)


def zone(fin, names, sites, squares, cell, seed):
    """Les cellules de la toundra (bool, la taille de l'île) ; `sites` [(x, y)] px ;
    `squares` les carrés des circuits [(x0, y0, x1, y1)] px"""
    biome = fin["biome"]
    rows, cols = biome.shape
    cx, cy = CENTER
    rx, ry = RADII
    reach_x = int(np.ceil(rx * (1 + ZONE_WOBBLE * 2) / cell)) + 4
    reach_y = int(np.ceil(ry * (1 + ZONE_WOBBLE * 2) / cell)) + 4
    j0, i0 = max(0, int(cy / cell) - reach_y), max(0, int(cx / cell) - reach_x)
    j1, i1 = min(rows, int(cy / cell) + reach_y), min(cols, int(cx / cell) + reach_x)
    jj, ii = np.mgrid[j0:j1, i0:i1]
    dx, dy = (ii * cell - cx) / rx, (jj * cell - cy) / ry
    angle = np.arctan2(dy, dx)
    u = local_uniform(seed, np.arange(2, 7), n=2)
    wobble = sum(ZONE_WOBBLE / (k - 1) * np.cos(k * angle + u[k - 2, 0] * 2 * np.pi)
                 * (0.6 + 0.8 * u[k - 2, 1]) for k in range(2, 7))
    grain = (_slow_noise(jj.shape, cell, 160, seed + 1, j0, i0) - 0.5) * 2 * ZONE_GRAIN
    inside = np.hypot(dx, dy) * ry < ry * (1 + wobble) + grain
    own = np.isin(biome[j0:j1, i0:i1], [names.index(b) for b in FROM_BIOMES])
    # (les rivières la traversent : leur lit peint aussi, sous l'eau)
    roads = ndimage.binary_dilation((fin["road"] | fin["bridge"])[j0:j1, i0:i1],
                                    iterations=2)
    away = np.ones(jj.shape, bool)
    for sx, sy in list(sites) + EXTRA_SITES:
        away &= np.hypot(ii * cell - sx, jj * cell - sy) >= SITE_AWAY
    for x0, y0, x1, y1 in squares:
        ex = np.maximum(np.maximum(x0 - ii * cell, ii * cell - x1), 0)
        ey = np.maximum(np.maximum(y0 - jj * cell, jj * cell - y1), 0)
        away &= np.hypot(ex, ey) >= SQUARE_AWAY
    seed_mask = inside & own & away & ~roads
    labels, count = ndimage.label(seed_mask)
    if count == 0:
        print("tundra biome: WARNING no zone")
        return np.zeros(biome.shape, bool)
    sizes = ndimage.sum(np.ones_like(labels), labels, range(1, count + 1))
    part = labels == (int(np.argmax(sizes)) + 1)
    # (ses trous bouchés : l'eau dedans garde son biome, peint dessous)
    part = ndimage.binary_fill_holes(part)
    disc = np.hypot(*np.mgrid[-SMOOTH:SMOOTH + 1, -SMOOTH:SMOOTH + 1]) <= SMOOTH
    part = ndimage.binary_closing(part, disc, border_value=0)
    part = ndimage.binary_opening(part, disc, border_value=0)
    labels, count = ndimage.label(part)
    sizes = ndimage.sum(np.ones_like(labels), labels, range(1, count + 1))
    part = (labels == (int(np.argmax(sizes)) + 1)) & own & away
    mask = np.zeros(biome.shape, bool)
    mask[j0:j1, i0:i1] = part
    ys, xs = np.nonzero(mask)
    print("tundra biome: %d cells, x %d-%d, y %d-%d" % (
        mask.sum(), xs.min() * cell, xs.max() * cell, ys.min() * cell,
        ys.max() * cell))
    return mask


def paint(fin, biomes, names, mask):
    """Le biome `tundra` sur la zone : fin["biome"] (la mini-carte) et les biomes
    exportés (les régions)"""
    own = names.index("tundra")
    fin["biome"][mask] = own
    biomes[mask] = own
    return biomes


def dress(props, prop_types, attrs, h, mask, roads, cell, seed):
    """La plaine de la toundra (voir plus haut) : les décors ; `h` les hauteurs (px)"""
    rows, cols = mask.shape
    depth = ndimage.distance_transform_edt(mask) * cell
    ys, xs = np.nonzero(mask)
    j0, j1, i0, i1 = ys.min() - 2, ys.max() + 3, xs.min() - 2, xs.max() + 3
    road_d = np.full(mask.shape, 1e9)
    road_d[j0:j1, i0:i1] = ndimage.distance_transform_edt(
        ~_ribbon_mask(mask.shape, roads, cell)[j0:j1, i0:i1]) * cell
    bad = ndimage.binary_dilation((attrs & (A_WATER | A_BRIDGE | A_LAVA | A_ROAD)) != 0,
                                  iterations=1)
    thicket = np.zeros(mask.shape)
    thicket[j0:j1, i0:i1] = _slow_noise((j1 - j0, i1 - i0), cell, THICKET_SCALE,
                                        seed + 1, j0, i0)
    taiga_types = {prop_types.index(t) for t in TAIGA_PLANTS if t in prop_types}
    tree_types = {prop_types.index(t) for t in TREES if t in prop_types}
    perched = {prop_types.index(t) for t in PERCHED if t in prop_types}
    plant_types = {prop_types.index(t) for t in PLANTS if t in prop_types}

    def at(x, y):
        j, i = int(round(y / cell)), int(round(x / cell))
        return (j, i) if 0 <= j < rows and 0 <= i < cols else None

    # Les plantes de la taïga enlevées (en lisière : gardées de moins en moins, les
    # arbres de plus en plus petits : la limite des arbres) ; les hiboux sur leurs
    # sapins avec eux
    kept, removed, shrunk = [], 0, 0
    for p in props:
        c = at(p[1], p[2])
        if c and mask[c] and (p[0] in taiga_types or p[0] in perched):
            u = local_uniform(seed + 2, p[1], p[2])[0]
            share = depth[c] / EDGE_MIX
            if p[0] in perched or share > 0.3 + 0.7 * u:
                removed += 1
                continue
            if p[0] in tree_types:
                p = list(p)
                p[3] = max(30, int(round(p[3] * (1 - 0.55 * min(1.0, share)))))
                shrunk += 1
        kept.append(p)
    props = kept
    built, plants = [], []
    for p in props:
        if not (i0 * cell - 40 <= p[1] <= i1 * cell + 40 and
                j0 * cell - 40 <= p[2] <= j1 * cell + 40):
            continue
        if prop_types[p[0]] in ANIMALS:
            continue
        (plants if p[0] in plant_types else built).append((p[1], p[2]))
    built = np.array(built or [(-1e9, -1e9)], float)
    plants = np.array(plants or [(-1e9, -1e9)], float)
    t_prop = prop_types.index("tundraprop")
    t_rock, t_pebbles = prop_types.index("rock"), prop_types.index("pebbles")
    t_boulder, t_bones = prop_types.index("boulder"), prop_types.index("bones")
    t_alp = prop_types.index("alpinesite")
    gj = np.arange((j0 * cell) // PLANT_STEP, (j1 * cell) // PLANT_STEP + 1)
    gi = np.arange((i0 * cell) // PLANT_STEP, (i1 * cell) // PLANT_STEP + 1)
    new = []
    placed = np.zeros((0, 2))
    counts = {k: 0 for k in ("shrub", "lichen", "rock", "pebbles", "cotton", "snowy",
                             "bones", "antlers", "cairn")}

    def free(x, y, apart=APART):
        return not (np.min(np.hypot(*(built - (x, y)).T)) < BUILT_CLEAR or
                    np.min(np.hypot(*(plants - (x, y)).T)) < apart or
                    (len(placed) and np.min(np.hypot(*(placed - (x, y)).T)) < apart))

    for a in gj:
        for b in gi:
            u = local_uniform(seed, a, b, n=6)
            x = (b + 0.5 + (u[0] - 0.5) * 0.8) * PLANT_STEP
            y = (a + 0.5 + (u[1] - 0.5) * 0.8) * PLANT_STEP
            c = at(x, y)
            if not c or not mask[c] or bad[c] or road_d[c] < ROAD_CLEAR:
                continue
            share = min(1.0, depth[c] / DEPTH)
            thick = thicket[c] > THICKET
            fill = FILL[1] + (FILL[0] - FILL[1]) * share
            if thick:
                fill = min(0.7, fill * 2.0)
            if u[2] > fill or not free(x, y):
                continue
            rot = int(u[5] * 360)
            v = u[3]
            if thick:
                kind = "cotton" if v < 0.12 else "lichen" if v < 0.17 else "shrub"
            else:
                edges = np.cumsum([LICHEN_SHARE, ROCK_SHARE, PEBBLE_SHARE, COTTON_SHARE,
                                   SNOWY_SHARE, BONES_SHARE, BONES_SHARE])
                kinds = ["lichen", "rock", "pebbles", "cotton", "snowy", "bones",
                         "antlers"]
                kind = next((k for k, e in zip(kinds, edges) if v < e), "shrub")

            def scaled(lo_hi):
                return int(lo_hi[0] + u[4] * (lo_hi[1] - lo_hi[0]))

            if kind == "shrub":
                new.append([t_prop, int(round(x)), int(round(y)), scaled(SHRUB_SCALE),
                            rot, SHRUB])
            elif kind == "lichen":
                new.append([t_prop, int(round(x)), int(round(y)), scaled(LICHEN_SCALE),
                            rot, LICHEN])
            elif kind == "cotton":
                new.append([t_prop, int(round(x)), int(round(y)), scaled(COTTON_SCALE),
                            rot, COTTON])
            elif kind == "antlers":
                new.append([t_prop, int(round(x)), int(round(y)), scaled(BONES_SCALE),
                            rot, ANTLERS])
            elif kind == "rock":
                new.append([t_rock, int(round(x)), int(round(y)), scaled(ROCK_SCALE),
                            rot, 0])
            elif kind == "pebbles":
                new.append([t_pebbles, int(round(x)), int(round(y)),
                            scaled(PEBBLE_SCALE), rot, 0 if u[4] < 0.6 else 4])
            elif kind == "snowy":
                new.append([t_boulder, int(round(x)), int(round(y)),
                            scaled(SNOWY_SCALE), rot, 1])
            else:
                new.append([t_bones, int(round(x)), int(round(y)), scaled(BONES_SCALE),
                            rot, 0])
            counts[kind] += 1
            placed = np.vstack([placed, (x, y)])
    # Les cairns sur les bosses (le point le plus haut de sa case, au-dessus du
    # voisinage)
    for a in range((j0 * cell) // CAIRN_STEP, (j1 * cell) // CAIRN_STEP + 1):
        for b in range((i0 * cell) // CAIRN_STEP, (i1 * cell) // CAIRN_STEP + 1):
            u = local_uniform(seed + 3, a, b, n=3)
            if u[0] > CAIRN_KEEP:
                continue
            cj0, cj1 = int(a * CAIRN_STEP / cell), int((a + 1) * CAIRN_STEP / cell)
            ci0, ci1 = int(b * CAIRN_STEP / cell), int((b + 1) * CAIRN_STEP / cell)
            sub = np.where(mask[cj0:cj1, ci0:ci1] & ~bad[cj0:cj1, ci0:ci1] &
                           (depth[cj0:cj1, ci0:ci1] > 120), h[cj0:cj1, ci0:ci1], -1e9)
            if sub.max() < -1e8:
                continue
            k = int(np.argmax(sub))
            j, i = cj0 + k // sub.shape[1], ci0 + k % sub.shape[1]
            r = int(CAIRN_REACH / cell)
            around = h[max(0, j - r):j + r + 1, max(0, i - r):i + r + 1]
            if h[j, i] - float(np.median(around)) < CAIRN_KNOLL:
                continue
            x, y = i * cell, j * cell
            if road_d[j, i] < ROAD_CLEAR or not free(x, y, 24):
                continue
            new.append([t_alp, int(x), int(y), int(90 + u[1] * 30), int(u[2] * 360),
                        512])
            counts["cairn"] += 1
            placed = np.vstack([placed, (x, y)])
    print("tundra biome: %d taiga plants removed, %d edge trees shrunk; planted %s" % (
        removed, shrunk, ", ".join("%d %s" % (v, k) for k, v in counts.items())))
    return props + new


# ---- Les découvertes de la zone (carnet-catalog.ts, région « toundra ») ----

#: Les pièces (type, variante)
LAVVU_P = ("tundraprop", LAVVU)
ANTLERS_P = ("tundraprop", ANTLERS)
SHRUB_P = ("tundraprop", SHRUB)
LICHEN_P = ("tundraprop", LICHEN)
CAMPFIRE, HIDE, WOODPILE, BARRELS = (("vikingprop", 8), ("vikingprop", 32),
                                     ("vikingprop", 64), ("vikingprop", 4))
RUNESTONE = ("vikingprop", 128)
GLOWSTONE = ("nordprop", 1)
CAIRN = ("alpinesite", 512)
BONES = ("bones", 0)
#: Un modèle dessiné 1,5 px par unité à l'échelle 100
DRAWN = 1.5
#: Les plantes et pierres enlevées autour d'un lieu (px au-delà de sa plateforme)
PLACE_CLEAR = 30
#: Les lieux : id (carnet-catalog.ts), nom, point (px), rayon de la plateforme (px),
#: vers où il regarde (un point px : son devant, +y du modèle), ses pièces (type,
#: variante, x, y en unités du modèle dans son repère, son tour en plus, échelle %) ;
#: `clear` : le rayon dégagé (px) autour
PLACES = [
    {
        # (le camp du gardien de la toundra à l'ouest, à la lisière : sa tente
        # conique, son feu entre deux bancs, une peau tendue, son bois, ses tonneaux)
        "id": "toundra-camp", "name": "Camp du Gardien",
        "at": (13080, 4340), "platform": 44, "face": (13600, 4400),
        "pieces": [
            (LAVVU_P, 0, -8, 0, 120),
            (CAMPFIRE, 0, 12, 0, 70),
            (HIDE, -17, 2, 70, 70),
            (WOODPILE, 15, -4, 90, 70),
            (BARRELS, 17, 9, 20, 60),
            (ANTLERS_P, -12, -16, 30, 100),
        ],
    },
    {
        # (le cercle de pierres levées sur la bosse du milieu, d'où l'on regarde les
        # aurores : huit pierres à runes, celle du nord gravée de runes qui luisent, un
        # cairn au milieu) ; une grande plaine autour : la place de son dérapage
        "id": "toundra-cercle", "name": "Cercle des Aurores",
        "at": (14420, 4250), "platform": 46, "face": (14420, 4700),
        "clear": 150,
        "ring": {"count": 8, "radius": 22, "piece": RUNESTONE, "scale": 70,
                 "north": (GLOWSTONE, 75)},
        "pieces": [
            (CAIRN, 0, 0, 0, 110),
        ],
    },
    {
        # (la combe des bois de renne à l'est, sous les neiges : des crânes de caribou
        # et leurs bois tombés, des os, un cairn ; ses pentes pour sauter)
        "id": "toundra-combe", "name": "Combe des Bois de renne",
        "at": (15400, 4370), "platform": 34, "face": (15000, 4500),
        "pieces": [
            (ANTLERS_P, 0, 0, 0, 150),
            (ANTLERS_P, -14, 8, 120, 110),
            (ANTLERS_P, 12, 10, 230, 100),
            (ANTLERS_P, 6, -14, 300, 120),
            (BONES, -10, -10, 40, 100),
            (BONES, 16, -4, 160, 90),
            (CAIRN, -18, -6, 0, 100),
        ],
    },
]


def _to_map(x, y, rot, scale, u, v):
    """Un point du modèle (u le long de son x, v de son y) d'une pièce en (x, y) px
    tournée de `rot` degrés, à l'échelle `scale` % : sa place sur la carte"""
    r = math.radians(rot)
    c, s = math.cos(r), math.sin(r)
    k = DRAWN * scale / 100.0
    return x + (u * c - v * s) * k, y - (u * s + v * c) * k


def _facing(dx, dy):
    """Le tour (degrés) qui tourne le devant d'un modèle (+y) vers (dx, dy) sur la carte"""
    return math.degrees(math.atan2(-dx, -dy)) % 360


def _platform(h, hard, cell, x, y, radius):
    """Le sol autour de (x, y) aplani : un disque de `radius` px à sa médiane, autant
    encore fondu dans le relief (jamais l'eau, une route, un circuit). Sa hauteur"""
    rows, cols = h.shape
    reach = int(2 * radius / cell) + 2
    j0, j1 = max(0, int(y / cell) - reach), min(rows, int(y / cell) + reach + 1)
    i0, i1 = max(0, int(x / cell) - reach), min(cols, int(x / cell) + reach + 1)
    jj, ii = np.mgrid[j0:j1, i0:i1]
    d = np.hypot(ii * cell - x, jj * cell - y)
    sub = h[j0:j1, i0:i1]
    target = float(np.median(sub[d <= radius]))
    w = np.clip((2 * radius - d) / radius, 0, 1)
    w = w * w * (3 - 2 * w)
    w[hard[j0:j1, i0:i1]] = 0
    sub += w * (target - sub)
    return target


def places(props, prop_types, h, fin, cell):
    """Les découvertes de la zone posées (leurs plateformes dans `h`, px, changé sur
    place) : les décors, et leurs points [(id, nom, x, y)]"""
    hard = fin["water"] | fin["lava"] | fin["road"] | fin["bridge"] | fin["circuit"]
    plants = {prop_types.index(t) for t in PLANTS if t in prop_types}
    new, spots, clear = [], [], []

    def piece(kind, x, y, scale, rot):
        name, variant = kind
        p = [prop_types.index(name), int(round(x)), int(round(y)), int(scale),
             int(round(rot)) % 360]
        if variant:
            p.append(variant)
        elif name in ("bones",):
            p.append(0)
        new.append(p)

    for place in PLACES:
        x, y = place["at"]
        fx, fy = place["face"]
        rot = _facing(fx - x, fy - y)
        _platform(h, hard, cell, x, y, place["platform"])
        for kind, u, v, dturn, scale in place["pieces"]:
            px, py = _to_map(x, y, rot, 100, u, v)
            piece(kind, px, py, scale, rot + dturn)
        ring = place.get("ring")
        if ring:
            for k in range(ring["count"]):
                a = 2 * math.pi * k / ring["count"]
                u, v = math.sin(a) * ring["radius"], math.cos(a) * ring["radius"]
                px, py = _to_map(x, y, 0, 100, u, v)
                # (chaque pierre tournée vers le milieu ; celle du nord, -y sur la
                # carte, gravée de runes qui luisent)
                face = _facing(x - px, y - py)
                kind, scale = (ring["north"] if k == ring["count"] // 2
                               else (ring["piece"], ring["scale"]))
                piece(kind, px, py, scale, face)
        clear.append((x, y, place.get("clear", place["platform"] + PLACE_CLEAR)))
        spots.append((place["id"], place["name"], x, y))

    kept = [p for p in props if not (p[0] in plants and any(
        math.hypot(p[1] - cx, p[2] - cy) < r for cx, cy, r in clear))]
    print("tundra biome: places %s; %d pieces, %d plants cleared" % (
        ", ".join("%s (%d, %d)" % (s[1], s[2], s[3]) for s in spots), len(new),
        len(props) - len(kept)))
    return kept + new, spots


# ---- Ses animaux ----

#: Les bœufs musqués (par deux) : une grille (px), la part gardée, px de la lisière au
#: moins, loin des routes (px) ; leurs échelles (% : un peu sous le yack, 52-58 % d'un
#: modèle plus grand : ~4,8 px de long, ~3,5 de haut, vus du kart)
MUSKOXEN = (360, 0.75, 140, 70, (60, 68))
#: Les lagopèdes (par trois) : de même
PTARMIGANS = (300, 0.4, 90, 60, (40, 46))
#: Loin des autres animaux (px), du bâti (px), des lieux (px)
ANIMAL_APART = 70
ANIMAL_BUILT = 30
ANIMAL_PLACE = 90


def fauna(props, prop_types, attrs, mask, roads, cell, seed):
    """Les bœufs musqués et les lagopèdes de la zone : [type, x, y, échelle, tour,
    teinte]"""
    rows, cols = mask.shape
    depth = ndimage.distance_transform_edt(mask) * cell
    ys, xs = np.nonzero(mask)
    j0, j1, i0, i1 = ys.min() - 2, ys.max() + 3, xs.min() - 2, xs.max() + 3
    road_d = np.full(mask.shape, 1e9)
    road_d[j0:j1, i0:i1] = ndimage.distance_transform_edt(
        ~_ribbon_mask(mask.shape, roads, cell)[j0:j1, i0:i1]) * cell
    bad = ndimage.binary_dilation((attrs & (A_WATER | A_BRIDGE | A_LAVA | A_ROAD)) != 0,
                                  iterations=2)
    near = [(p[1], p[2], prop_types[p[0]]) for p in props
            if i0 * cell - 80 <= p[1] <= i1 * cell + 80 and
            j0 * cell - 80 <= p[2] <= j1 * cell + 80]
    animals = [(x, y) for x, y, t in near if t in ANIMALS]
    built = [(x, y) for x, y, t in near if t not in ANIMALS and t not in PLANTS]
    out = []
    for kind, (step, keep, edge, road, scales) in (("muskox", MUSKOXEN),
                                                  ("ptarmigan", PTARMIGANS)):
        t = prop_types.index(kind)
        for a in range((j0 * cell) // step, (j1 * cell) // step + 1):
            for b in range((i0 * cell) // step, (i1 * cell) // step + 1):
                u = local_uniform(seed, t, a, b, n=5)
                x = (b + 0.2 + 0.6 * u[0]) * step
                y = (a + 0.2 + 0.6 * u[1]) * step
                j, i = int(round(y / cell)), int(round(x / cell))
                if not (0 <= j < rows and 0 <= i < cols) or not mask[j, i] or bad[j, i]:
                    continue
                if u[2] > keep or depth[j, i] < edge or road_d[j, i] < road:
                    continue
                if any(math.hypot(x - px, y - py) < ANIMAL_PLACE
                       for px, py in (pl["at"] for pl in PLACES)):
                    continue
                if any(math.hypot(x - ax, y - ay) < ANIMAL_APART for ax, ay in animals) or \
                        any(math.hypot(x - bx_, y - by_) < ANIMAL_BUILT
                            for bx_, by_ in built):
                    continue
                out.append([t, int(round(x)), int(round(y)),
                            int(scales[0] + u[3] * (scales[1] - scales[0])),
                            int(u[4] * 360), 0])
                animals.append((x, y))
    print("tundra biome: %d pairs of musk oxen, %d flocks of ptarmigans" % (
        sum(p[0] == prop_types.index("muskox") for p in out),
        sum(p[0] == prop_types.index("ptarmigan") for p in out)))
    return props + out


# ---- Le contrôle (check_island.py) ----

#: La zone : au moins tant de cellules ; le cœur (px de la lisière) sans arbre
ZONE_MIN = 9000
CORE = EDGE_MIX
#: Au moins tant de paires de bœufs musqués, de groupes de lagopèdes
FAUNA_MIN = {"muskox": 3, "ptarmigan": 3}


def check(info, h, attrs, biomes, props):
    """La toundra d'une île exportée : (problèmes, rapport). Son biome assez grand,
    d'un seul tenant ; plus un arbre en son cœur ; ses découvertes posées ; ses
    animaux dans le biome, hors des routes et de l'eau"""
    problems, report = [], {}
    ids = [b["id"] for b in info["biomes"]]
    types = info["propTypes"]
    cell = info["cell"]
    if "tundra" not in ids:
        return ["tundra biome: no `tundra` biome"], report
    own = biomes == ids.index("tundra")
    labels, count = ndimage.label(own)
    cells = int(own.sum())
    report["tundra biome"] = "%d cells in %d piece(s)" % (cells, count)
    if cells < ZONE_MIN:
        problems.append("tundra biome: only %d cells" % cells)
    if count != 1:
        problems.append("tundra biome: %d pieces" % count)
    depth = ndimage.distance_transform_edt(own) * cell
    rows, cols = own.shape

    def at(x, y):
        j, i = int(round(y / cell)), int(round(x / cell))
        return (j, i) if 0 <= j < rows and 0 <= i < cols else None

    trees = {types.index(t) for t in TREES if t in types}
    core = [p for p in props if p[0] in trees and at(p[1], p[2]) and
            depth[at(p[1], p[2])] > CORE]
    if core:
        problems.append("tundra biome: %d trees in its core, first (%d, %d)" % (
            len(core), core[0][1], core[0][2]))
    for place in PLACES:
        x, y = place["at"]
        if not own[at(x, y)]:
            problems.append("tundra biome: %s outside it" % place["name"])
        name, variant = (place["pieces"][0][0])
        if not any(p[0] == types.index(name) and len(p) > 5 and p[5] == variant and
                   math.hypot(p[1] - x, p[2] - y) < 60 for p in props):
            problems.append("tundra biome: %s's piece missing" % place["name"])
    counts = {}
    for kind, least in FAUNA_MIN.items():
        t = types.index(kind)
        mine = [p for p in props if p[0] == t]
        counts[kind] = len(mine)
        if len(mine) < least:
            problems.append("tundra biome: %d %s" % (len(mine), kind))
        for p in mine:
            c = at(p[1], p[2])
            if not c or not own[c] or attrs[c] & (A_WATER | A_ROAD | A_LAVA):
                problems.append("tundra biome: a %s off its ground at (%d, %d)" % (
                    kind, p[1], p[2]))
    shrubs = sum(1 for p in props if p[0] == types.index("tundraprop") and
                 len(p) > 5 and p[5] == SHRUB)
    report["tundra biome"] += "; %d dwarf birches; %d musk oxen pairs, %d " \
        "ptarmigan flocks" % (shrubs, counts["muskox"], counts["ptarmigan"])
    return problems, report
