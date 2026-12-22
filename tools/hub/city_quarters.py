"""
Les deux quartiers de la ville et leurs circuits intégrés (chantier 4.8 : Retro City,
retro_city.py ; la Visite Urbaine, visite_urbaine.py) : ce qu'ils ont en commun, fait
d'après le palais du Gala (gala_palace.py) mais pour un domaine décrit par un
`Quarter` (sa boîte, son tracé, son départ, son allée).

- **Le sol** (`lay_floor`) : un PLAN incliné ajusté au terrain du domaine (la ville est
  en pente douce : moins de déblais qu'un sol plat), l'anneau RING qui le raccorde au
  terrain autour, le biome de la ville dedans ; l'allée depuis la route de l'île la plus
  proche jusqu'à l'entrée du domaine, en pente douce ; le drapeau de route sous le
  tracé (`flag_track` : la course sait qu'on est sur la piste, sans ruban).
- **Le ménage** (`clear_props`) : tout ce que l'île avait posé dans le domaine et sur
  l'allée retiré (bâtiments, mobilier, plantes : le domaine est entièrement dessiné).
- **La course** (`race_full`, `race_data`, `check`, `view`) : faite de l'île exportée
  comme celle du Gala (ligne K1999, points de passage, boîtes, dôme = le domaine), un
  seul niveau (au sol).
- **Le décalque** (`texel_grid`, `tiles`) : le sol du domaine peint en carreaux.

usage : rien à lancer ici (voir retro_city.py, visite_urbaine.py).
"""

import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from decks import centre_line  # noqa: E402

A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 0x10, 0x20, 0x40, 0x80
#: Un px de carte par unité de modèle à l'échelle 100 (island1_map.py HUB_PROP_SCALE)
UNIT = 1.5
MUSIC = "assets/m4a/pixel-speedster.m4a"
MUSIC_VOLUME = 0.5


class Quarter:
    """Un domaine de la ville et son circuit. `track` : les points du tracé (u, v
    depuis le coin nord-ouest du domaine, rayon d'arrondi), une boucle fermée depuis la
    ligne de départ ; `start` : la ligne de départ (u, v) et la direction de la course
    (unitaire, px de carte) ; `entry` : l'entrée de l'allée au bord du domaine (u, v)
    et le point où elle entre (u, v) ; `marks`, `rows` : les points de passage et les
    rangées de boîtes (leur part du tour)"""

    def __init__(self, id, name, box, track, half, start, heading, entry, inside,
                 marks=(0.1, 0.22, 0.34, 0.46, 0.58, 0.7, 0.82, 0.92),
                 rows=(0.06, 0.3, 0.52, 0.76), ring=96.0, clear=24.0,
                 way_half=26, dome_in=6.0):
        self.id, self.name = id, name
        self.box = tuple(float(v) for v in box)
        self.x0, self.y0, self.x1, self.y1 = self.box
        self.track = track
        self.half = float(half)
        self.start = start
        self.heading = np.asarray(heading, float) / np.hypot(*heading)
        self.entry = entry
        self.inside = inside
        self.marks = marks
        self.rows = rows
        self.ring = ring
        self.clear = clear
        self.way_half = way_half
        self.dome_in = dome_in
        #: (posé par lay_floor : le plan du sol, h = a + b u + c v ; gardé pour les
        #: contrôles et les pièces)
        self.plane = None

    def P(self, u, v, r=None):
        """Un point du domaine (u vers l'est, v vers le sud) en px de carte, son rayon"""
        return (self.x0 + u, self.y0 + v) + ((float(r),) if r else ())

    def floor_at(self, x, y):
        """La hauteur du sol du domaine (px) en un point de carte"""
        a, b, c = self.plane
        return a + b * (x - self.x0) + c * (y - self.y0)


# Les places de la grille (race.service.ts getGrid : 8 places, deux colonnes, la pole
# à gauche) : la première GRID_FIRST px derrière la ligne, une rangée tous les
# GRID_ROW px, la colonne de droite GRID_OFFSET px plus loin, GRID_SIDE px de l'axe
GRID_FIRST = 16.0
GRID_ROW = 20.0
GRID_OFFSET = 10.0
GRID_SIDE = 22.0


def start_line(q):
    """Le milieu de la ligne de départ (px de carte)"""
    return q.P(*q.start)


def left(q):
    """La normale à gauche de la course au départ (px de carte, y vers le sud)"""
    d = q.heading
    return np.array([d[1], -d[0]])


def grid_places(q):
    """Les 8 places de la grille derrière la ligne (la pole à gauche)"""
    lx, ly = start_line(q)
    d, n = q.heading, left(q)
    out = []
    for k in range(8):
        back = GRID_FIRST + (k // 2) * GRID_ROW + (k % 2) * GRID_OFFSET
        side = GRID_SIDE if k % 2 == 0 else -GRID_SIDE
        out.append((lx - d[0] * back + n[0] * side, ly - d[1] * back + n[1] * side))
    return out


def direction(q):
    """La direction de la course au départ (degrés de hub-race-data.ts : 0 nord, 90
    est)"""
    d = q.heading
    return int(round(math.degrees(math.atan2(d[0], -d[1])))) % 360


def track_line(q):
    """L'axe du tracé (px de carte, un point tous les 16 px au plus), un tour depuis
    la ligne de départ"""
    pts = [q.P(*p[:2], *(p[2:] if len(p) > 2 else ())) for p in q.track]
    pts[0] = start_line(q)
    pts[-1] = start_line(q)
    return centre_line(pts)


def along(xy):
    xy = np.asarray(xy, float)
    return np.r_[0, np.cumsum(np.hypot(*np.diff(xy, axis=0).T))]


def length(pts):
    """La longueur d'une ligne brisée (px)"""
    return round(float(along(np.asarray(pts, float))[-1]) + 1.0, 1)


def site(q):
    """L'entrée island.json de la course : son arche sur la ligne de départ"""
    x, y = start_line(q)
    return {"id": q.id, "name": q.name, "kind": "race", "x": int(x), "y": int(y),
            "h": round(float(q.floor_at(x, y)), 1) if q.plane is not None else 0}


def distance_to_box(q, x, y):
    """La distance (px) d'un point au rectangle du domaine (0 dedans)"""
    dx = np.maximum(np.maximum(q.x0 - x, x - q.x1), 0)
    dy = np.maximum(np.maximum(q.y0 - y, y - q.y1), 0)
    return np.hypot(dx, dy)


def box_mask(q, shape, cell, margin=0.0):
    rows, cols = shape
    j0 = int(math.floor((q.y0 - margin) / cell))
    j1 = int(math.ceil((q.y1 + margin) / cell))
    i0 = int(math.floor((q.x0 - margin) / cell))
    i1 = int(math.ceil((q.x1 + margin) / cell))
    mask = np.zeros(shape, bool)
    mask[max(0, j0):min(rows, j1 + 1), max(0, i0):min(cols, i1 + 1)] = True
    return mask


# ---- Le domaine sur le terrain ----

def way_line(q, roads):
    """L'allée de la route de l'île la plus proche de l'entrée jusque dans le domaine
    (px de carte, un point tous les 16 px au plus). `q.way` (s'il est donné) : son
    tracé (px de carte, (x, y[, rayon]) de la route vers le domaine) le long des rues
    de la ville, son premier point posé sur la route la plus proche"""
    if getattr(q, "way", None):
        first = np.asarray(q.way[0][:2], float)
        best = None
        for pts in roads:
            p = np.asarray(pts, float)
            if len(p) < 2:
                continue
            d = np.hypot(p[:, 0] - first[0], p[:, 1] - first[1])
            k = int(np.argmin(d))
            if best is None or d[k] < best[0]:
                best = (d[k], p[k])
        return centre_line([tuple(best[1])] + [tuple(w) for w in q.way[1:]])
    door = q.P(*q.entry)
    best = None
    for pts in roads:
        p = np.asarray(pts, float)
        if len(p) < 2:
            continue
        d = np.hypot(p[:, 0] - door[0], p[:, 1] - door[1])
        k = int(np.argmin(d))
        if best is None or d[k] < best[0]:
            best = (d[k], p[k])
    start = tuple(best[1])
    inner = q.P(*q.inside)
    # (l'allée arrive perpendiculaire au bord, son coude arrondi)
    dx, dy = inner[0] - door[0], inner[1] - door[1]
    norm = math.hypot(dx, dy) or 1.0
    outside = (door[0] - dx / norm * 60.0, door[1] - dy / norm * 60.0)
    return centre_line([start, outside + (50.0,), inner])


def lay_floor(q, h, attrs, biomes, cell, names, roads):
    """Le domaine sur le terrain : son sol en plan incliné (ajusté au terrain sous lui
    par les moindres carrés), l'anneau qui le rejoint en douceur (RING ; ni sur une
    route ni dans l'eau, ni à moins de 48 px d'une route), le biome de la ville
    dessous ; l'allée jusqu'au domaine, en pente douce de la route au sol. Renvoie
    l'allée et les points changés"""
    from scipy import ndimage
    from scipy.spatial import cKDTree
    rows, cols = h.shape
    yy, xx = np.mgrid[0:rows, 0:cols]
    x, y = xx * float(cell), yy * float(cell)
    d = distance_to_box(q, x, y)
    inside = d <= 0
    # Le plan : h = a + b u + c v sur les points du domaine
    u, v = x[inside] - q.x0, y[inside] - q.y0
    A = np.stack([np.ones_like(u), u, v], 1)
    q.plane = tuple(float(c) for c in np.linalg.lstsq(A, h[inside], rcond=None)[0])
    plane = q.plane[0] + q.plane[1] * (x - q.x0) + q.plane[2] * (y - q.y0)
    road = (attrs & A_ROAD) > 0
    water = (attrs & (A_WATER | A_LAVA | A_BRIDGE)) > 0
    near = (d < q.ring) & ~water
    near &= ndimage.distance_transform_edt(~road) * cell > 48
    # (le plan prolongé jusqu'au bord de l'anneau, la hauteur de son bord dedans)
    xc = np.clip(x, q.x0, q.x1)
    yc = np.clip(y, q.y0, q.y1)
    edge = q.plane[0] + q.plane[1] * (xc - q.x0) + q.plane[2] * (yc - q.y0)
    t = np.clip(d / q.ring, 0, 1)
    ease = t * t * (3 - 2 * t)
    before = h.copy()
    h[near] = edge[near] + (h[near] - edge[near]) * ease[near]
    h[inside] = plane[inside]
    biomes[inside] = names.index("city")
    attrs[inside] &= ~np.uint8(A_WATER | A_LAVA | A_BRIDGE | A_ROAD)
    # L'allée : de la route au domaine, sa pente adoucie
    way = way_line(q, roads)
    s = along(way)
    z0 = float(before[int(round(way[0][1] / cell)), int(round(way[0][0] / cell))])
    z1 = q.floor_at(*way[-1])
    door = q.P(*q.entry)
    k_door = int(np.argmin(np.hypot(way[:, 0] - door[0], way[:, 1] - door[1])))
    span = max(1.0, s[k_door])
    profile = np.where(s < span, z0 + (q.floor_at(*door) - z0) * np.clip(s / span, 0, 1),
                       [q.floor_at(px, py) for px, py in way])
    del z1
    pts = np.stack([x.ravel(), y.ravel()], 1)
    sel = (x.ravel() > way[:, 0].min() - 80) & (x.ravel() < way[:, 0].max() + 80) & \
        (y.ravel() > way[:, 1].min() - 80) & (y.ravel() < way[:, 1].max() + 80) & \
        ~inside.ravel()
    idx = np.flatnonzero(sel)
    dist, k = cKDTree(way).query(pts[idx])
    flat = dist < q.way_half + 10
    blend = (dist >= q.way_half + 10) & (dist < q.way_half + 48)
    hv = h.ravel()
    hv[idx[flat]] = profile[k[flat]]
    w = (dist[blend] - q.way_half - 10) / 38.0
    w = w * w * (3 - 2 * w)
    hv[idx[blend]] = profile[k[blend]] + (hv[idx[blend]] - profile[k[blend]]) * w
    on_way = idx[dist < q.way_half]
    av = attrs.ravel()
    av[on_way] |= np.uint8(A_ROAD)
    changed = np.abs(h - before) > 0.05
    return way, changed


def flag_track(q, attrs, cell, half=None):
    """Le drapeau de route sous le tracé (sa demi-largeur : la course sait qu'on est
    sur la piste, hub-race.ts isRoad ; pas de ruban de route, le décalque le peint)"""
    from scipy.spatial import cKDTree
    j0, j1 = int(q.y0 // cell), int(q.y1 // cell) + 1
    i0, i1 = int(q.x0 // cell), int(q.x1 // cell) + 1
    jj, ii = np.mgrid[j0:j1, i0:i1]
    pts = np.stack([ii.ravel() * float(cell), jj.ravel() * float(cell)], 1)
    dense = densify(track_line(q))
    dist, _ = cKDTree(dense).query(pts)
    on = dist <= (q.half if half is None else half)
    attrs[jj.ravel()[on], ii.ravel()[on]] |= np.uint8(A_ROAD)


def densify(line, n=9):
    line = np.asarray(line, float)
    return np.vstack([np.linspace(a, b, n)[:-1] for a, b in zip(line[:-1], line[1:])] +
                     [line[-1:]])


#: Les bâtiments de la ville autour d'un domaine : retirés jusqu'au bout de l'anneau
#: raccordé (`ring`), où le sol bouge sous eux (ils flotteraient)
BIG = ("tower", "tower2", "block", "block2", "shop", "warehouse", "house", "house2",
       "cottage", "barn")


def clear_props(q, props, way, keep=lambda p: False, prop_types=()):
    """Les décors de l'île dans le domaine (à CLEAR px près), les bâtiments sur son
    anneau raccordé (BIG) et les décors sur l'allée retirés. Renvoie (gardés, nombre
    retirés)"""
    from scipy.spatial import cKDTree
    tree = cKDTree(way)
    big = {prop_types.index(t) for t in BIG if t in prop_types}
    kept, removed = [], 0
    for p in props:
        x, y = p[1], p[2]
        box = distance_to_box(q, np.array(x), np.array(y))
        if not keep(p) and (box < q.clear or (p[0] in big and box < q.ring + 40) or
                            tree.query((x, y))[0] < q.way_half + 16):
            removed += 1
            continue
        kept.append(p)
    return kept, removed


def erase_streets(q, fin):
    """Les rues de la ville (city_streets.py, fin["street_decals"]) effacées dans le
    domaine : son propre sol peint les remplace (sinon les deux se recouvrent)"""
    from PIL import Image
    for k, (img, dx0, dy0, size) in enumerate(fin.get("street_decals", [])):
        arr = np.array(img)
        n = arr.shape[0]
        tex = size / n
        u0 = max(0, int(math.floor((q.x0 - dx0) / tex)))
        u1 = min(n, int(math.ceil((q.x1 - dx0) / tex)))
        v0 = max(0, int(math.floor((q.y0 - dy0) / tex)))
        v1 = min(n, int(math.ceil((q.y1 - dy0) / tex)))
        if u0 >= u1 or v0 >= v1:
            continue
        arr[v0:v1, u0:u1, 3] = 0
        fin["street_decals"][k] = (Image.fromarray(arr), dx0, dy0, size)


#: Le passage de l'arche de départ gardé libre (arches.py : PILLAR_OFF + PASSAGE_SIDE
#: de part et d'autre de la route, PASSAGE_ALONG avant et après), 1 px de plus
ARCH_SIDE = 18 + 22 + 1
ARCH_ALONG = 48 + 1


def arch_clear(q, out):
    """Les pièces (props) sans celles dont le centre est dans le passage de l'arche
    de départ (sur la ligne droite du départ, le long de `heading`)"""
    sx, sy = q.P(*q.start)
    dx, dy = q.heading
    kept = []
    for p in out:
        ox, oy = p[1] - sx, p[2] - sy
        if abs(ox * dx + oy * dy) < ARCH_ALONG and \
                abs(ox * dy - oy * dx) < q.half + ARCH_SIDE:
            continue
        kept.append(p)
    return kept


def facing(dx, dy):
    """Comme island1_map.facing : la rotation qui tourne l'avant d'un modèle (+y) vers
    (dx, dy) (degrés)"""
    return math.degrees(math.atan2(-dx, -dy)) % 360


def turned(dx, dy):
    """La rotation qui couche l'axe x d'un modèle le long de (dx, dy) (degrés)"""
    return math.degrees(math.atan2(-dy, dx)) % 360


class Pieces:
    """Les pièces posées dans le domaine (u, v ; l'échelle ; la rotation en degrés ou
    un vecteur vers lequel tourner l'avant ; la variante)"""

    def __init__(self, q, prop_types):
        self.q = q
        self.types = prop_types
        self.out = []

    def add(self, kind, variant, u, v, scale, rot):
        x, y = self.q.x0 + u, self.q.y0 + v
        if isinstance(rot, tuple):
            rot = facing(*rot)
        self.out.append([self.types.index(kind), int(round(x)), int(round(y)),
                         int(round(scale)), int(round(rot)) % 360] +
                        ([] if variant is None else [int(variant)]))


# ---- Le sol peint (décalques) ----

def grain(rng, res, block=3, levels=3):
    """Le grain du sol peint (-1..1) : par carrés de `block` texels et sur `levels`
    niveaux, assez pour casser l'aplat, assez peu pour que l'image se compresse (un
    bruit par texel doublait le poids du décalque)"""
    n = -(-res // block)
    coarse = np.round(rng.uniform(-1, 1, (n, n)) * (levels - 1) / 2) / ((levels - 1) / 2)
    return np.kron(coarse, np.ones((block, block)))[:res, :res].astype(np.float32)


def texel_grid(q, texels, overlap, count, texel):
    """La grille des texels du décalque du domaine : (X, Y, U, V, res, x0, y0)"""
    step = texels - overlap
    res = step * (count - 1) + texels
    side = res * texel
    x0 = (q.x0 + q.x1) / 2 - side / 2
    y0 = (q.y0 + q.y1) / 2 - side / 2
    X, Y = np.meshgrid(x0 + (np.arange(res) + 0.5) * texel,
                       y0 + (np.arange(res) + 0.5) * texel)
    return X, Y, X - q.x0, Y - q.y0, res, x0, y0


def tiles(img, x0, y0, texels, overlap, count, texel):
    """L'image du domaine coupée en carreaux : (image RGBA, entrée du décalque)"""
    from PIL import Image
    step = texels - overlap
    out = []
    tile_px = texels * texel
    for tj in range(count):
        for ti in range(count):
            r0, c0 = tj * step, ti * step
            tile = img[r0:r0 + texels, c0:c0 + texels]
            if tile[..., 3].any():
                out.append((Image.fromarray(tile), {
                    "x": int(round(x0 + c0 * texel)), "y": int(round(y0 + r0 * texel)),
                    "size": int(round(tile_px)), "fade": 2, "bare": True,
                    "smooth": True, "crisp": True}))
    return out


def start_paint(q, rgb, X, Y, chequer=4.0, paint=(240, 236, 226),
                grid_box=(11.0, 10.0, 10.0, 2.0)):
    """La ligne de départ à damier et les cases de la grille peintes"""
    lx, ly = start_line(q)
    d, n = q.heading, left(q)
    a = (X - lx) * d[0] + (Y - ly) * d[1]
    c = (X - lx) * n[0] + (Y - ly) * n[1]
    line = (np.abs(a) <= chequer) & (np.abs(c) <= q.half - 2)
    cheq = ((np.floor((a + chequer) / chequer) + np.floor((c + 400) / chequer)) % 2) > 0
    rgb = np.where(line[..., None], np.where(cheq[..., None], 236.0, 28.0), rgb)
    half, ahead, back, wide = grid_box
    for bx, by in grid_places(q):
        a = (X - bx) * d[0] + (Y - by) * d[1]
        c = (X - bx) * n[0] + (Y - by) * n[1]
        m = np.abs(c) <= half
        front = m & (a <= ahead) & (a > ahead - wide)
        sides = m & (np.abs(c) > half - wide) & (a <= ahead) & (a > ahead - back)
        rgb = np.where((front | sides)[..., None], np.array(paint, np.float32), rgb)
    return rgb


# ---- La course (races.json) ----

#: Le pas de la ligne (px) ; la ligne à cette distance du bord au moins (px) ; dans un
#: virage (BEND, BEND_NEAR) pas plus de OUTSIDE px à l'extérieur de l'axe ; la marge
#: d'un point (px) ; sa dérive au plus d'un pas au suivant (px) (gala_palace.py)
STEP = 6.0
EDGE = 22.0
BEND = 500.0
BEND_NEAR = 60.0
OUTSIDE = 4.0
MARGIN = 6.0
EASE = 1.5
PAST = 10.0
#: (un quartier : `q.past`, ses points de passage jusqu'aux façades, les trottoirs
#: roulables compris)
BOXES = 4
SPACING = 9.0
DOME_ROOM = 40.0
GATE_LEVELS = 30.0


def axis(q, base):
    """L'axe du tracé depuis la ligne de départ, un tour : un dict `xy`, `z`, `half`,
    `s`, `start`"""
    from check_island import height_at, load
    info, heights, _, _, _ = load(base)
    cell = info["cell"]
    xy = track_line(q)
    z = np.array([height_at(heights, cell, x, y) for x, y in xy])
    return {"xy": xy, "z": z, "half": np.full(len(xy), q.half), "s": along(xy),
            "start": start_line(q)}


def racing_line(q, base):
    """La ligne de course (K1999, gorge_race.py racing_offsets ; comme gala_palace)"""
    from gorge_race import SPACINGS, _curvature, racing_offsets
    ax = axis(q, base)
    total = ax["s"][-1]
    n = int(round(total / STEP / SPACINGS[0])) * SPACINGS[0]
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
    high = np.where(turn < 0, np.minimum(high, OUTSIDE), high)
    low = np.where(turn > 0, np.maximum(low, -OUTSIDE), low)
    low, high = np.maximum(low, -limit), np.minimum(high, limit)
    high = np.maximum(high, low)
    for _ in range(2):
        for j in range(1, 2 * n):
            i, h = j % n, (j - 1) % n
            high[i] = max(low[i], min(high[i], high[h] + EASE))
            low[i] = min(high[i], max(low[i], low[h] - EASE))
        for j in range(2 * n - 1, 0, -1):
            i, h = (j - 1) % n, j % n
            high[i] = max(low[i], min(high[i], high[h] + EASE))
            low[i] = min(high[i], max(low[i], low[h] - EASE))
    d = racing_offsets(centre, normal, low, high, np.zeros(2))
    line = centre + d[:, None] * normal
    loop = np.vstack([line, line[:1]])
    arc = along(loop)
    m = int(round(arc[-1] / STEP))
    t = np.arange(m) * arc[-1] / m
    s_loop = np.concatenate([at, [at[0] + total]])
    return {**ax,
            "line": np.stack([np.interp(t, arc, loop[:, 0]),
                              np.interp(t, arc, loop[:, 1])], 1),
            "at": np.interp(t, arc, s_loop),
            "off": np.interp(t, arc, np.concatenate([d, d[:1]])),
            "length": float(arc[-1])}


def dome(q):
    """Le dôme : le domaine (il ferme ses rues pendant la course)"""
    i = q.dome_in
    x0, y0, x1, y1 = q.x0 + i, q.y0 + i, q.x1 - i, q.y1 - i
    return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]


_CACHE = {}
#: (au sol, à plat : l'entrée écrite sans les hauteurs, comme le Gala)
FLAT_KEYS = ("levels", "heights", "boxLevels", "over")


def race_data(q, base):
    """L'entrée de races.json de la course (px de l'île), sans les hauteurs"""
    entry = race_full(q, base)
    return {k: v for k, v in entry.items() if k not in FLAT_KEYS}


def race_full(q, base):
    """L'entrée de la course avec ses hauteurs (pour `check`)"""
    from gorge_race import _cross
    key = (q.id, base, os.path.getmtime(os.path.join(base, "island.json")))
    if key in _CACHE:
        return json.loads(_CACHE[key][0])
    r = racing_line(q, base)
    line, at = r["line"], r["at"]
    count = len(line)
    k = np.clip(np.searchsorted(r["s"], at, side="right") - 1, 0, len(r["s"]) - 2)
    half = r["half"][k + 1]
    z = np.interp(at, r["s"], r["z"])
    axis_xy = np.stack([np.interp(at, r["s"], r["xy"][:, 0]),
                        np.interp(at, r["s"], r["xy"][:, 1])], 1)
    room = half - np.abs(r["off"]) - MARGIN
    total = r["s"][-1]

    def way_at(i):
        w = axis_xy[min(i + 1, count - 1)] - axis_xy[max(i - 1, 0)]
        return w / np.hypot(*w)

    def gate(i):
        w = way_at(i)
        nrm = np.array([-w[1], w[0]]) * (half[i] + getattr(q, "past", PAST))
        mid = axis_xy[i] + w * STEP / 2
        return [round(float(v), 1) for v in (*(mid - nrm), *(mid + nrm))]

    def index_past(g, after):
        for i in range(max(after, 1), count):
            if _cross(line[i - 1], line[i], g[:2], g[2:]):
                return i
        raise AssertionError("the line misses a checkpoint: %s" % (g,))

    gates, marks, levels = [], [], []
    for share in q.marks:
        i = int(np.argmin(np.abs(at - share * total)))
        g = gate(i)
        i = index_past(g, marks[-1] if marks else 0)
        gates.append(g)
        marks.append(i)
        levels.append(round(float(z[i]), 1))
    sx, sy = r["start"]
    h0 = q.half + getattr(q, "past", PAST)
    n = left(q)
    gates.append([round(float(v), 1) for v in (sx - n[0] * h0, sy - n[1] * h0,
                                               sx + n[0] * h0, sy + n[1] * h0)])
    marks.append(0)
    levels.append(round(float(z[0]), 1))
    boxes, box_levels = [], []
    for share in q.rows:
        i = int(np.argmin(np.abs(at - share * total)))
        w = way_at(i)
        nrm = np.array([-w[1], w[0]])
        spacing = min(SPACING, 2 * max(0.0, room[i]) / (BOXES - 1))
        for b in range(BOXES):
            p = line[i] + nrm * (b - (BOXES - 1) / 2) * spacing
            boxes.append([round(float(p[0]), 1), round(float(p[1]), 1)])
            box_levels.append(round(float(z[i]), 1))
    outline = dome(q)
    xs, ys = [p[0] for p in outline], [p[1] for p in outline]
    d = q.heading
    entry = {
        "id": q.id, "name": q.name,
        "start": {"x": round(float(sx - d[0] * GRID_FIRST), 1),
                  "y": round(float(sy - d[1] * GRID_FIRST), 1),
                  "direction": direction(q)},
        "grid": [[round(float(x), 1), round(float(y), 1)] for x, y in grid_places(q)],
        "checkpoints": gates, "gates": gates, "levels": levels,
        "line": [round(float(v), 1) for v in line.ravel()],
        "clearance": [round(float(v), 1) for v in room],
        "heights": [round(float(v), 1) for v in z],
        "checkpointIndexes": marks,
        "boxes": boxes, "boxLevels": box_levels,
        "music": MUSIC, "musicVolume": MUSIC_VOLUME,
        "dome": [v for p in outline for v in p],
        "box": [math.floor(min(xs)), math.floor(min(ys)),
                math.ceil(max(xs)), math.ceil(max(ys))],
        "over": [],
    }
    _CACHE[key] = (json.dumps(entry), (float(np.abs(r["off"]).max()), r["length"],
                                       float(total)))
    return entry


def check(q, base):
    """check_island.py's (circuit_races.py `check`) : l'entrée écrite (races.json) est
    celle d'aujourd'hui et elle tient : (problèmes, compte rendu)"""
    from circuit_races import inside
    from gorge_race import _cross
    problems = []
    try:
        entry = race_full(q, base)
    except AssertionError as error:
        return ["%s: %s" % (q.id, error)], "not made"
    path = os.path.join(base, "races.json")
    written = next((g for g in json.load(open(path)).get("circuits", [])
                    if g["id"] == q.id), None) if os.path.exists(path) else None
    if written is None:
        problems.append("%s: not in races.json (run tools/hub/circuit_races.py)" % q.id)
    elif written != json.loads(json.dumps(race_data(q, base))):
        problems.append("%s: races.json out of date (run tools/hub/circuit_races.py)"
                        % q.id)
    line = np.array(entry["line"]).reshape(-1, 2)
    z = np.array(entry["heights"])
    n = len(line)
    steps = np.hypot(*(np.roll(line, -1, axis=0) - line).T)
    if steps.max() > STEP + 1.5:
        problems.append("%s: a step of its line of %.1f px" % (q.id, steps.max()))
    marks = entry["checkpointIndexes"]
    if marks[-1] != 0 or any(b <= a for a, b in zip(marks[:-2], marks[1:-1])):
        problems.append("%s: its checkpoints' indexes not in lap order" % q.id)
    for k, (g, m) in enumerate(zip(entry["checkpoints"], marks)):
        if not _cross(line[m - 1], line[m], g[:2], g[2:]):
            problems.append("%s: checkpoint %d not crossed at its index" % (q.id, k))
        for i in range(1, n):
            if abs(i - m) > 30 and n - abs(i - m) > 30 and \
                    _cross(line[i - 1], line[i], g[:2], g[2:]):
                problems.append("%s: gate %d crossed again at the line's point %d"
                                % (q.id, k, i))
                break
        if abs(entry["levels"][k] - z[m]) > GATE_LEVELS:
            problems.append("%s: checkpoint %d's level %.0f px from its line's" % (
                q.id, k, abs(entry["levels"][k] - z[m])))
    outline = [tuple(p) for p in np.array(entry["dome"]).reshape(-1, 2)]
    x0, y0 = np.min(outline, axis=0)
    x1, y1 = np.max(outline, axis=0)
    tight = [p for p in line if min(p[0] - x0, x1 - p[0], p[1] - y0, y1 - p[1]) <
             DOME_ROOM]
    if tight:
        problems.append("%s: %d points of its line out of its dome or against it" % (
            q.id, len(tight)))
    for x, y in entry["grid"] + entry["boxes"]:
        if not inside(outline, x, y):
            problems.append("%s: a grid's place or an item box out of its dome" % q.id)
            break
    if len(entry["boxes"]) != len(q.rows) * BOXES:
        problems.append("%s: %d item boxes" % (q.id, len(entry["boxes"])))
    door = q.P(*q.entry)
    d = np.array(door) - np.array(q.P(*q.inside))
    d /= np.hypot(*d) or 1
    if inside(outline, door[0] + d[0] * 20, door[1] + d[1] * 20):
        problems.append("%s: its drive inside its dome" % q.id)
    # (aucun point du tracé, ni de la grille, dans une pièce solide : `solids` le
    # contrôle à part, check_island.py)
    off, line_length, total = _CACHE[(q.id, base, os.path.getmtime(
        os.path.join(base, "island.json")))][1]
    report = "%s: %d line points (%.0f px, the axis %.0f; up to %.0f px off it), %d " \
        "checkpoints, %d item boxes" % (q.id, n, line_length, total, off, len(marks),
                                        len(entry["boxes"]))
    return problems, report


def view(q, base, out, pieces=None, scale=0.6, foot=None):
    """La ligne sur le domaine (ses points de passage, ses boîtes ; les pièces en
    points)"""
    from PIL import Image, ImageDraw
    entry = race_full(q, base)
    r = racing_line(q, base)
    image = Image.new("RGB", (int((q.x1 - q.x0) * scale), int((q.y1 - q.y0) * scale)),
                      (24, 26, 30))
    draw = ImageDraw.Draw(image)

    def at(p):
        return ((p[0] - q.x0) * scale, (p[1] - q.y0) * scale)

    for p in pieces or []:
        f = foot(p) if foot else None
        if f:
            hx, hy = f[0] * UNIT * p[3] / 100, f[1] * UNIT * p[3] / 100
            ang = math.radians(p[4])
            c, s_ = math.cos(ang), math.sin(ang)
            corners = [(p[1] + c * a + s_ * b, p[2] - s_ * a + c * b)
                       for a, b in ((-hx, -hy), (hx, -hy), (hx, hy), (-hx, hy))]
            draw.polygon([at(k) for k in corners], outline=(150, 150, 170))
        else:
            draw.rectangle([at((p[1] - 2, p[2] - 2)), at((p[1] + 2, p[2] + 2))],
                           fill=(90, 90, 100))
    xy = r["xy"]
    way = np.gradient(xy, axis=0)
    way /= np.maximum(np.hypot(*way.T), 1e-9)[:, None]
    nrm = np.stack([-way[:, 1], way[:, 0]], 1)
    for side in (-1, 1):
        edge = xy + side * nrm * r["half"][:, None]
        for a, b in zip(edge[:-1], edge[1:]):
            draw.line([at(a), at(b)], fill=(120, 120, 130))
    line = np.array(entry["line"]).reshape(-1, 2)
    for a, b in zip(line[:-1], line[1:]):
        draw.line([at(a), at(b)], fill=(255, 210, 60), width=2)
    for g in entry["checkpoints"]:
        draw.line([at(g[:2]), at(g[2:])], fill=(90, 220, 255), width=2)
    for x, y in entry["boxes"]:
        draw.rectangle([at((x - 3, y - 3)), at((x + 3, y + 3))], fill=(255, 90, 160))
    image.save(out)
