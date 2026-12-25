"""
La côte de basalte (biome `basalt`, « Côte de basalte », étape 4 de la feuille de route
graphique) : une côte sauvage de falaises en orgues basaltiques au bord de la mer, les
anciennes coulées du Mont Ombaki refroidies en colonnes, une zone complète. Pas de
graine : la côte est de la jungle, entre le village de pêcheurs de Roc-Vigie (27 107,
7 009) au nord et le phare d'Écumevent (27 976, 14 504) au sud, repeinte après tout le
reste (l'île garde sa taille, ses routes, ses lieux et tous ses autres décors à la même
place). Pourquoi là : une côte rocheuse sans route, sans lieu, sans circuit, sans
rivière (la plus proche se jette à y 13 300, hors de la zone), seulement de la jungle
et un liseré de sable, au pied du volcan dont le basalte est la lave refroidie ; ni la
plage du phare d'Écumevent ni Neon Harbour (à l'autre bout de l'île).

Appelé par l'export d'island1_map.py après la toundra (le dernier des décors) :

- `zone` : les cellules de jungle et de plage dans une ellipse déformée (CENTER,
  RADII, ZONE_WOBBLE) à moins d'INLAND px de la mer (un bruit lent), hors de l'eau et
  des routes, loin des lieux (SITE_AWAY, EXTRA_SITES) et des carrés des circuits ; son
  morceau principal, ses trous bouchés, ses bords adoucis.
- `paint` : ces cellules prennent le biome `basalt` (la mini-carte, les régions, le
  sol du moteur : hub-ground.ts, hub-style.ts STYLE_PALETTES, hub-grass.ts…).
- `cliffs` : le relief de la zone soulevé en plateau qui monte doucement vers la mer
  (CLIFF de haut au bord, des bosses lentes) et tombe d'un coup dans l'eau : la
  falaise ; fondu dans le relief d'à côté sur FADE px (on y monte depuis la jungle et
  les plages voisines). Seules les cellules de terre de la zone bougent : la mer, la
  ligne de côte (shore), les hauts-fonds restent ceux d'avant. Aux Marches du Géant
  (CAUSEWAY), la falaise s'ouvre en marches qui descendent jusqu'à l'eau (STEP_W px de
  long, STEP_H px de haut) : la chaussée des géants, d'où l'on saute.
- `dress` (tirages par position : local_random.py) : les arbres, buissons et fougères
  de la jungle enlevés, gardés en lisière de moins en moins nombreux et de plus en
  plus petits sur EDGE_MIX px ; les animaux de la jungle et de la plage enlevés ; une
  lande rase semée sur une grille (PLANT_STEP px, décalée) : orgues de basalte au bord
  de la falaise et en affleurements (`basaltprop` ORGAN, STUMPS), touffes d'armérie
  (TUFT), blocs à lichens orange (LICHEN), galets noirs (`pebbles` 2) ; des mouettes
  (`birds`) au-dessus des falaises.
- `places` : les découvertes de la zone (le carnet, carnet-catalog.ts, région
  « basalte »), à des points fixes : leurs pièces posées, le sol aplani dessous (pas
  aux Marches), les plantes autour enlevées ; la chaussée pavée de colonnes sur ses
  marches et jusque dans la mer, l'écume (`foam`) à son pied, une épave.
- `fauna` : des macareux (`puffin`, par trois) au bord des falaises, des phoques
  (`seal`) sur les rochers bas des Marches.
- `check` (check_island.py, « basalt biome ») : la zone assez grande, d'un seul
  tenant ; ses falaises (le bord haut au-dessus de la mer) ; plus un arbre en son
  cœur ; ses découvertes posées ; ses animaux dans le biome, hors des routes et de
  l'eau ; aucune route dans la zone.
"""

import math

import numpy as np
from scipy import ndimage

from local_random import local_uniform

#: La zone : son centre (px), ses demi-axes (px), ses bosses lentes (part du rayon,
#: harmoniques 2 à 6), son bruit fin (px), sa profondeur depuis la mer (px, ± son
#: bruit lent), sa distance aux lieux et aux circuits (px), ses bords adoucis
#: (cellules), ses biomes repeints
CENTER = (27500, 10100)
RADII = (1500, 2250)
ZONE_WOBBLE = 0.08
ZONE_GRAIN = 50
INLAND = 760
INLAND_WOBBLE = 160
SITE_AWAY = 600
SQUARE_AWAY = 200
SMOOTH = 3
FROM_BIOMES = ("jungle", "beach")
#: Le village de pêcheurs de Roc-Vigie (coast_sites.py) et le phare d'Écumevent : la
#: zone reste à SITE_AWAY px
EXTRA_SITES = [(27107, 7009), (27976, 14504)]
#: Les falaises : leur hauteur au bord de la mer (px, de l'une à l'autre au fil d'un
#: bruit lent de CLIFF_SCALE px), la pente du plateau (part perdue à BACK_REACH px de
#: la mer), le fondu dans le relief d'à côté (px)
CLIFF = (78, 124)
CLIFF_SCALE = 700
BACK = 0.4
BACK_REACH = 650
FADE = 360
#: Les Marches du Géant : leur milieu le long de la côte (px ; la côte y court du nord
#: au sud), leur demi-largeur le long d'elle (px), leur longueur depuis la mer (px),
#: fondues sur CAUSEWAY_EDGE px ; une marche tous les STEP_W px depuis la mer, STEP_H
#: px plus haut (de quoi décoller)
CAUSEWAY = (27760, 11330)
CAUSEWAY_HALF = 190
CAUSEWAY_LONG = 500
CAUSEWAY_EDGE = 80
STEP_W = 80
STEP_H = 21
STEP_FOOT = 3
#: La lande semée : sa grille (px, décalée de ±40 %), la lisière où la jungle reste,
#: de plus en plus rare et petite (px dans la zone ; large : la jungle s'efface peu à peu,
#: vue de haut pas de bord net)
PLANT_STEP = 30
EDGE_MIX = 420
#: Sa densité : la part des points semés (cœur, lisière), les affleurements d'orgues
#: (bruit lent au-dessus de ce seuil, ~420 px), le bord de la falaise (px de la mer)
FILL = (0.3, 0.18)
DEPTH = 280
OUTCROP = 0.7
OUTCROP_SCALE = 420
RIM = 110
#: Au bord de la falaise : la part d'orgues, de souches
RIM_ORGAN = 0.42
RIM_STUMPS = 0.3
#: Le mélange de la lande : touffes d'armérie, blocs à lichens, galets noirs,
#: souches de colonnes, rochers ; le reste en touffes
TUFT_SHARE = 0.38
LICHEN_SHARE = 0.12
PEBBLE_SHARE = 0.2
STUMPS_SHARE = 0.08
ROCK_SHARE = 0.05
#: Leurs échelles (%)
ORGAN_SCALE = (85, 150)
STUMPS_SCALE = (80, 130)
TUFT_SCALE = (80, 125)
LICHEN_SCALE = (70, 125)
PEBBLE_SCALE = (80, 130)
ROCK_SCALE = (45, 80)
#: Les mouettes au-dessus des falaises : une grille (px), la part gardée, px de la mer
#: au plus
GULLS = (480, 0.6, 360)
#: Loin des routes et sentiers (px de leur ligne), des pièces bâties (px), entre eux
ROAD_CLEAR = 36
BUILT_CLEAR = 18
APART = 13
#: Les variantes de `basaltprop` (hub-props.ts BASALT_PROP.bits)
ORGAN = 1
STUMPS = 2
PAVE = 4
TUFT = 8
LICHEN = 16
NETS = 32
#: Les plantes de la jungle et de la plage enlevées dans la zone (hors lisière), et
#: les animaux qui vivaient dessus
JUNGLE_PLANTS = {"jungletree", "palm", "bush", "fern", "grass", "flowers", "reed",
                 "reeds", "log", "deadwood", "mushroom", "deadtree", "oak", "birch",
                 "pine", "woodland"}
TREES = {"jungletree", "palm", "oak", "birch", "pine", "woodland", "deadtree"}
GONE_ANIMALS = {"parrot", "monkey", "crocodile", "turtle", "crabs", "frog", "lizard",
                "butterflies"}
#: Tout ce qui pousse ou se pose (le reste est bâti : on sème autour)
PLANTS = {"pine", "snowpine", "oak", "birch", "palm", "jungletree", "sakura", "cactus",
          "deadtree", "bush", "rock", "boulder", "reed", "mushroom", "grass", "flowers",
          "fern", "bamboo", "pebbles", "deadwood", "log", "bones", "reeds", "lilypads",
          "woodland", "bamboogrove", "helmist", "glowcluster", "glowshroom",
          "glowtall", "glowgiant", "tundraprop", "basaltprop", "mist", "foam"}
ANIMALS = {"birds", "butterflies", "fish", "crabs", "squirrel", "monkey", "crocodile",
           "scorpion", "reindeer", "fox", "owl", "frog", "flamingo", "turtle", "lizard",
           "ibex", "hare", "parrot", "bat", "penguin", "marmot", "dipper", "falcon",
           "marsbot", "jerboa", "yak", "wolf", "eagle", "macaque", "duck", "pigeon",
           "salamander", "snail", "treant", "redpanda", "crane", "muskox", "ptarmigan",
           "puffin", "seal"}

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


def _smoothstep(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def _sea(fin, names):
    """La mer (bool) : l'eau du biome `sea`"""
    return fin["water"] & (fin["biome"] == names.index("sea"))


def _window(mask, pad):
    ys, xs = np.nonzero(mask)
    rows, cols = mask.shape
    return (max(0, ys.min() - pad), min(rows, ys.max() + pad + 1),
            max(0, xs.min() - pad), min(cols, xs.max() + pad + 1))


def zone(fin, names, sites, squares, cell, seed):
    """Les cellules de la côte de basalte (bool, la taille de l'île) ; `sites` [(x, y)]
    px ; `squares` les carrés des circuits [(x0, y0, x1, y1)] px"""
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
    sea = _sea(fin, names)[j0:j1, i0:i1]
    d_sea = ndimage.distance_transform_edt(~sea) * cell
    inland = INLAND + (_slow_noise(jj.shape, cell, 520, seed + 2, j0, i0) - 0.5) * 2 * \
        INLAND_WOBBLE
    near = d_sea < inland
    own = np.isin(biome[j0:j1, i0:i1], [names.index(b) for b in FROM_BIOMES]) & \
        ~fin["water"][j0:j1, i0:i1]
    roads = ndimage.binary_dilation((fin["road"] | fin["bridge"])[j0:j1, i0:i1],
                                    iterations=3)
    away = np.ones(jj.shape, bool)
    for sx, sy in list(sites) + EXTRA_SITES:
        away &= np.hypot(ii * cell - sx, jj * cell - sy) >= SITE_AWAY
    for x0, y0, x1, y1 in squares:
        ex = np.maximum(np.maximum(x0 - ii * cell, ii * cell - x1), 0)
        ey = np.maximum(np.maximum(y0 - jj * cell, jj * cell - y1), 0)
        away &= np.hypot(ex, ey) >= SQUARE_AWAY
    seed_mask = inside & near & own & away & ~roads
    labels, count = ndimage.label(seed_mask)
    if count == 0:
        print("basalt biome: WARNING no zone")
        return np.zeros(biome.shape, bool)
    sizes = ndimage.sum(np.ones_like(labels), labels, range(1, count + 1))
    part = labels == (int(np.argmax(sizes)) + 1)
    # (ses trous bouchés, la mer comptée dedans : le bord de mer reste à la zone)
    part = ndimage.binary_fill_holes(part | sea) & ~sea
    disc = np.hypot(*np.mgrid[-SMOOTH:SMOOTH + 1, -SMOOTH:SMOOTH + 1]) <= SMOOTH
    part = ndimage.binary_closing(part | sea, disc, border_value=0) & ~sea
    part = ndimage.binary_opening(part | sea, disc, border_value=0) & ~sea
    labels, count = ndimage.label(part)
    sizes = ndimage.sum(np.ones_like(labels), labels, range(1, count + 1))
    part = (labels == (int(np.argmax(sizes)) + 1)) & own & away & ~roads
    labels, count = ndimage.label(part)
    sizes = ndimage.sum(np.ones_like(labels), labels, range(1, count + 1))
    part = labels == (int(np.argmax(sizes)) + 1)
    mask = np.zeros(biome.shape, bool)
    mask[j0:j1, i0:i1] = part
    ys, xs = np.nonzero(mask)
    print("basalt biome: %d cells, x %d-%d, y %d-%d" % (
        mask.sum(), xs.min() * cell, xs.max() * cell, ys.min() * cell,
        ys.max() * cell))
    return mask


#: La lisière du sol : sur FRAY px vers l'intérieur depuis la terre d'à côté (pas
#: depuis la mer), des taches de l'ancien biome gardées (un bruit de FRAY_SCALE px sous
#: un seuil qui monte vers le bord, jusqu'à FRAY_EDGE) : le sol passe de la jungle au
#: basalte en s'effilochant, des taches de 3 cellules de plus en plus rares, pas d'une
#: ligne nette vue de haut
FRAY = 340
FRAY_SCALE = 48
FRAY_EDGE = 0.9


def paint(fin, biomes, names, mask, cell=16, seed=0):
    """Le biome `basalt` sur la zone : fin["biome"] (la mini-carte) et les biomes
    exportés (les régions), sa lisière effilochée (FRAY) ; les cellules repeintes
    (bool), d'un seul tenant"""
    own = names.index("basalt")
    painted = mask.copy()
    if seed:
        j0, j1, i0, i1 = _window(mask, 4)
        m = mask[j0:j1, i0:i1]
        sea = _sea(fin, names)[j0:j1, i0:i1]
        other = ~m & ~sea
        d_in = ndimage.distance_transform_edt(~other) * cell
        noise = _slow_noise(m.shape, cell, FRAY_SCALE, seed, j0, i0)
        keep_old = m & (noise < FRAY_EDGE * (1 - _smoothstep(d_in / FRAY)))
        sub = m & ~keep_old
        labels, count = ndimage.label(sub)
        if count > 1:
            sizes = ndimage.sum(np.ones_like(labels), labels, range(1, count + 1))
            sub = labels == (int(np.argmax(sizes)) + 1)
        painted = np.zeros(mask.shape, bool)
        painted[j0:j1, i0:i1] = sub
        print("basalt biome: %d cells of its edge left to the old ground" % (
            int(mask.sum() - painted.sum())))
    fin["biome"][painted] = own
    biomes[painted] = own
    return biomes, painted


def _causeway_weight(shape0, cell, j0, i0, d_sea=None):
    """Les Marches du Géant (0..1) sur la fenêtre : 1 en leur cœur, fondu sur
    CAUSEWAY_EDGE px (le long de la côte ; vers l'intérieur, à CAUSEWAY_LONG px de la
    mer si `d_sea` est donné, sinon de leur milieu)"""
    rows, cols = shape0
    jj, ii = np.mgrid[j0:j0 + rows, i0:i0 + cols]
    side = _smoothstep((CAUSEWAY_HALF - np.abs(jj * cell - CAUSEWAY[1])) /
                       CAUSEWAY_EDGE)
    if d_sea is None:
        d_sea = np.maximum(0, CAUSEWAY[0] + 140 - ii * cell)
    return side * _smoothstep((CAUSEWAY_LONG - d_sea) / CAUSEWAY_EDGE)


def cliffs(h, fin, names, mask, cell, seed):
    """Le relief de la zone (voir plus haut) : `h` (px) changé sur place, la terre de la
    zone seule. Les distances à la mer de ses cellules (px, la taille de l'île)"""
    j0, j1, i0, i1 = _window(mask, 4)
    m = mask[j0:j1, i0:i1]
    sea = _sea(fin, names)[j0:j1, i0:i1]
    d_sea = ndimage.distance_transform_edt(~sea) * cell
    other = ~m & ~sea
    d_in = ndimage.distance_transform_edt(~other) * cell
    high = CLIFF[0] + (CLIFF[1] - CLIFF[0]) * _slow_noise(m.shape, cell, CLIFF_SCALE,
                                                         seed, j0, i0)
    rise = _smoothstep(d_in / FADE)
    toward = 1 - BACK * _smoothstep(d_sea / BACK_REACH)
    sub = h[j0:j1, i0:i1]
    top = sub + high * rise * toward
    # Les Marches : une marche tous les STEP_W px depuis la mer, jamais plus haut que
    # le plateau ; leurs contremarches nettes (une cellule)
    w = _causeway_weight(m.shape, cell, j0, i0, d_sea)
    stair = np.floor(d_sea / STEP_W) * STEP_H + STEP_FOOT
    stepped = np.minimum(top, np.maximum(stair, sub))
    new = top * (1 - w) + stepped * w
    before = sub.copy()
    sub[m] = new[m]
    lift = (sub - before)[m]
    print("basalt biome: cliffs raised %.0f px on average, up to %.0f; their rim "
          "%.0f-%.0f px over the sea" % (
              lift.mean(), lift.max(),
              np.percentile(sub[m & (d_sea <= cell * 1.5)], 10),
              np.percentile(sub[m & (d_sea <= cell * 1.5)], 90)))
    out = np.full(mask.shape, 1e9)
    out[j0:j1, i0:i1] = d_sea
    return out


def dress(props, prop_types, attrs, h, mask, d_sea, roads, cell, seed):
    """La lande de la côte de basalte (voir plus haut) : les décors ; `h` les hauteurs
    (px), `d_sea` les distances à la mer (px, cliffs)"""
    rows, cols = mask.shape
    depth = ndimage.distance_transform_edt(mask) * cell
    j0, j1, i0, i1 = _window(mask, 2)
    road_d = np.full(mask.shape, 1e9)
    road_d[j0:j1, i0:i1] = ndimage.distance_transform_edt(
        ~_ribbon_mask(mask.shape, roads, cell)[j0:j1, i0:i1]) * cell
    bad = ndimage.binary_dilation((attrs & (A_WATER | A_BRIDGE | A_LAVA | A_ROAD)) != 0,
                                  iterations=1)
    outcrop = np.zeros(mask.shape)
    outcrop[j0:j1, i0:i1] = _slow_noise((j1 - j0, i1 - i0), cell, OUTCROP_SCALE,
                                        seed + 1, j0, i0)
    steps = np.zeros(mask.shape)
    steps[j0:j1, i0:i1] = _causeway_weight((j1 - j0, i1 - i0), cell, j0, i0,
                                           d_sea[j0:j1, i0:i1])
    jungle = {prop_types.index(t) for t in JUNGLE_PLANTS if t in prop_types}
    tree_types = {prop_types.index(t) for t in TREES if t in prop_types}
    gone = {prop_types.index(t) for t in GONE_ANIMALS if t in prop_types}
    palms = {prop_types.index("palm")}
    plant_types = {prop_types.index(t) for t in PLANTS if t in prop_types}

    def at(x, y):
        j, i = int(round(y / cell)), int(round(x / cell))
        return (j, i) if 0 <= j < rows and 0 <= i < cols else None

    # La jungle enlevée (en lisière : gardée de moins en moins, ses arbres de plus en
    # plus petits) ; les animaux de la jungle et de la plage avec elle
    kept, removed, shrunk, animals = [], 0, 0, 0
    for p in props:
        c = at(p[1], p[2])
        if c and mask[c] and p[0] in gone:
            animals += 1
            continue
        if c and mask[c] and p[0] in jungle:
            u = local_uniform(seed + 2, p[1], p[2])[0]
            share = depth[c] / EDGE_MIX
            # (les palmiers jamais : la jungle humide, pas la lande salée)
            if share > 0.3 + 0.7 * u or p[0] in palms:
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
    t_prop = prop_types.index("basaltprop")
    t_rock, t_pebbles = prop_types.index("rock"), prop_types.index("pebbles")
    t_birds = prop_types.index("birds")
    gj = np.arange((j0 * cell) // PLANT_STEP, (j1 * cell) // PLANT_STEP + 1)
    gi = np.arange((i0 * cell) // PLANT_STEP, (i1 * cell) // PLANT_STEP + 1)
    new = []
    placed = np.zeros((0, 2))
    counts = {k: 0 for k in ("organ", "stumps", "tuft", "lichen", "pebbles", "rock",
                             "gulls")}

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
            # (les Marches : leurs pièces à elles, places)
            if steps[c] > 0.05:
                continue
            share = min(1.0, depth[c] / DEPTH)
            rim = d_sea[c] < RIM
            crop = outcrop[c] > OUTCROP
            fill = FILL[1] + (FILL[0] - FILL[1]) * share
            if rim or crop:
                fill = min(0.62, fill * 2.0)
            if u[2] > fill or not free(x, y):
                continue
            rot = int(u[5] * 360)
            v = u[3]
            if rim:
                kind = "organ" if v < RIM_ORGAN else \
                    "stumps" if v < RIM_ORGAN + RIM_STUMPS else "lichen"
            elif crop:
                kind = "organ" if v < 0.3 else "stumps" if v < 0.65 else \
                    "pebbles" if v < 0.8 else "tuft"
            else:
                edges = np.cumsum([TUFT_SHARE, LICHEN_SHARE, PEBBLE_SHARE, STUMPS_SHARE,
                                   ROCK_SHARE])
                kinds = ["tuft", "lichen", "pebbles", "stumps", "rock"]
                kind = next((k for k, e in zip(kinds, edges) if v < e), "tuft")

            def scaled(lo_hi):
                return int(lo_hi[0] + u[4] * (lo_hi[1] - lo_hi[0]))

            px, py = int(round(x)), int(round(y))
            if kind == "organ":
                new.append([t_prop, px, py, scaled(ORGAN_SCALE), rot, ORGAN])
            elif kind == "stumps":
                new.append([t_prop, px, py, scaled(STUMPS_SCALE), rot, STUMPS])
            elif kind == "tuft":
                new.append([t_prop, px, py, scaled(TUFT_SCALE), rot, TUFT])
            elif kind == "lichen":
                new.append([t_prop, px, py, scaled(LICHEN_SCALE), rot, LICHEN])
            elif kind == "pebbles":
                # (des galets noirs : la teinte du basalte sombre)
                new.append([t_pebbles, px, py, scaled(PEBBLE_SCALE), rot, 2])
            else:
                new.append([t_rock, px, py, scaled(ROCK_SCALE), rot, 0])
            counts[kind] += 1
            placed = np.vstack([placed, (x, y)])
    # Les mouettes au-dessus des falaises
    step, keep, reach = GULLS
    for a in range((j0 * cell) // step, (j1 * cell) // step + 1):
        for b in range((i0 * cell) // step, (i1 * cell) // step + 1):
            u = local_uniform(seed + 3, a, b, n=5)
            x = (b + 0.2 + 0.6 * u[0]) * step
            y = (a + 0.2 + 0.6 * u[1]) * step
            c = at(x, y)
            if not c or not mask[c] or u[2] > keep or d_sea[c] > reach:
                continue
            new.append([t_birds, int(round(x)), int(round(y)), int(90 + u[3] * 40),
                        int(u[4] * 360), 0])
            counts["gulls"] += 1
    print("basalt biome: %d jungle plants removed, %d edge trees shrunk, %d animals "
          "gone; planted %s" % (removed, shrunk, animals, ", ".join(
              "%d %s" % (v, k) for k, v in counts.items())))
    return props + new


# ---- Les découvertes de la zone (carnet-catalog.ts, région « basalte ») ----

#: Les pièces (type, variante)
ORGAN_P = ("basaltprop", ORGAN)
STUMPS_P = ("basaltprop", STUMPS)
PAVE_P = ("basaltprop", PAVE)
NETS_P = ("basaltprop", NETS)
LICHEN_P = ("basaltprop", LICHEN)
FISHHUT = ("fishhut", 0)
CRATE = ("crate", 0)
BARREL = ("barrel", 0)
WRECK = ("wreck", 0)
FOAM = ("foam", 0)
CAIRN = ("alpinesite", 512)
#: Un modèle dessiné 1,5 px par unité à l'échelle 100
DRAWN = 1.5
#: Les plantes et pierres enlevées autour d'un lieu (px au-delà de sa plateforme)
PLACE_CLEAR = 30
#: Les lieux : id (carnet-catalog.ts), nom, point (px), rayon de la plateforme (px ;
#: 0 : le sol laissé tel quel), vers où il regarde (un point px : son devant, +y du
#: modèle), ses pièces (type, variante, x, y en unités du modèle dans son repère, son
#: tour en plus, échelle %) ; `clear` : le rayon dégagé (px) autour
PLACES = [
    {
        # (la cabane du guetteur au nord, sur la falaise : la cabane de pêcheur, ses
        # filets qui sèchent, ses bouées, ses casiers, ses tonneaux ; un cairn au bord)
        "id": "basalte-cabane", "name": "Cabane du Guetteur",
        "at": (27560, 8330), "platform": 46, "face": (28100, 8330),
        "pieces": [
            (FISHHUT, -6, -4, 0, 110),
            (NETS_P, 18, -10, 80, 110),
            (NETS_P, -20, 10, 100, 100),
            (CRATE, 10, 14, 15, 60),
            (BARREL, 16, 12, 0, 55),
            (BARREL, 4, 18, 0, 50),
            (CAIRN, 26, 10, 0, 90),
        ],
    },
    {
        # (la lande des macareux au milieu, sur la falaise : une grande lande rase, des
        # orgues sur son bord ; la place de son dérapage)
        "id": "basalte-lande", "name": "Lande des Macareux",
        "at": (27460, 9840), "platform": 60, "face": (28100, 9840),
        "clear": 170,
        "pieces": [
            (CAIRN, 0, 0, 0, 110),
            (LICHEN_P, -12, 8, 40, 110),
            (STUMPS_P, 14, -10, 10, 120),
        ],
    },
    {
        # (les Marches du Géant au sud : la falaise ouverte en marches pavées de
        # colonnes jusqu'à la mer, des orgues de part et d'autre, l'écume à leur pied,
        # une épave échouée au large ; d'où l'on saute)
        "id": "basalte-marches", "name": "Marches du Géant",
        "at": (27420, 11330), "platform": 0, "face": (28100, 11330),
        "causeway": True,
        "pieces": [],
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


#: La chaussée : ses pavés sur une grille hexagonale (px entre eux), le milieu de
#: chaque marche seul (px du bord de la marche au moins), les colonnes dans la mer (px
#: du rivage au plus), les orgues de ses flancs (le fondu des Marches entre ces parts),
#: l'écume à son pied (px du rivage), l'épave au large (px, son tour)
PAVE_STEP = 20
PAVE_EDGE = 12
PAVE_KEEP = 0.78
PAVE_SEA = 80
FLANK = (0.08, 0.55)
FOAM_AT = (30, 70)
WRECK_AT = (28030, 11520, 200)


def _causeway(h, fin, names, d_sea, d_water, cell, piece, seed):
    """La chaussée des Marches du Géant : ses pavés de colonnes sur les marches et dans
    la mer, les orgues de ses flancs, l'écume à son pied, l'épave au large. Leur
    nombre"""
    rows, cols = h.shape
    sea = _sea(fin, names)
    cx, cy = CAUSEWAY
    weight = _causeway_weight(d_sea.shape, cell, 0, 0, np.where(sea, 0, d_sea))
    reach_x = CAUSEWAY_LONG + 200
    reach_y = CAUSEWAY_HALF + CAUSEWAY_EDGE + 40
    count = {"pave": 0, "sea": 0, "flank": 0, "foam": 0}
    for row in range(-int(reach_y / (PAVE_STEP * 0.866)),
                     int(reach_y / (PAVE_STEP * 0.866)) + 1):
        for col in range(-int(reach_x / PAVE_STEP), int(200 / PAVE_STEP) + 1):
            x = cx + (col + 0.5 * (row % 2)) * PAVE_STEP
            y = cy + row * PAVE_STEP * 0.866
            j, i = int(round(y / cell)), int(round(x / cell))
            if not (0 <= j < rows and 0 <= i < cols):
                continue
            w = float(weight[j, i])
            u = local_uniform(seed, row, col, n=4)
            if sea[j, i]:
                # (dans la mer : des colonnes qui émergent, de moins en moins loin)
                if d_water[j, i] < PAVE_SEA * (0.4 + 0.6 * w) and w > 0.3 and \
                        u[0] < 0.4:
                    piece(STUMPS_P, x, y, int(70 + u[1] * 50), u[2] * 360)
                    count["sea"] += 1
                continue
            if w > FLANK[1]:
                # (sur les marches : au milieu de chacune, pas sur la contremarche)
                along = d_sea[j, i] % STEP_W
                if along < PAVE_EDGE or along > STEP_W - PAVE_EDGE * 0.5 or \
                        u[3] > PAVE_KEEP:
                    continue
                piece(PAVE_P, x, y, int(95 + u[1] * 20), u[2] * 360)
                count["pave"] += 1
            elif w > FLANK[0] and u[0] < 0.3:
                piece(ORGAN_P, x, y, int(110 + u[1] * 60), u[2] * 360)
                count["flank"] += 1
    return count


def places(props, prop_types, h, fin, names, d_sea, cell, seed):
    """Les découvertes de la zone posées (leurs plateformes dans `h`, px, changé sur
    place) : les décors, et leurs points [(id, nom, x, y)]"""
    hard = fin["water"] | fin["lava"] | fin["road"] | fin["bridge"] | fin["circuit"]
    plants = {prop_types.index(t) for t in PLANTS if t in prop_types}
    new, spots, clear = [], [], []
    sea = _sea(fin, names)
    d_water = ndimage.distance_transform_edt(sea) * cell

    def piece(kind, x, y, scale, rot):
        name, variant = kind
        p = [prop_types.index(name), int(round(x)), int(round(y)), int(scale),
             int(round(rot)) % 360]
        if variant:
            p.append(variant)
        elif name in ("crate", "barrel", "foam", "wreck", "fishhut"):
            p.append(0)
        new.append(p)

    causeway = {}
    for place in PLACES:
        x, y = place["at"]
        fx, fy = place["face"]
        rot = _facing(fx - x, fy - y)
        if place["platform"]:
            _platform(h, hard, cell, x, y, place["platform"])
        for kind, u, v, dturn, scale in place["pieces"]:
            px, py = _to_map(x, y, rot, 100, u, v)
            piece(kind, px, py, scale, rot + dturn)
        if place.get("causeway"):
            causeway = _causeway(h, fin, names, d_sea, d_water, cell, piece, seed)
            # (l'écume au pied des marches et des orgues, sur l'eau)
            cx, cy = CAUSEWAY
            for k in range(7):
                fy_ = cy + (k - 3) / 3 * (CAUSEWAY_HALF + 40)
                for fx_ in range(cx - 200, cx + 500, 8):
                    j, i = int(round(fy_ / cell)), int(round(fx_ / cell))
                    if sea[j, i] and FOAM_AT[0] <= d_water[j, i] <= FOAM_AT[1]:
                        piece(FOAM, fx_, fy_, 110 + 10 * (k % 3), k * 47)
                        causeway["foam"] += 1
                        break
            wx, wy, wr = WRECK_AT
            j, i = int(round(wy / cell)), int(round(wx / cell))
            if sea[j, i]:
                piece(WRECK, wx, wy, 125, wr)
                causeway["wreck"] = 1
            clear.append((CAUSEWAY[0] - 100, CAUSEWAY[1], CAUSEWAY_HALF + 160))
        clear.append((x, y, place.get("clear", place["platform"] + PLACE_CLEAR)))
        spots.append((place["id"], place["name"], x, y))

    kept = [p for p in props if not (p[0] in plants and any(
        math.hypot(p[1] - cx, p[2] - cy) < r for cx, cy, r in clear))]
    print("basalt biome: places %s; %d pieces (causeway %s), %d plants cleared" % (
        ", ".join("%s (%d, %d)" % (s[1], s[2], s[3]) for s in spots), len(new),
        causeway, len(props) - len(kept)))
    return kept + new, spots



# ---- Ses animaux ----

#: Les macareux (par trois) au bord des falaises : une grille (px), la part gardée, px
#: de la mer au plus, loin des routes (px) ; leurs échelles (%)
PUFFINS = (260, 0.7, 200, 60, (80, 94))
#: Les phoques sur les rochers bas (px au-dessus de la mer au plus, px de la mer au
#: plus) : une grille (px), la part gardée ; leurs échelles (%)
SEALS = (90, 0.8, 26, 170, (86, 100))
#: Loin des autres animaux (px), du bâti (px), des lieux (px ; les Marches : leur bas)
ANIMAL_APART = 60
ANIMAL_BUILT = 26
ANIMAL_PLACE = 90
#: Près des belvédères (les lieux de la zone, vus du kart) : tant de groupes de
#: macareux de plus devant chacun (du côté de la mer, entre ces distances du lieu, px :
#: hors de sa plateforme, à portée du kart qui s'y arrête), entre ces distances de la
#: mer (px), loin l'un de l'autre (px) ; tant de phoques de plus sur les marches
NEAR_PUFFINS = (4, (75, 170), (24, 600), 34)
NEAR_SEALS = 3


def fauna(props, prop_types, attrs, h, mask, d_sea, cell, seed):
    """Les macareux et les phoques de la zone : [type, x, y, échelle, tour, teinte]"""
    rows, cols = mask.shape
    j0, j1, i0, i1 = _window(mask, 2)
    bad = ndimage.binary_dilation((attrs & (A_WATER | A_BRIDGE | A_LAVA | A_ROAD)) != 0,
                                  iterations=1)
    near = [(p[1], p[2], prop_types[p[0]]) for p in props
            if i0 * cell - 80 <= p[1] <= i1 * cell + 80 and
            j0 * cell - 80 <= p[2] <= j1 * cell + 80]
    animals = [(x, y) for x, y, t in near if t in ANIMALS and t != "birds"]
    built = [(x, y) for x, y, t in near if t not in ANIMALS and t not in PLANTS]
    tall = [(x, y) for x, y, t in near if t == "basaltprop"]
    out = []
    t = prop_types.index("puffin")
    step, keep, reach, _, scales = PUFFINS
    for a in range((j0 * cell) // step, (j1 * cell) // step + 1):
        for b in range((i0 * cell) // step, (i1 * cell) // step + 1):
            u = local_uniform(seed, t, a, b, n=5)
            x = (b + 0.2 + 0.6 * u[0]) * step
            y = (a + 0.2 + 0.6 * u[1]) * step
            j, i = int(round(y / cell)), int(round(x / cell))
            if not (0 <= j < rows and 0 <= i < cols) or not mask[j, i] or bad[j, i]:
                continue
            if u[2] > keep or d_sea[j, i] > reach or d_sea[j, i] < 30:
                continue
            if any(math.hypot(x - px, y - py) < ANIMAL_PLACE
                   for px, py in (pl["at"] for pl in PLACES if pl["platform"])):
                continue
            if any(math.hypot(x - ax, y - ay) < ANIMAL_APART for ax, ay in animals) or \
                    any(math.hypot(x - bx_, y - by_) < ANIMAL_BUILT for bx_, by_ in built) or \
                    any(math.hypot(x - bx_, y - by_) < 14 for bx_, by_ in tall):
                continue
            out.append([t, int(round(x)), int(round(y)),
                        int(scales[0] + u[3] * (scales[1] - scales[0])),
                        int(u[4] * 360), 0])
            animals.append((x, y))
    # (les phoques : sur la terre basse de la zone, au bord de l'eau ; aux Marches,
    # leurs dernières marches)
    t = prop_types.index("seal")
    step, keep, low, reach, scales = SEALS
    for a in range((j0 * cell) // step, (j1 * cell) // step + 1):
        for b in range((i0 * cell) // step, (i1 * cell) // step + 1):
            u = local_uniform(seed + 1, t, a, b, n=5)
            x = (b + 0.2 + 0.6 * u[0]) * step
            y = (a + 0.2 + 0.6 * u[1]) * step
            j, i = int(round(y / cell)), int(round(x / cell))
            if not (0 <= j < rows and 0 <= i < cols) or not mask[j, i] or bad[j, i]:
                continue
            if u[2] > keep or h[j, i] > low or d_sea[j, i] > reach:
                continue
            if any(math.hypot(x - ax, y - ay) < ANIMAL_APART * 1.4 for ax, ay in animals) \
                    or any(math.hypot(x - bx_, y - by_) < ANIMAL_BUILT for bx_, by_ in built):
                continue
            out.append([t, int(round(x)), int(round(y)),
                        int(scales[0] + u[3] * (scales[1] - scales[0])),
                        int(u[4] * 360), int(u[3] > 0.6)])
            animals.append((x, y))
    # (près des lieux : des macareux en groupe au bord de la falaise, des phoques sur
    # les marches, là où le kart s'arrête regarder)
    count, (near_lo, near_hi), (sea_lo, sea_hi), apart = NEAR_PUFFINS
    t_puffin, t_seal = prop_types.index("puffin"), prop_types.index("seal")
    for k, place in enumerate(PLACES):
        px0, py0 = place["at"]
        kind = t_seal if place.get("causeway") else t_puffin
        want = NEAR_SEALS if kind == t_seal else count
        scales = (SEALS if kind == t_seal else PUFFINS)[-1]
        got = 0
        for n in range(160):
            if got >= want:
                break
            u = local_uniform(seed + 7, k, n, n=5)
            # (entre le lieu et la mer devant lui, à near_hi px au plus de son axe)
            fx, fy = place["face"]
            ln = math.hypot(fx - px0, fy - py0)
            # (les phoques : sur les dernières marches, au bord de l'eau)
            lo, hi = (200, 440) if kind == t_seal else (near_lo, near_hi)
            r = lo + u[0] * (hi - lo)
            spread = 0.8 if kind == t_seal else 2.2
            a = math.atan2(fy - py0, fx - px0) + (u[1] - 0.5) * spread
            x, y = px0 + math.cos(a) * min(r, ln), py0 + math.sin(a) * min(r, ln)
            j, i = int(round(y / cell)), int(round(x / cell))
            if not (0 <= j < rows and 0 <= i < cols) or not mask[j, i] or bad[j, i]:
                continue
            if kind == t_puffin and not (sea_lo <= d_sea[j, i] <= sea_hi):
                continue
            if kind == t_seal and (h[j, i] > SEALS[2] or d_sea[j, i] > SEALS[3]):
                continue
            if any(math.hypot(x - ax, y - ay) < apart for ax, ay in animals) or \
                    any(math.hypot(x - bx_, y - by_) < ANIMAL_BUILT * 0.6
                        for bx_, by_ in built) or \
                    any(math.hypot(x - bx_, y - by_) < 14 for bx_, by_ in tall):
                continue
            out.append([kind, int(round(x)), int(round(y)),
                        int(scales[0] + u[3] * (scales[1] - scales[0])),
                        int(u[2] * 360),
                        int(u[4] > 0.6) if kind == t_seal else 0])
            animals.append((x, y))
            got += 1
    print("basalt biome: %d flocks of puffins, %d seals" % (
        sum(p[0] == prop_types.index("puffin") for p in out),
        sum(p[0] == prop_types.index("seal") for p in out)))
    return props + out


# ---- Le contrôle (check_island.py) ----

#: La zone : au moins tant de cellules ; le cœur (px de la lisière) sans arbre ; son
#: bord de mer au moins RIM_MIN px au-dessus de l'eau sur RIM_SHARE de sa longueur
ZONE_MIN = 9000
CORE = EDGE_MIX
RIM_MIN = 45
RIM_SHARE = 0.7
#: Au moins tant de groupes de macareux, de phoques
FAUNA_MIN = {"puffin": 4, "seal": 2}


def check(info, h, attrs, biomes, props):
    """La côte de basalte d'une île exportée : (problèmes, rapport). Son biome assez
    grand, d'un seul tenant ; ses falaises ; plus un arbre en son cœur ; aucune route ;
    ses découvertes posées ; ses animaux dans le biome, hors des routes et de l'eau"""
    problems, report = [], {}
    ids = [b["id"] for b in info["biomes"]]
    types = info["propTypes"]
    cell = info["cell"]
    if "basalt" not in ids:
        return ["basalt biome: no `basalt` biome"], report
    own = biomes == ids.index("basalt")
    home = own | (biomes == ids.index("blacksand")) if "blacksand" in ids else own
    labels, count = ndimage.label(own)
    cells = int(own.sum())
    report["basalt biome"] = "%d cells in %d piece(s)" % (cells, count)
    if cells < ZONE_MIN:
        problems.append("basalt biome: only %d cells" % cells)
    if count != 1:
        problems.append("basalt biome: %d pieces" % count)
    if (attrs[own] & (A_ROAD | A_BRIDGE)).any():
        problems.append("basalt biome: a road or a bridge in it")
    sea = ((attrs & A_WATER) != 0) & (biomes == ids.index("sea"))
    rim = own & ndimage.binary_dilation(sea) & \
        ~ndimage.binary_dilation(_causeway_weight(own.shape, cell, 0, 0) > 0.05,
                                 iterations=4) & \
        (ndimage.distance_transform_edt(own | sea) * cell > FADE)
    high = float((h[rim] >= RIM_MIN).mean()) if rim.any() else 0.0
    if high < RIM_SHARE:
        problems.append("basalt biome: its cliffs over the sea on %.0f %% of its rim "
                        "only" % (high * 100))
    depth = ndimage.distance_transform_edt(own) * cell
    rows, cols = own.shape

    def at(x, y):
        j, i = int(round(y / cell)), int(round(x / cell))
        return (j, i) if 0 <= j < rows and 0 <= i < cols else None

    trees = {types.index(t) for t in TREES if t in types}
    core = [p for p in props if p[0] in trees and at(p[1], p[2]) and
            depth[at(p[1], p[2])] > CORE]
    if core:
        problems.append("basalt biome: %d trees in its core, first (%d, %d)" % (
            len(core), core[0][1], core[0][2]))
    for place in PLACES:
        x, y = place["at"]
        if not own[at(x, y)]:
            problems.append("basalt biome: %s outside it" % place["name"])
        name, variant = place["pieces"][0][0] if place["pieces"] else PAVE_P
        if not any(p[0] == types.index(name) and (not variant or (
                len(p) > 5 and p[5] == variant)) and
                math.hypot(p[1] - x, p[2] - y) < (60 if place["pieces"] else 420)
                for p in props):
            problems.append("basalt biome: %s's piece missing" % place["name"])
    counts = {}
    for kind, least in FAUNA_MIN.items():
        t = types.index(kind)
        mine = [p for p in props if p[0] == t]
        counts[kind] = len(mine)
        if len(mine) < least:
            problems.append("basalt biome: %d %s" % (len(mine), kind))
        for p in mine:
            c = at(p[1], p[2])
            # (la Côte noire a les siens, sur son sable : east_coast.py)
            if not c or not home[c] or attrs[c] & (A_WATER | A_ROAD | A_LAVA):
                problems.append("basalt biome: a %s off its ground at (%d, %d)" % (
                    kind, p[1], p[2]))
    organs = sum(1 for p in props if p[0] == types.index("basaltprop") and
                 len(p) > 5 and p[5] == ORGAN)
    report["basalt biome"] += "; cliffs over %.0f %% of its rim; %d organ groups; " \
        "%d puffin flocks, %d seals" % (high * 100, organs, counts["puffin"],
                                        counts["seal"])
    return problems, report
