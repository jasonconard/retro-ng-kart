"""
Les piliers de grès (biome `sandstone`, « Piliers de grès », étape 4 de la feuille de
route graphique, le dernier lot) : une terre nouvelle au sud-est, des gorges profondes
taillées dans un plateau de grès couvert d'herbe, une rivière au fond, des aiguilles de
grès arborées qui montent du fond des gorges (type Zhangjiajie), de grandes griffes
rocheuses courbes, des cascades qui tombent du plateau, des ponts de corde entre les
corniches et les buttes. Une zone complète (carnet « Les piliers de grès », ses lieux,
ses trois défis, sa faune, sa météo), sans boss pour l'instant.

Où : dans la mer du sud-est, au sud du grand désert et de la Station orbitale, que
l'île agrandie d'une rangée de régions (island1_map.py `grow_south`) laisse libre. La
terre nouvelle tient à l'ancienne par un isthme de sable au sud de la Station orbitale
(une route y descend depuis la route du désert) ; ailleurs, une baie et un détroit
l'en séparent. Tout est levé après tout le reste, dans les cellules qui étaient de la
mer : l'ancienne île garde chaque point, chaque décor (seule sa plage touche l'isthme).

Appelé par l'export d'island1_map.py après `grow_south` (le dernier des décors) :

- `raise_land` : la terre levée dans la mer (COAST, son bord bruité), son relief : un
  plateau (TOP px, une rampe douce depuis l'isthme au nord, des falaises droites dans
  la mer au sud, à l'est et à l'ouest), deux gorges taillées dedans (GORGES : leurs
  murs à pic, leurs vires à mi-hauteur, leur fond qui descend vers la mer), leurs
  rivières (RIVERS, peu profondes : on en sort), les buttes au fond des gorges (BUTTES,
  sommets plats d'herbe, flancs à pic : on y va par les ponts de corde), la faille
  (CLEFT, de quoi sauter), les ruisseaux du plateau qui tombent en cascades (FALLS),
  leurs vasques ; le sentier en corniche qui descend dans la gorge (LEDGE_TRAIL).
  Les biomes : le grès, la plage à l'isthme et à l'embouchure. La mer, la ligne de
  côte et les hauts-fonds recalculés dans la fenêtre de la zone (rien ne bouge hors
  d'elle).
- `lay_ways` : la route de l'isthme (depuis la route du désert) et les sentiers du
  plateau, leur sol aplani, rendus comme les autres (`roads`).
- `dress` (tirages par position) : les aiguilles et les gros piliers au fond des gorges
  (`sandstoneprop` NEEDLE, TOWER, STUMP), les griffes et l'arche (ARCH, CLAW), les pins
  de Huangshan et les blocs du plateau, l'herbe et les fleurs des corniches, la brume
  au fond des gorges, les cascades (waterfalls.py `lay_fall`), une barrière au
  belvédère.
- `places` : les découvertes de la zone (le carnet, carnet-catalog.ts, région
  « gres »).
- `fauna` : des rhinopithèques dorés (`goldmonkey`) sur les corniches et les buttes,
  des gorals (`goral`) sur les vires, des aigles (`eagle`) au-dessus des gorges.
- `decks` : les ponts de corde (decks.py, `suspended`) entre les corniches et les
  buttes.
- `check` (check_island.py, « sandstone biome ») : la zone d'un seul tenant, ses
  gorges assez profondes, ses rivières, ses cascades, ses ponts, ses lieux, ses
  animaux à leur place.
"""

import math

import numpy as np
from scipy import ndimage

from local_random import local_rng, local_uniform

#: La fenêtre de la zone (cellules : j0, j1, i0, i1) : tout ce module y travaille
WINDOW = (1090, 1396, 1415, 1780)
#: La côte de la terre nouvelle (cellules, sens horaire depuis l'isthme ; ses deux
#: premiers points dans l'ancienne île : l'isthme s'y soude), son bord bruité (cellules :
#: les bosses lentes, le grain)
COAST = [(1556, 1118), (1602, 1112), (1606, 1150), (1618, 1168), (1650, 1174),
         (1686, 1170), (1716, 1180), (1736, 1200), (1745, 1232), (1740, 1266),
         (1724, 1298), (1700, 1320), (1664, 1336), (1622, 1344), (1604, 1352),
         (1570, 1350), (1530, 1342), (1494, 1328), (1464, 1308), (1447, 1282),
         (1449, 1256), (1468, 1236), (1498, 1222), (1528, 1208), (1546, 1186),
         (1552, 1152)]
COAST_WOBBLE = 4.0
COAST_GRAIN = 1.2
#: Le plateau : sa hauteur (px, ± son bruit lent de PLATEAU_SCALE px), sa rampe depuis
#: l'isthme (y des cellules où il commence à monter, où il est en haut), la pente des
#: plages au nord (px par cellule), où les falaises commencent (y : du nord au sud)
TOP = 224.0
TOP_WOBBLE = 16.0
PLATEAU_SCALE = 900
RAMP = (1168, 1244)
FOOT = 22.0
BEACH_SLOPE = 5.0
CLIFFS = (1196, 1232)
#: Le fondu sur l'ancienne île (cellules de sa terre la plus proche)
OLD_BLEND = 8.0
#: Les gorges : (x, y, demi-largeur, fond) en cellules et px ; la montée du fond vers
#: les murs (px), les murs (cellules par marche), les vires (hauteur en part du mur,
#: largeur en cellules au plus, leur bruit lent)
GORGES = [
    # la Gorge des Mille Piliers, du nord-est à l'embouchure au sud
    [(1702, 1228, 6, 96), (1694, 1236, 12, 90), (1676, 1248, 22, 80),
     (1648, 1260, 30, 66), (1618, 1272, 30, 52), (1600, 1292, 24, 38),
     (1592, 1316, 16, 22), (1588, 1338, 12, 8), (1586, 1366, 12, 0)],
    # son bras ouest, de la cascade de l'ouest à la confluence
    [(1474, 1268, 6, 84), (1486, 1272, 12, 78), (1512, 1280, 20, 68),
     (1542, 1286, 22, 58), (1570, 1290, 20, 48), (1596, 1294, 18, 39)],
]
BANK_RISE = 16.0
WALL_STEP = 1.0
LEDGE_AT = 0.42
LEDGE_WIDE = 2.4
LEDGE_SCALE = 700
#: Les rivières au fond des gorges (cellules ; leur surface : le fond moins RIVER_DROP
#: px) : leur demi-largeur (cellules, ± son bruit), la rive basse (cellules au-delà)
RIVERS = [
    [(1702, 1228), (1694, 1237), (1676, 1252), (1650, 1268), (1624, 1282),
     (1604, 1296), (1594, 1316), (1589, 1338), (1586, 1368)],
    [(1474, 1268), (1488, 1274), (1514, 1284), (1544, 1292), (1572, 1296),
     (1596, 1298)],
]
RIVER_HALF = 2.2
RIVER_DROP = 3.0
LOW_BANK = 2.5
#: Les buttes au fond des gorges (cellules : x, y, rayon ; leur sommet px) : flancs à
#: pic, sommet d'herbe presque plat ; leur nom (le carnet, les ponts)
BUTTES = [
    ("nuages", (1640, 1250, 7.5), 206.0),
    ("singe", (1612, 1262, 6.0), 198.0),
    ("ouest", (1532, 1276, 6.0), 210.0),
    ("sud", (1626, 1295, 6.5), 228.0),
]
BUTTE_WOBBLE = 0.18
#: La faille du Tigre (cellules), sa demi-largeur (cellules), sa profondeur sous le
#: plateau (px), le tremplin naturel de son bord nord (px de plus, cellules de long)
CLEFT = [(1488, 1234), (1498, 1245), (1506, 1256)]
CLEFT_HALF = 2.4
CLEFT_DEEP = 70.0
CLEFT_LIP = (9.0, 4.0)
#: La largeur de ses parois (cellules : presque une marche, chaque facette qui touche
#: le haut et le bas à plus de 55°, toute en roche)
CLEFT_WALL = 0.3
#: Les ruisseaux du plateau qui tombent en cascades : leur ligne (cellules, de la
#: source à la gorge), le rayon de leur source (cellules), la demi-largeur de leur
#: eau, de leur lit (cellules), leur eau sous le plateau (px)
FALLS = [
    # la Cascade du Dragon, à la tête de la grande gorge
    [(1730, 1244), (1722, 1236), (1716, 1228), (1702, 1228)],
    # la cascade de l'ouest, à la tête du bras ouest
    [(1470, 1240), (1474, 1250), (1474, 1268)],
    # la cascade du sud, qui tombe dans la grande gorge depuis le plateau du sud
    [(1652, 1332), (1644, 1320), (1644, 1280)],
]
SPRING_R = 3.0
STREAM_HALF = 1.0
STREAM_BED = 2.4
STREAM_DOWN = 4.0
#: La vasque au pied d'une cascade (cellules) et le ruisseau qui la relie à la rivière
POOL_R = 3.2

#: La rampe qui remonte du fond de la grande gorge au plateau du sud (cellules : son
#: pied, son haut ; sa demi-largeur) : une tranchée taillée dans le grès, un sentier
#: herbeux ; on ne reste jamais coincé au fond des gorges
RAMP_WAY = ((1652, 1286), (1690, 1300))
RAMP_HALF = 2.2

A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 0x10, 0x20, 0x40, 0x80


def _smoothstep(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def _slow_noise(shape, scale_cells, seed, j0, i0):
    """Un bruit lent (0..1) sur la fenêtre `shape` qui commence à la cellule (j0, i0) :
    des valeurs par nœud d'une grille de `scale_cells` cellules (tirées par position),
    lissées"""
    step = max(1, int(round(scale_cells)))
    rows, cols = shape
    gj = np.arange(j0 // step - 1, (j0 + rows) // step + 3)
    gi = np.arange(i0 // step - 1, (i0 + cols) // step + 3)
    grid = local_uniform(seed, gj[:, None], gi[None, :])[..., 0]
    jj = (np.arange(j0, j0 + rows) / step) - gj[0]
    ii = (np.arange(i0, i0 + cols) / step) - gi[0]
    fine = ndimage.map_coordinates(grid, np.meshgrid(jj, ii, indexing="ij"), order=3)
    return np.clip(fine, 0, 1)


def _corridor(nodes, X, Y):
    """La distance (cellules) de chaque point à une ligne de nœuds (x, y, *valeurs), et
    les valeurs interpolées au point le plus proche, et la part du chemin (0..1)"""
    pts = np.asarray(nodes, float)
    best = np.full(X.shape, np.inf)
    vals = np.zeros(X.shape + (pts.shape[1] - 2,))
    along = np.zeros(X.shape)
    seg = np.hypot(*np.diff(pts[:, :2], axis=0).T)
    total = seg.sum()
    acc = 0.0
    for k in range(len(pts) - 1):
        (ax, ay), (bx, by) = pts[k, :2], pts[k + 1, :2]
        dx, dy = bx - ax, by - ay
        t = np.clip(((X - ax) * dx + (Y - ay) * dy) / (dx * dx + dy * dy), 0, 1)
        d = np.hypot(X - ax - t * dx, Y - ay - t * dy)
        near = d < best
        best = np.where(near, d, best)
        v = pts[k, 2:] + (pts[k + 1, 2:] - pts[k, 2:]) * t[..., None]
        vals = np.where(near[..., None], v, vals)
        along = np.where(near, (acc + t * seg[k]) / total, along)
        acc += seg[k]
    return best, vals, along


def _polygon(poly, X, Y):
    """Les points dans un polygone (cellules)"""
    from PIL import Image, ImageDraw
    x0, y0 = X[0, 0], Y[0, 0]
    img = Image.new("L", (X.shape[1], X.shape[0]), 0)
    ImageDraw.Draw(img).polygon([(x - x0, y - y0) for x, y in poly], fill=1)
    return np.array(img, dtype=bool)


def _signed_polygon(poly, X, Y):
    """La distance signée (cellules) au bord d'un polygone : + dedans, - dehors"""
    inside = _polygon(poly, X, Y)
    pts = np.asarray(list(poly) + [poly[0]], float)
    best = np.full(X.shape, np.inf)
    for k in range(len(pts) - 1):
        (ax, ay), (bx, by) = pts[k], pts[k + 1]
        dx, dy = bx - ax, by - ay
        t = np.clip(((X - ax) * dx + (Y - ay) * dy) / (dx * dx + dy * dy), 0, 1)
        best = np.minimum(best, np.hypot(X - ax - t * dx, Y - ay - t * dy))
    return np.where(inside, best, -best)


def _grid():
    j0, j1, i0, i1 = WINDOW
    Y, X = np.mgrid[j0:j1, i0:i1].astype(np.float64)
    return (slice(j0, j1), slice(i0, i1)), X, Y


def raise_land(h, fin, names, cell, seed):
    """La terre nouvelle levée dans la mer du sud-est (voir le module) : `h` (px, les
    hauteurs comme exportées, l'eau à sa surface) changé sur place, `fin` (water, sea,
    biome, attrs) aussi. Renvoie la zone : ses masques sur l'île entière (`zone` : la
    terre nouvelle, `plateau`, `gorge`, `river`, `stream`, `cliff`), les sommets des
    buttes, les cascades (lèvre, sens, vasque)"""
    win, X, Y = _grid()
    j0, i0 = WINDOW[0], WINDOW[2]
    shape = X.shape
    sea_before = fin["water"][win] & (fin["biome"][win] == names.index("sea"))
    old_land = ~sea_before
    # --- La terre : le polygone, son bord bruité ; seulement dans l'ancienne mer
    wob = (_slow_noise(shape, 22, seed + 1, j0, i0) - 0.5) * 2 * COAST_WOBBLE + \
        (_slow_noise(shape, 5, seed + 2, j0, i0) - 0.5) * 2 * COAST_GRAIN
    signed = _signed_polygon(COAST, X, Y) + wob
    new = (signed > 0) & sea_before
    # (d'un seul tenant, sans trou ni îlot)
    lab, n = ndimage.label(new | old_land)
    keep = lab == lab[int(1300 - j0), int(1600 - i0)]
    new &= keep
    new = ndimage.binary_fill_holes(new | old_land) & ~old_land
    # (pas d'encoche d'une cellule de mer dans la falaise)
    # (la mer d'une cellule entourée de terre surtout : à la terre, jusqu'à plus rien)
    ring = np.ones((3, 3)); ring[1, 1] = 0
    for _ in range(8):
        crowd = ndimage.convolve((new | old_land).astype(float), ring, mode="nearest")
        more = (crowd >= 5) & sea_before & ~old_land & ~new & \
            ndimage.binary_dilation(new, iterations=2)
        if not more.any():
            break
        new |= more
    land = old_land | new
    d_sea = ndimage.distance_transform_edt(land)
    d_old, (oj, oi) = ndimage.distance_transform_edt(~old_land, return_indices=True)
    # --- Le plateau : la rampe depuis l'isthme, les plages au nord, les falaises
    top = TOP + (_slow_noise(shape, PLATEAU_SCALE / cell, seed + 3, j0, i0) - 0.5) * \
        2 * TOP_WOBBLE
    ramp = _smoothstep((Y - RAMP[0]) / (RAMP[1] - RAMP[0]))
    plateau_h = FOOT + (top - FOOT) * ramp
    cliffy = _smoothstep((Y - CLIFFS[0]) / (CLIFFS[1] - CLIFFS[0]))
    beach = 1.5 + BEACH_SLOPE * (d_sea - 0.5)
    g = np.minimum(plateau_h, beach / np.maximum(1 - cliffy, 0.02))
    # (fondu sur l'ancienne île : à sa terre la plus proche sur OLD_BLEND cellules)
    hw = h[win]
    near_old = hw[oj, oi]
    blend = _smoothstep(d_old / OLD_BLEND)
    g = near_old + (g - near_old) * blend
    # --- Les gorges : leur fond, leurs murs à pic, leurs vires
    ledge_n = _slow_noise(shape, LEDGE_SCALE / cell, seed + 4, j0, i0)
    # (pas de vire sous les cascades : leur jet tombe le long d'un mur droit, d'une seule
    # marche)
    sheer = np.zeros(shape, bool)
    for line in FALLS:
        sheer |= _corridor([(x, y, 0) for x, y in line[-2:]], X, Y)[0] < 8
    ledge_n = np.where(sheer, 0.0, ledge_n)
    wall_n = (_slow_noise(shape, 3, seed + 5, j0, i0) - 0.5) * 2.2
    gorge = np.zeros(shape, bool)
    floor_all = np.full(shape, np.inf)
    for k, nodes in enumerate(GORGES):
        d, vals, _ = _corridor(nodes, X, Y)
        half, floor = vals[..., 0] + wall_n, vals[..., 1]
        rd, _, _ = _corridor([(x, y, 0) for x, y in RIVERS[k]], X, Y)
        inner = floor + BANK_RISE * _smoothstep((rd - RIVER_HALF - LOW_BANK) / 6.0)
        inner = np.minimum(inner, floor + BANK_RISE)
        wide = np.clip((ledge_n - 0.45) * 2.5, 0, 1) * LEDGE_WIDE
        ledge = floor + (g - floor) * LEDGE_AT
        e = d - half
        wall = np.where(e < WALL_STEP, inner + (ledge - inner) * _smoothstep(e / WALL_STEP),
                        np.where(e < WALL_STEP + wide, ledge,
                                 ledge + (g - ledge) * _smoothstep(
                                     (e - WALL_STEP - wide) / WALL_STEP)))
        cut = np.where(e < 0, inner, np.where(sheer, np.where(e < 0.5, inner, g), wall))
        inside = (e < 2 * WALL_STEP + wide) & land
        g = np.where(inside, np.minimum(g, cut), g)
        gorge |= (e < 0) & land
        floor_all = np.where(e < 0, np.minimum(floor_all, floor), floor_all)
    # --- Les buttes : sommets plats, flancs à pic
    buttes = {}
    for name, (bx, by, r), top_h in BUTTES:
        ang = np.arctan2(Y - by, X - bx)
        wob_b = 1 + BUTTE_WOBBLE * (np.sin(3 * ang + bx) * 0.6 + np.sin(5 * ang + by) * 0.4)
        dist = np.hypot(X - bx, Y - by) / (r * wob_b)
        dome = top_h + 4 * (1 - np.clip(dist, 0, 1) ** 2)
        g = np.where(dist < 1, np.maximum(g, dome), g)
        buttes[name] = (bx * cell, by * cell, r * cell, top_h)
    # --- La rampe du fond de la gorge au plateau du sud (son profil droit, du fond au
    # plateau ; une tranchée : ses bords à pic)
    (ax, ay), (bx, by) = RAMP_WAY
    rd, rv, _ = _corridor([(ax, ay, 0.0), (bx, by, 1.0)], X, Y)
    za = float(g[int(ay - j0), int(ax - i0)])
    zb = float(g[int(by - j0), int(bx - i0)])
    on_ramp = (rd < RAMP_HALF) & land
    g = np.where(on_ramp, za + (zb - za) * rv[..., 0], g)
    # --- La faille du Tigre : étroite et profonde, son bord nord relevé en tremplin
    cd, _, _ = _corridor([(x, y, 0) for x, y in CLEFT], X, Y)
    side = _side_of(CLEFT, X, Y)
    lip_h, lip_long = CLEFT_LIP
    lip = (side > 0) & (cd >= CLEFT_HALF) & (cd < CLEFT_HALF + lip_long)
    g = np.where(lip, g + lip_h * _smoothstep((CLEFT_HALF + lip_long - cd) / lip_long), g)
    # (son fond remonte au plateau à ses deux bouts : on en ressort en roulant)
    _, _, c_along = _corridor([(x, y, 0) for x, y in CLEFT], X, Y)
    deep = CLEFT_DEEP * np.clip(np.sin(np.pi * c_along) * 1.6, 0, 1)
    # (ses parois presque à pic, sans arrondi en haut ni en bas : un arrondi laissait
    # sous le bord des facettes à 40-55°, mi-herbe mi-roche sous la lumière du sol
    # (hub-ground : la roche des pentes fondue de 40 à 55°), une bande verte
    # translucide le long de la paroi)
    g = np.where(cd < CLEFT_HALF,
                 g - deep * np.clip((CLEFT_HALF - cd) / CLEFT_WALL, 0, 1), g)
    # (les points seuls d'un bord à pic ramenés près de leurs voisins : pas de colonne)
    from gorge import despike
    g = np.where(new, despike(np.where(land, g, hw), new), g)
    # --- Les rivières : leur eau à la surface du fond moins RIVER_DROP
    water = np.zeros(shape, bool)
    surface = np.full(shape, np.inf)
    river_n = (_slow_noise(shape, 4, seed + 6, j0, i0) - 0.5) * 0.6
    for k, line in enumerate(RIVERS):
        d, vals, _ = _corridor([(x, y, f) for (x, y), f in zip(
            line, _river_levels(GORGES[k], line))], X, Y)
        wet = (d < RIVER_HALF + river_n) & new
        water |= wet
        surface = np.where(wet, np.minimum(surface, vals[..., 0] - RIVER_DROP), surface)
    # --- Les ruisseaux du plateau et leurs vasques au pied des cascades
    falls = []
    for k, line in enumerate(FALLS):
        g, water, surface, fall = _stream(g, water, surface, line, X, Y, new, cell)
        falls.append(fall)
    # (la mer à l'embouchure : la rivière y descend au niveau 0)
    river_mask = water & new
    g = np.where(water, surface, g)
    sea_now = ~land
    g = np.where(sea_now, hw, g)
    # --- Écrit dans l'île
    hw_new = np.where(new, g, hw)
    h[win] = hw_new
    zone = np.zeros(h.shape, bool)
    zone[win] = new
    full = lambda m: _full(h.shape, win, m)  # noqa: E731
    fin["water"][win] = np.where(new, water, fin["water"][win])
    fin["sea"][win] = np.where(new, False, fin["sea"][win])
    sand, beach_id = names.index("sandstone"), names.index("beach")
    low = new & ~water & (g < 14) & (d_sea < 7)
    b = fin["biome"][win]
    b = np.where(new, sand, b)
    b = np.where(low, beach_id, b)
    fin["biome"][win] = b
    attrs = fin["attrs"][win]
    attrs = np.where(new, np.where(water, A_WATER, 0), attrs).astype(np.uint8)
    fin["attrs"][win] = attrs
    steep = full(new & ~water & (ndimage.maximum_filter(g, 3) - ndimage.minimum_filter(
        g, 3) > 60))
    return {"zone": zone, "gorge": full(gorge & new), "river": full(river_mask),
            "plateau": full(new & ~gorge & (g > TOP - 3 * TOP_WOBBLE - 20)),
            "steep": steep, "beach": full(low), "buttes": buttes, "falls": falls,
            "d_sea": full(np.where(new, d_sea, 0.0)), "window": win}


def _full(shape, win, m):
    out = np.zeros(shape, m.dtype)
    out[win] = m
    return out


def _side_of(line, X, Y):
    """Le côté d'une ligne (cellules) où est chaque point : + à gauche du sens"""
    d_best = np.full(X.shape, np.inf)
    side = np.zeros(X.shape)
    for (ax, ay), (bx, by) in zip(line[:-1], line[1:]):
        dx, dy = bx - ax, by - ay
        t = np.clip(((X - ax) * dx + (Y - ay) * dy) / (dx * dx + dy * dy), 0, 1)
        d = np.hypot(X - ax - t * dx, Y - ay - t * dy)
        cross = dx * (Y - ay) - dy * (X - ax)
        near = d < d_best
        d_best = np.where(near, d, d_best)
        side = np.where(near, -np.sign(cross), side)
    return side


def _river_levels(gorge, line):
    """Le fond de la gorge sous chaque point de la ligne d'une rivière (px), jamais
    plus haut en aval"""
    pts = np.asarray(line, float)
    d, vals, _ = _corridor(gorge, pts[:, 0:1], pts[:, 1:2])
    levels = vals[:, 0, 1]
    return np.minimum.accumulate(levels)


def _stream(g, water, surface, line, X, Y, new, cell):
    """Un ruisseau du plateau de sa source à la lèvre de la gorge (sa surface jamais
    plus haute en aval, son lit creusé), sa source en étang ; la vasque au pied de la
    cascade, reliée à la rivière. Renvoie g, water, surface et la cascade (lèvre px,
    sens unitaire)"""
    pts = np.asarray(line, float)
    # (pas à pas le long de la ligne, une demi-cellule à la fois)
    seg = np.hypot(*np.diff(pts, axis=0).T)
    s = np.concatenate([[0], np.cumsum(seg)])
    t = np.arange(0, s[-1] + 0.01, 0.5)
    xs, ys = np.interp(t, s, pts[:, 0]), np.interp(t, s, pts[:, 1])
    j0, i0 = WINDOW[0], WINDOW[2]
    gi = lambda x, y: g[int(round(y - j0)), int(round(x - i0))]  # noqa: E731
    start = gi(xs[0], ys[0])
    level = start - STREAM_DOWN
    rim = None
    lip_level = level
    for k in range(len(t)):
        here = gi(xs[k], ys[k])
        if here < level - 30:
            rim = k
            break
        level = min(level, here - STREAM_DOWN)
        lip_level = level
    if rim is None:
        rim = len(t) - 1
    sl = slice(0, rim)
    d, vals, _ = _corridor([(x, y, 0) for x, y in zip(xs[sl], ys[sl])], X, Y)
    # (la surface le long : la plus basse jusque-là)
    levels = []
    level = start - STREAM_DOWN
    for k in range(rim):
        level = min(level, gi(xs[k], ys[k]) - STREAM_DOWN)
        levels.append(level)
    dl, lv, _ = _corridor([(x, y, v) for x, y, v in zip(xs[sl], ys[sl], levels)], X, Y)
    stream_surface = lv[..., 0]
    spring = np.hypot(X - xs[0], Y - ys[0]) < SPRING_R
    wet = ((dl < STREAM_HALF) | spring) & new
    bed = (dl < STREAM_BED) & new & ~wet
    g = np.where(bed, np.minimum(g, stream_surface + 3.0), g)
    water = water | wet
    surface = np.where(wet, np.minimum(surface, np.where(spring, levels[0],
                                                         stream_surface)), surface)
    # La cascade : sa lèvre, son sens ; la vasque à son pied
    lip = (xs[rim - 1] * cell, ys[rim - 1] * cell)
    # (son sens : celui du dernier bout de la ligne, droit le long des rangées ou des
    # colonnes de points : le mur y est d'une seule marche)
    way = pts[-1] - pts[-2]
    way = way / np.hypot(*way)
    if abs(way[0]) > 0.94 or abs(way[1]) > 0.94:
        way = np.round(way)
        # (la lèvre : le dernier point d'eau en haut de la marche, sur l'axe ; la ligne
        # finit au fond)
        ci, cj = int(round(pts[-1][0])), int(round(pts[-1][1]))
        for _ in range(40):
            if g[cj - j0, ci - i0] >= lip_level - 6:
                break
            ci, cj = ci - int(way[0]), cj - int(way[1])
        lip = (ci * cell, cj * cell)
    # (la vasque : là où le sol retrouve le fond de la gorge, un peu plus loin)
    k = rim
    while k < len(t) - 1 and gi(xs[k], ys[k]) > lip_level - 40:
        k += 1
    foot = None
    for k2 in range(k, len(t)):
        cx, cy = xs[k2] + way[0] * 1.5, ys[k2] + way[1] * 1.5
        if gi(cx, cy) < lip_level - 40:
            foot = (cx, cy)
            break
    pool = None
    if foot is not None:
        cx, cy = foot
        cx, cy = cx + way[0] * POOL_R * 0.6, cy + way[1] * POOL_R * 0.6
        # (au fond seulement : rien en haut de la marche)
        disc = (np.hypot(X - cx, Y - cy) < POOL_R) & new & (g < lip_level - 40)
        # (son niveau : celui de l'eau la plus basse qu'il touche au fond, ou le fond
        # moins RIVER_DROP)
        touching = disc & water & (surface < lip_level - 40)
        level = surface[touching].min() if touching.any() else \
            g[disc].min() - RIVER_DROP
        # (relié à la rivière la plus proche par un ruisseau à travers le fond)
        g = np.where(disc, np.minimum(g, level + 2.5), g)
        water = water | disc
        surface = np.where(disc, np.minimum(surface, level), surface)
        pool = (cx * cell, cy * cell, float(level))
    return g, water, surface, {"lip": lip, "way": (float(way[0]), float(way[1])),
                               "pool": pool, "level": float(lip_level)}


# ---------------------------------------------------------------------------
# La route de l'isthme et les sentiers du plateau
# ---------------------------------------------------------------------------

#: La route : son départ sur la route du désert (le point de la route 12 le plus proche,
#: px), sa ligne (px) par l'isthme jusqu'au belvédère ; sa demi-largeur (px), sa pente
#: (part), son accotement (cellules)
ROAD_FROM = (24420, 16330)
ROAD_LINE = [(24750, 16900), (25230, 17450), (25330, 18100), (25340, 18600),
             (25380, 19300), (25472, 19904)]
ROAD_HALF = 26.0
ROAD_GRADE = 0.28
ROAD_SHOULDER = 6.0
#: Les sentiers (px ; demi-largeur : celle des sentiers de l'île, trails.py) : le long
#: de la grande gorge jusqu'à la cascade du Dragon, vers la faille et le bras ouest, la
#: rampe et le plateau du sud jusqu'à la corniche
TRAIL_HALF = 13.0
TRAILS = [
    [(25472, 19904), (25800, 19700), (26300, 19560), (26800, 19470), (27180, 19480),
     (27420, 19600)],
    [(25472, 19904), (25000, 19770), (24660, 19780), (24512, 19980), (24512, 20096)],
    [(26432, 20576), (26736, 20688), (27040, 20800), (27232, 20736)],
]
TRAIL_EASE = 6.0


def _dense(pts, step=4.0):
    pts = np.asarray(pts, float)
    seg = np.hypot(*np.diff(pts, axis=0).T)
    s = np.concatenate([[0], np.cumsum(seg)])
    t = np.arange(0, s[-1] + 0.01, step)
    return np.stack([np.interp(t, s, pts[:, 0]), np.interp(t, s, pts[:, 1])], 1), t


def _ground(h, cell, x, y):
    return ndimage.map_coordinates(h, [np.asarray(y) / cell, np.asarray(x) / cell],
                                   order=1, mode="nearest")


def road_line(roads):
    """La ligne de la route nouvelle (px) : du point de la route du désert le plus proche
    de ROAD_FROM, par ROAD_LINE"""
    best = None
    for road in roads:
        for p in road:
            d = math.hypot(p[0] - ROAD_FROM[0], p[1] - ROAD_FROM[1])
            if best is None or d < best[0]:
                best = (d, (float(p[0]), float(p[1])))
    return [best[1]] + [tuple(map(float, p)) for p in ROAD_LINE]


def _lay(h, attrs, cell, line, half, grade, ease, paved):
    """Un chemin posé sur le relief : son profil lissé, jamais plus raide que `grade`
    (creusé dans les bosses), son sol à ce profil sous lui et fondu sur `ease` cellules
    au-delà ; le drapeau de route s'il est `paved`. Renvoie les points (cellules) sous
    lui"""
    path, s = _dense(line, 4.0)
    prof = ndimage.gaussian_filter1d(_ground(h, cell, path[:, 0], path[:, 1]), 12,
                                     mode="nearest")
    step = np.diff(s, prepend=s[0])
    env = prof.copy()
    for order in (range(1, len(env)), range(len(env) - 2, -1, -1)):
        for i in order:
            j = i - 1 if order.step > 0 else i + 1
            env[i] = min(env[i], env[j] + grade * step[max(i, j)])
    prof = ndimage.gaussian_filter1d(env, 3, mode="nearest")
    # (les points autour : leur distance au chemin, le profil le plus proche)
    x0, y0 = path.min(0) - (half + ease * cell + 2 * cell)
    x1, y1 = path.max(0) + (half + ease * cell + 2 * cell)
    i0, i1 = max(0, int(x0 // cell)), min(h.shape[1], int(x1 // cell) + 1)
    j0, j1 = max(0, int(y0 // cell)), min(h.shape[0], int(y1 // cell) + 1)
    from scipy.spatial import cKDTree
    yy, xx = np.mgrid[j0:j1, i0:i1] * float(cell)
    d, k = cKDTree(path).query(np.c_[xx.ravel(), yy.ravel()])
    d, k = d.reshape(xx.shape), k.reshape(xx.shape)
    P = prof[k]
    sub = h[j0:j1, i0:i1]
    wet = (attrs[j0:j1, i0:i1] & (A_WATER | A_BRIDGE | A_LAVA)) > 0
    on = (d <= half + cell * 0.5) & ~wet
    t = _smoothstep((d - half - cell * 0.5) / (ease * cell))
    near = (d < half + cell * 0.5 + ease * cell) & ~on & ~wet
    sub[:] = np.where(on, P, np.where(near, P + (sub - P) * t, sub))
    if paved:
        a = attrs[j0:j1, i0:i1]
        a[:] = np.where((d <= half) & ~wet, a | A_ROAD, a)
    under = np.zeros(h.shape, bool)
    under[j0:j1, i0:i1] = d <= half + cell
    return under, [[int(round(x)), int(round(y))] for x, y in _dense(line, 64.0)[0]] + \
        [[int(round(line[-1][0])), int(round(line[-1][1]))]]


def lay_ways(h, attrs, cell, roads):
    """La route de l'isthme et les sentiers (voir plus haut). Renvoie les chemins pour
    island.json (points px, demi-largeur, style) et les points sous eux"""
    ways, under = [], np.zeros(h.shape, bool)
    line = road_line(roads)
    u, pts = _lay(h, attrs, cell, line, ROAD_HALF, ROAD_GRADE, ROAD_SHOULDER, True)
    under |= u
    ways.append((pts, ROAD_HALF, "road"))
    for trail in TRAILS:
        u, pts = _lay(h, attrs, cell, trail, TRAIL_HALF, 0.3, 1.5, False)
        under |= u
        ways.append((pts, TRAIL_HALF, "trail"))
    return ways, under


# ---------------------------------------------------------------------------
# Les décors : piliers, griffes, pins, herbes, brume, cascades
# ---------------------------------------------------------------------------

#: Les variantes de `sandstoneprop` (hub-props.ts SANDSTONE_PROP.bits)
NEEDLE = 1
TOWER = 2
STUMP = 4
ARCH = 8
CLAW = 16
PINE = 32
BOULDER = 64
FENCE = 128
#: Leur rayon au sol (px à l'échelle 100 : unités du modèle x 1,5) : les écarts entre
#: eux, les places libres
RADIUS = {NEEDLE: 24, TOWER: 42, STUMP: 18, PINE: 6, BOULDER: 12}
#: Les piliers au fond des gorges : une grille (px, décalée de ±40 %), la part gardée,
#: la rive laissée libre (cellules de l'eau), le mélange (aiguilles, gros piliers ; le
#: reste en piliers bas), leurs échelles (%)
PILLAR_STEP = 90
PILLAR_FILL = 0.78
PILLAR_RIVER = 3.6
PILLAR_MIX = (0.55, 0.2)
NEEDLE_SCALE = (70, 135)
TOWER_SCALE = (75, 120)
STUMP_SCALE = (70, 130)
#: Quelques aiguilles sur le plateau, au bord des gorges et en mer au pied des falaises
#: (la part de la grille gardée)
RIM_NEEDLES = 0.05
#: Les griffes (x, y px, leur sens : vers la gorge, échelle %) et l'arche (x, y px, sens
#: de ses pieds, échelle %)
CLAWS = [
    (25040, 20050, (1.0, 0.55), 135),
    (27100, 19500, (-0.6, 1.0), 150),
    (26750, 20870, (-0.4, -1.0), 125),  # (sur le plateau, hors de la rampe de la gorge)
    (24000, 20800, (0.8, -1.0), 140),
]
ARCHES = [(25408, 21100, (1.0, 0.0), 170)]
#: Le plateau : les pins de Huangshan (une grille px, la part gardée, plus serrés au bord
#: des gorges), les blocs, l'herbe et les fleurs (types de l'île) ; la brume des gorges
#: est celle de la météo (« Brume des gorges »)
PLATEAU_STEP = 46
PINE_FILL = (0.1, 0.42)
PINE_SCALE = (75, 140)
BOULDER_FILL = 0.04
BOULDER_SCALE = (60, 140)
GRASS_FILL = 0.3
#: Loin des chemins (px de leur bord), des ponts (px de leur ligne)
WAY_CLEAR = 30
DECK_CLEAR = 46


#: Les plantes, pierres et animaux de l'ancienne île enlevés sous la route (le reste,
#: bâti, est contourné par son tracé)
SMALL = {"pine", "oak", "birch", "palm", "jungletree", "cactus", "deadtree", "bush",
         "rock", "boulder", "reed", "mushroom", "grass", "flowers", "fern", "pebbles",
         "deadwood", "log", "bones", "reeds", "birds", "butterflies", "crabs",
         "scorpion", "lizard", "turtle", "jerboa", "dustdevil", "foam"}


def _rot_x(dx, dy):
    """La rotation (degrés) qui tourne l'axe x d'un modèle vers (dx, dy) de la carte"""
    return math.degrees(math.atan2(-dy, dx)) % 360


def _scaled(u, lo_hi):
    lo, hi = lo_hi
    return int(round(lo + (hi - lo) * u))


def _free(taken, x, y, r, cell):
    """Une place libre (aucun décor posé à moins de r + le sien) ; la marque prise"""
    for (tx, ty, tr) in taken.get((int(x // 128), int(y // 128)), ()):
        pass
    k = (int(x // 128), int(y // 128))
    for dk in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1),
               (-1, 1)):
        for tx, ty, tr in taken.get((k[0] + dk[0], k[1] + dk[1]), ()):
            if math.hypot(tx - x, ty - y) < r + tr:
                return False
    taken.setdefault(k, []).append((x, y, r))
    return True


def _deck_mask(shape, decks, cell, reach):
    m = np.zeros(shape, bool)
    for deck in decks:
        line = [(p[0], p[1]) for p in deck["line"]] if isinstance(deck, dict) and \
            "line" in deck else deck
        pts, _ = _dense(line, 8.0)
        for x, y in pts:
            j, i = int(round(y / cell)), int(round(x / cell))
            r = int(math.ceil(reach / cell))
            m[max(0, j - r):j + r + 1, max(0, i - r):i + r + 1] = True
    return m


def dress(props, prop_types, h, attrs, z, under_ways, decks, cell, seed):
    """Les décors de la zone (voir plus haut) ; les décors de l'ancienne île sous la
    route enlevés. Renvoie les décors"""
    t = {n: prop_types.index(n) for n in ("sandstoneprop", "grass", "flowers", "fern",
                                          "bush")}
    zone, gorge, river = z["zone"], z["gorge"], z["river"]
    water = (attrs & A_WATER) > 0
    # (sous la route et les sentiers, sur l'ancienne île : les plantes et petites choses
    # enlevées ; rien d'autre n'y était)
    clear_ways = ndimage.binary_dilation(under_ways, iterations=2)
    small = {prop_types.index(n) for n in SMALL if n in prop_types}
    kept = []
    for p in props:
        j, i = int(round(p[2] / cell)), int(round(p[1] / cell))
        if 0 <= j < h.shape[0] and 0 <= i < h.shape[1] and (
                zone[j, i] or (clear_ways[j, i] and p[0] in small)):
            continue
        kept.append(p)
    props = kept
    near_river = ndimage.distance_transform_edt(~river) < PILLAR_RIVER
    deck_near = _deck_mask(h.shape, decks, cell, DECK_CLEAR)
    way_near = ndimage.binary_dilation(under_ways, iterations=int(WAY_CLEAR // cell) + 1)
    steep = z["steep"]
    taken = {}
    new = []
    j0, j1, i0, i1 = WINDOW
    # --- Les griffes et l'arche (d'abord : les plus grandes)
    for x, y, (dx, dy), scale in CLAWS:
        new.append([t["sandstoneprop"], x, y, scale, int(round(_rot_x(dx, dy))), CLAW])
        _free(taken, x, y, 30 * scale / 100, cell)
    for x, y, (dx, dy), scale in ARCHES:
        new.append([t["sandstoneprop"], x, y, scale, int(round(_rot_x(dx, dy))), ARCH])
        for side in (-1, 1):
            n = math.hypot(dx, dy)
            fx, fy = x + side * dx / n * 225 * scale / 100, y + side * dy / n * 225 * \
                scale / 100
            _free(taken, fx, fy, 26 * scale / 100, cell)
    # --- Les piliers au fond des gorges (une grille décalée, tirée par position)
    step = PILLAR_STEP
    for gy in range(j0 * cell // step, j1 * cell // step + 1):
        for gx in range(i0 * cell // step, i1 * cell // step + 1):
            u = local_uniform(seed, gx, gy, n=6)
            x = (gx + 0.5 + (u[0] - 0.5) * 0.8) * step
            y = (gy + 0.5 + (u[1] - 0.5) * 0.8) * step
            j, i = int(round(y / cell)), int(round(x / cell))
            if not (j0 <= j < j1 and i0 <= i < i1) or not zone[j, i]:
                continue
            if water[j, i] or near_river[j, i] or deck_near[j, i] or way_near[j, i]:
                continue
            in_gorge = gorge[j, i] and not steep[j, i]
            if in_gorge:
                if u[2] > PILLAR_FILL:
                    continue
                kind = NEEDLE if u[3] < PILLAR_MIX[0] else (
                    TOWER if u[3] < PILLAR_MIX[0] + PILLAR_MIX[1] else STUMP)
            else:
                if u[2] > RIM_NEEDLES or steep[j, i]:
                    continue
                kind = NEEDLE if u[3] < 0.6 else STUMP
            lo_hi = {NEEDLE: NEEDLE_SCALE, TOWER: TOWER_SCALE, STUMP: STUMP_SCALE}[kind]
            scale = _scaled(u[4], lo_hi)
            r = RADIUS[kind] * scale / 100
            # (tout le pied sur le fond : rien qui pende au-dessus d'un mur)
            if not _flat(h, cell, x, y, r, 22):
                continue
            if not _free(taken, x, y, r + 8, cell):
                continue
            new.append([t["sandstoneprop"], int(round(x)), int(round(y)), scale,
                        int(u[5] * 360), kind])
    # --- Le plateau : pins, blocs, herbe et fleurs (une grille plus fine)
    step = PLATEAU_STEP
    rim = ndimage.binary_dilation(gorge | steep, iterations=4) & ~gorge & ~steep
    for gy in range(j0 * cell // step, j1 * cell // step + 1):
        for gx in range(i0 * cell // step, i1 * cell // step + 1):
            u = local_uniform(seed + 1, gx, gy, n=6)
            x = (gx + 0.5 + (u[0] - 0.5) * 0.8) * step
            y = (gy + 0.5 + (u[1] - 0.5) * 0.8) * step
            j, i = int(round(y / cell)), int(round(x / cell))
            if not (j0 <= j < j1 and i0 <= i < i1) or not zone[j, i]:
                continue
            if water[j, i] or steep[j, i] or deck_near[j, i] or way_near[j, i]:
                continue
            fill = PINE_FILL[1] if rim[j, i] else PINE_FILL[0]
            if gorge[j, i]:
                fill *= 0.5
            if u[2] < fill:
                scale = _scaled(u[3], PINE_SCALE)
                if _free(taken, x, y, RADIUS[PINE] * scale / 100 + 6, cell):
                    new.append([t["sandstoneprop"], int(round(x)), int(round(y)), scale,
                                int(u[5] * 360), PINE])
                continue
            if u[2] < fill + BOULDER_FILL:
                scale = _scaled(u[3], BOULDER_SCALE)
                if _free(taken, x, y, RADIUS[BOULDER] * scale / 100, cell):
                    new.append([t["sandstoneprop"], int(round(x)), int(round(y)), scale,
                                int(u[5] * 360), BOULDER])
                continue
            if u[2] < fill + BOULDER_FILL + GRASS_FILL and z["biome_at"][j, i]:
                kind = ("grass", "flowers", "fern", "bush")[int(u[4] * 4) % 4]
                scale = int(70 + u[3] * 50)
                if _free(taken, x, y, 5, cell):
                    new.append([t[kind], int(round(x)), int(round(y)), scale,
                                int(u[5] * 360), 0])
    print("sandstone: %d props (%s)" % (len(new), ", ".join(
        "%s %d" % (name, sum(1 for p in new if p[0] == t["sandstoneprop"] and
                             p[5] == bit))
        for name, bit in (("needles", NEEDLE), ("towers", TOWER), ("stumps", STUMP),
                          ("claws", CLAW), ("arches", ARCH), ("pines", PINE),
                          ("boulders", BOULDER)))))
    return props + new


def _flat(h, cell, x, y, r, tol):
    """Le sol à moins de tol px du même niveau sous un disque de rayon r (px)"""
    a = np.linspace(0, 2 * np.pi, 9)[:-1]
    xs = np.r_[x, x + np.cos(a) * r]
    ys = np.r_[y, y + np.sin(a) * r]
    g = _ground(h, cell, xs, ys)
    return g.max() - g.min() < tol


def falls(props, prop_types, h, attrs, z, cell, seed):
    """Les cascades : un jet chacune depuis la lèvre de son ruisseau (waterfalls.py
    lay_fall), son écume, sa brume. Renvoie les décors et les cascades posées"""
    from waterfalls import lay_fall
    water = ((attrs & A_WATER) > 0) & ((attrs & (A_BRIDGE | A_LAVA)) == 0)
    rng, mist_rng = (np.random.default_rng(seed + k) for k in (0, 1))
    laid = []
    for f in z["falls"]:
        placed, fall = lay_fall(h, water, cell, f["lip"], np.asarray(f["way"]),
                                prop_types, rng, mist_rng)
        props = props + placed
        if fall:
            laid.append(fall)
    print("sandstone: falls %s" % ", ".join("(%d, %d) %d px %s" % f for f in laid))
    return props, laid


# ---------------------------------------------------------------------------
# Les lieux, les animaux, les ponts de corde
# ---------------------------------------------------------------------------

#: Les découvertes de la zone (carnet-catalog.ts, région « gres ») : leur id, leur nom,
#: leur point (px) ; leurs pièces ((variante, dx, dy px, rotation, échelle) autour)
PLACES = [
    {"id": "gres-belvedere", "name": "Belvédère des Mille Piliers", "at": (25472, 19904),
     "pieces": [(FENCE, -40, 40, 0, 100), (FENCE, -14, 46, 0, 100),
                (FENCE, 12, 46, 0, 100), (FENCE, 38, 40, 340, 100),
                (PINE, -70, -10, 30, 130), (PINE, 76, 4, 200, 120)]},
    {"id": "gres-corniche", "name": "Corniche des Singes d'or", "at": (27232, 20736),
     "pieces": [(PINE, -120, -60, 10, 140), (PINE, 110, -80, 120, 125),
                (PINE, 140, 90, 250, 135), (BOULDER, -90, 100, 40, 120)]},
    {"id": "gres-faille", "name": "Faille du Tigre", "at": (23900, 19700),
     "pieces": [(BOULDER, -60, -40, 0, 110), (BOULDER, 70, -50, 90, 90)]},
    {"id": "gres-source", "name": "Cascade du Dragon", "at": (27440, 19700),
     "pieces": [(PINE, 40, -50, 60, 130), (PINE, -40, -70, 160, 115)]},
]


def places(props, prop_types, h, cell):
    """Les pièces des découvertes (voir PLACES), les plantes trop près enlevées. Renvoie
    les décors et les lieux (id, nom, x, y)"""
    t = prop_types.index("sandstoneprop")
    small = {prop_types.index(n) for n in ("grass", "flowers", "fern", "bush", "mist")}
    out = list(props)
    spots = []
    for place in PLACES:
        x, y = place["at"]
        out = [p for p in out if not (math.hypot(p[1] - x, p[2] - y) < 70 and (
            p[0] in small or (p[0] == t and p[5] in (PINE, BOULDER))))]
        for kind, dx, dy, rot, scale in place["pieces"]:
            out.append([t, int(x + dx), int(y + dy), scale, rot, kind])
        spots.append((place["id"], place["name"], x, y))
    return out, spots


#: Les animaux : les rhinopithèques (par groupe ; sur les corniches et les buttes), les
#: gorals (sur les vires et au bord des gorges), les aigles (au-dessus des gorges) :
#: une grille (px), la part gardée
MONKEYS = (200, 0.5)
GORALS = (230, 0.5)
EAGLES = (900, 0.5)


def fauna(props, prop_types, h, attrs, z, under_ways, cell, seed):
    """Les animaux de la zone (voir plus haut). Renvoie les décors"""
    tm, tg, te = (prop_types.index(n) for n in ("goldmonkey", "goral", "eagle"))
    zone, gorge, steep = z["zone"], z["gorge"], z["steep"]
    water = (attrs & A_WATER) > 0
    way_near = ndimage.binary_dilation(under_ways, iterations=4)
    j0, j1, i0, i1 = WINDOW
    taken = {}
    for p in props:
        if zone[min(h.shape[0] - 1, int(p[2] // cell)), min(h.shape[1] - 1,
                                                            int(p[1] // cell))]:
            _free(taken, p[1], p[2], 10, cell)
    rim = ndimage.binary_dilation(gorge | steep, iterations=8) & ~gorge & ~steep
    # (les vires : le fond des gorges au pied des murs, leurs replats à mi-hauteur)
    ledges = ndimage.binary_dilation(steep, iterations=3) & ~steep & zone
    tops = np.zeros(h.shape, bool)
    for bx, by, r, top in z["buttes"].values():
        jj, ii = np.ogrid[0:h.shape[0], 0:h.shape[1]]
        tops |= (np.hypot(ii * cell - bx, jj * cell - by) < r * 0.6)
    new = []
    for kind, (step, fill), where in ((tm, MONKEYS, rim | tops), (tg, GORALS, ledges),
                                      (te, EAGLES, gorge)):
        for gy in range(j0 * cell // step, j1 * cell // step + 1):
            for gx in range(i0 * cell // step, i1 * cell // step + 1):
                u = local_uniform(seed + kind, gx, gy, n=5)
                if u[2] > fill:
                    continue
                x = (gx + 0.5 + (u[0] - 0.5) * 0.8) * step
                y = (gy + 0.5 + (u[1] - 0.5) * 0.8) * step
                j, i = int(round(y / cell)), int(round(x / cell))
                if not (j0 <= j < j1 and i0 <= i < i1) or not where[j, i] or \
                        water[j, i] or way_near[j, i] or (kind != te and steep[j, i]):
                    continue
                if kind != te and not _flat(h, cell, x, y, 10, 8):
                    continue
                if kind != te and not _free(taken, x, y, 12, cell):
                    continue
                new.append([kind, int(round(x)), int(round(y)), int(90 + u[3] * 30),
                            int(u[4] * 360)])
    print("sandstone: fauna %d golden monkeys, %d gorals, %d eagles" % tuple(
        sum(1 for p in new if p[0] == k) for k in (tm, tg, te)))
    return props + new


#: Les ponts de corde (decks.py, `suspended`) : leur id, leurs deux bouts (px), leur
#: affaissement au milieu (px)
DECKS = [
    ("gres-pont-nuages", (26240, 19648), (26240, 19952), 6.0),
    ("gres-pont-singe", (26176, 20048), (25856, 20144), 6.0),
    ("gres-pont-sud", (25792, 20224), (26000, 20640), 8.0),
    ("gres-pont-ouest", (24512, 20096), (24512, 20368), 5.0),
    ("gres-pont-vire", (24528, 20496), (24576, 21024), 8.0),
]


#: Le palier de chaque bout de pont (px : en arrière du bout, sa demi-largeur) et le
#: sol sous le pont près du bout, un peu plus bas que lui (px de long, px plus bas)
LANDING = (48.0, 34.0)
UNDER_DECK = (140.0, 5.0)


def landings(h, cell):
    """Le sol à chaque bout des ponts de corde : un palier plat à sa hauteur en arrière
    du bout, plus bas que le pont devant lui (le pont ne frôle jamais le bord). Renvoie
    les paliers (masque de l'île)"""
    flats = np.zeros(h.shape, bool)
    back, half = LANDING
    reach, drop = UNDER_DECK
    for _, a, b, _ in DECKS:
        for e, o in ((a, b), (b, a)):
            ux, uy = o[0] - e[0], o[1] - e[1]
            n = math.hypot(ux, uy)
            ux, uy = ux / n, uy / n
            j0, j1 = int((e[1] - reach - 64) // cell), int((e[1] + reach + 64) // cell) + 1
            i0, i1 = int((e[0] - reach - 64) // cell), int((e[0] + reach + 64) // cell) + 1
            jj, ii = np.mgrid[j0:j1, i0:i1]
            px, py = ii * cell - e[0], jj * cell - e[1]
            t = px * ux + py * uy
            across = np.abs(px * uy - py * ux)
            sub = h[j0:j1, i0:i1]
            near = (np.hypot(px, py) < 24)
            h0 = float(np.median(sub[near]))
            # (le palier jusqu'à une cellule sous le pont : le sol lu entre les points
            # de la grille)
            flat = (t >= -back) & (t <= cell) & (across <= half)
            low = (t > cell) & (t <= reach) & (across <= half)
            sub[:] = np.where(flat, h0, sub)
            sub[:] = np.where(low, np.minimum(sub, h0 - drop * np.clip(t / 24, 0, 1)), sub)
            flats[j0:j1, i0:i1] |= flat
    return flats


def unpit(h, attrs, cell):
    """Les creux de la fenêtre d'où un kart ne pourrait ni sortir ni tomber (gorge.py
    `trapped`) relevés au plus bas de leurs voisins, jusqu'à plus aucun"""
    from gorge import trapped
    j0, j1, i0, i1 = WINDOW
    win = h[j0:j1, i0:i1]
    dry = (attrs[j0:j1, i0:i1] & A_WATER) == 0
    ring = np.ones((3, 3), bool)
    ring[1, 1] = False
    raised = 0
    for _ in range(30):
        stuck = trapped(win, dry, cell)
        if not stuck.any():
            break
        low = ndimage.minimum_filter(win, footprint=ring, mode="nearest")
        win[stuck] = np.maximum(win[stuck], low[stuck])
        raised += int(stuck.sum())
    return raised


def deck_specs():
    """Les ponts de corde pour decks.py lay_decks"""
    return [{"id": i, "style": "suspended", "half": 20.0, "rim": 6.0,
             "line": [a, b], "profile": [(0, "ground"), (-1, "ground")],
             "ease": 24.0, "sag": sag} for i, a, b, sag in DECKS]


# ---------------------------------------------------------------------------
# Tout, dans l'ordre (island1_map.py export)
# ---------------------------------------------------------------------------

def build(fin, hq, attrs, biomes, shore, props, prop_types, names, roads, cell,
          height_unit, seed, shore_field, wade_levels, wade_bits, ford_level=None):
    """La terre nouvelle et sa zone, dans l'ordre : le relief, les chemins, les
    décors, les cascades, les lieux, les animaux, les ponts de corde ; la ligne de côte
    et les hauts-fonds recalculés dans la fenêtre. Renvoie un dict : hq, attrs, biomes,
    shore, props, ways (points px, demi-largeur, style), decks (island.json), places,
    falls, zone"""
    from decks import lay_decks
    from road_surface import even_roads
    h = hq * height_unit
    z = raise_land(h, fin, names, cell, seed)
    attrs = np.where(z["zone"], fin["attrs"], attrs).astype(np.uint8)
    win = z["window"]
    ways, under = lay_ways(h, attrs, cell, roads)
    z["steep"] = z["steep"] & ~ndimage.binary_dilation(under, iterations=1)
    z["biome_at"] = fin["biome"] == names.index("sandstone")
    flats = landings(h, cell)
    # (les points seuls laissés au bord des gorges sous les ponts : ramenés près de
    # leurs voisins, hors des paliers et de l'eau)
    from gorge import despike
    j0, j1, i0, i1 = WINDOW
    free = ~flats[j0:j1, i0:i1] & ((attrs[j0:j1, i0:i1] & A_WATER) == 0)
    h[j0:j1, i0:i1] = despike(h[j0:j1, i0:i1], free)
    specs = deck_specs()
    props = dress(props, prop_types, h, attrs, z, under, [s["line"] for s in specs],
                  cell, seed + 10)
    props, laid_falls = falls(props, prop_types, h, attrs, z, cell, seed + 20)
    props, spots = places(props, prop_types, h, cell)
    props = fauna(props, prop_types, h, attrs, z, under, cell, seed + 30)
    props, decks = lay_decks(props, prop_types, h, attrs, cell, seed + 40, decks=specs)
    # (le sol des chemins lissé sous leur ruban, comme les autres : road_surface.py)
    even_roads(h, attrs, cell, [w[0] for w in ways], [w[1] for w in ways],
               [w[2] for w in ways], props, prop_types)
    print("sandstone: %d pit points raised" % unpit(h, attrs, cell))
    fin["h"] = np.where(np.isfinite(h), fin["h"] + (h - hq * height_unit), fin["h"])
    hq = np.round(h / height_unit).astype(np.int16)
    biomes = np.where(z["zone"], fin["biome"], biomes).astype(np.uint8)
    # La ligne de côte et les hauts-fonds : recalculés dans la fenêtre (les points à
    # moins de quelques cellules de ce qui a bougé ; rien au-delà)
    pad = 12
    j0, j1, i0, i1 = WINDOW
    sub = (slice(j0 - pad, j1 + pad), slice(i0 - pad, min(hq.shape[1], i1 + pad)))
    local = {k: (v[sub] if isinstance(v, np.ndarray) and v.shape[:2] == hq.shape else v)
             for k, v in fin.items() if k in ("water", "deck", "quay", "bridge",
                                              "frozen")}
    new_shore = shore_field(local)
    inner = (slice(pad, -pad), slice(pad, -pad if i1 + pad <= hq.shape[1] else None))
    shore = shore.copy()
    shore[j0:j1, i0:i1 if i1 + pad <= hq.shape[1] else None] = new_shore[inner][
        :, :(i1 - i0)]
    a_sub = (attrs[sub] & ~np.uint8(0x0c)).astype(np.uint8)
    ford = None if ford_level is None else _grown(ford_level, hq.shape)[sub]
    wade = wade_levels(a_sub, hq[sub] * height_unit, fin["biome"][sub], names,
                       None if fin.get("quay") is None else _grown(fin["quay"],
                                                                     hq.shape)[sub],
                       A_WATER, A_BRIDGE, A_LAVA, ford=ford)
    attrs = attrs.copy()
    region = attrs[j0:j1, i0:i1]
    region[:] = (region & ~np.uint8(0x0c)) | wade_bits(wade)[inner][:, :(i1 - i0)]
    if fin.get("wade") is not None:
        fin["wade"][j0:j1, i0:i1] = wade[inner][:, :(i1 - i0)]
    fin["attrs"] = attrs
    return {"hq": hq, "attrs": attrs, "biomes": biomes, "shore": shore, "props": props,
            "ways": ways, "decks": decks, "places": spots, "falls": laid_falls,
            "zone": z}


def _grown(a, shape):
    if a.shape[:2] == shape:
        return a
    return np.pad(a, [(0, shape[0] - a.shape[0])] + [(0, 0)] * (a.ndim - 1),
                  mode="edge")


# --- Le contrôle (check_island.py) ---------------------------------------------------

#: Le biome au moins si grand (cellules), ses gorges au moins si profondes sous les
#: plateaux (px), ses ponts et ses animaux au moins si nombreux
ZONE_MIN = 12000
GORGE_MIN = 100.0
MONKEYS_MIN, GORALS_MIN = 6, 4


def check(info, h, attrs, biomes, props):
    """Les piliers de grès d'une île exportée : (problèmes, rapport). Le biome d'un seul
    tenant, assez grand ; ses gorges profondes, leur eau jointe à la mer ; ses ponts de
    corde ; ses lieux sur la terre du biome ; ses animaux sur la terre ferme ; aucun
    point d'où un kart ne puisse ni sortir ni tomber"""
    from gorge import trapped
    A_WATER = 0x10
    problems, report = [], {}
    ids = [b["id"] for b in info["biomes"]]
    types = info["propTypes"]
    cell = info["cell"]
    if "sandstone" not in ids:
        return ["sandstone biome: no `sandstone` biome"], report
    # (dans sa fenêtre : l'île du prélude et la butte du Belvédère, prelude_island.py,
    # sont aussi en grès)
    own = np.zeros(biomes.shape, bool)
    j0, j1, i0, i1 = WINDOW
    own[j0:j1, i0:i1] = biomes[j0:j1, i0:i1] == ids.index("sandstone")
    _, count = ndimage.label(own)
    cells = int(own.sum())
    if cells < ZONE_MIN:
        problems.append("sandstone biome: only %d cells" % cells)
    if count != 1:
        problems.append("sandstone biome: %d pieces" % count)
    water = (attrs & A_WATER) != 0
    # (les gorges : l'eau du biome loin de la mer, sous les plateaux)
    j0, j1, i0, i1 = WINDOW
    win = (slice(j0, j1), slice(i0, i1))
    sea_id = ids.index("sea")
    river = water[win] & own[win]
    labels, n = ndimage.label(water[win] | (biomes[win] == sea_id))
    sea_labels = set(np.unique(labels[biomes[win] == sea_id]).tolist()) - {0}
    cut_off = int((river & ~np.isin(labels, list(sea_labels))).sum())
    top = float(np.percentile(h[win][own[win] & ~water[win]], 90))
    floor = float(np.median(h[win][river])) if river.any() else top
    if top - floor < GORGE_MIN:
        problems.append("sandstone biome: its gorges %.0f px deep only" % (top - floor))
    # (les points d'eau des gorges loin de la mer : seuls les étangs des sources)
    report_falls = []
    falls_t = types.index("plungefall") if "plungefall" in types else -1
    for p in props:
        if p[0] == falls_t and i0 * cell <= p[1] < i1 * cell and j0 * cell <= p[2] < j1 * cell:
            report_falls.append("(%d, %d)" % (p[1], p[2]))
    if len(report_falls) < len(FALLS):
        problems.append("sandstone biome: %d high falls of %d" % (len(report_falls),
                                                                   len(FALLS)))
    # (les lieux sur la terre du biome)
    for place in PLACES:
        x, y = place["at"]
        j, i = int(round(y / cell)), int(round(x / cell))
        if not own[j, i] or water[j, i]:
            problems.append("sandstone biome: the place %s off its dry land" % place["id"])
    # (les animaux sur la terre ferme du biome)
    counts = {}
    for name in ("goldmonkey", "goral"):
        t = types.index(name)
        mine = [p for p in props if p[0] == t]
        counts[name] = len(mine)
        wet = [p for p in mine if water[int(round(p[2] / cell)), int(round(p[1] / cell))] or
               not own[int(round(p[2] / cell)), int(round(p[1] / cell))]]
        if wet:
            problems.append("sandstone biome: %d %s off its dry land, first (%d, %d)" % (
                len(wet), name, wet[0][1], wet[0][2]))
    if counts["goldmonkey"] < MONKEYS_MIN or counts["goral"] < GORALS_MIN:
        problems.append("sandstone biome: %d golden monkeys, %d gorals only" % (
            counts["goldmonkey"], counts["goral"]))
    # (aucun point piégé : d'où le kart ne puisse ni sortir ni tomber)
    stuck = trapped(h[win], own[win] & ~water[win], cell)
    if stuck.any():
        j, i = np.argwhere(stuck)[0]
        problems.append("sandstone biome: %d points with no way out, first (%d, %d)" % (
            int(stuck.sum()), (i + i0) * cell, (j + j0) * cell))
    sp = types.index("sandstoneprop")
    pieces = {}
    for p in props:
        if p[0] == sp:
            pieces[p[5]] = pieces.get(p[5], 0) + 1
    report["sandstone biome"] = (
        "%d cells in %d piece(s); gorges %.0f px deep (plateaus %.0f, floor %.0f), %d "
        "water points cut off from the sea; %d high falls %s; pieces %s; %d golden "
        "monkeys, %d gorals; stuck: %d points" % (
            cells, count, top - floor, top, floor, cut_off, len(report_falls),
            " ".join(report_falls), ", ".join("%d: %d" % kv for kv in sorted(pieces.items())),
            counts["goldmonkey"], counts["goral"], int(stuck.sum())))
    return problems, report
