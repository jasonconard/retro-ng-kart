"""
L'éclairage des routes de l'île (demande du joueur du 2026-12-22 : « rajouter de
l'éclairage sur les routes, la nuit c'est compliqué dans certains biomes »).

- **Les luminaires** (`roadlight`, cinq modèles, une variante chacun : props/
  road-lights.ts ; et des décors déjà là : le réverbère `lamppost`, les champignons
  luisants, les cristaux), propres au milieu (`KINDS`), au bord de chaque route
  empruntée : d'un côté puis de l'autre, tous les STEP px, plus serrés dans les virages
  (côté extérieur : ils dessinent la courbe), aux carrefours, et par deux aux bouts des
  ponts et des tunnels. L'écart varie d'un luminaire à l'autre dans la nature.
- **Leur lumière** au sol : une flaque dans la carte des lueurs (`glow_atlas`, `over` :
  AJOUTÉE à celle des lieux), son milieu sur la route ; aucune lumière dynamique. Les
  réverbères qui bordaient déjà une route sans l'éclairer (la ville, la vallée des
  forges) ont la leur aussi.
- **Les ponts** : sur leurs garde-corps, d'un côté puis de l'autre, dans le style de la
  route qui y mène (`on_rail`).
- **Jamais** ailleurs sur une route, un pont, un tablier, l'eau, la lave, un circuit, le tracé
  d'un défi, un décor, ni devant une porte (`Ground.free`, `check`) ; aucun là où la
  route est déjà éclairée (LIT).

En dernier dans l'export (island1_map.py) : rien d'autre ne bouge. Les écarts viennent
de la position (local_random.py).
"""

import math

import numpy as np
from scipy.spatial import cKDTree

from city_life import course_points
from house_paths import homes
from local_random import local_uniform
from road_surfaces import ASPHALT, STONE, look_at
from trails import AIRBORNE, OBSTACLES, OBSTACLE_DEFAULT, SOFT, facing

TYPE = "roadlight"
#: Les variantes (props/road-lights.ts ROAD_LIGHT.bits)
LANTERN, PAPER, TORCH, BEACON, WORK = 1, 2, 4, 8, 16
VARIANTS = (LANTERN, PAPER, TORCH, BEACON, WORK)
UNIT = 1.5
A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 16, 32, 64, 128

WARM, FLAME, PAPER_RED = (255, 190, 104), (255, 172, 96), (255, 158, 108)
AMBER, WHITE = (255, 196, 110), (255, 236, 200)
#: Les champignons luisants : (teinte de GLOW_TINTS, sa couleur)
GREEN, CYAN, VIOLET = (1, (57, 255, 122)), (2, (46, 230, 214)), (3, (155, 92, 255))

#: milieu → (type, variante ou teinte, échelle % (min, max), couleur, force)
LAMP = {
    "lantern": (TYPE, LANTERN, (92, 108), WARM, 1.0),
    "paper": (TYPE, PAPER, (92, 108), PAPER_RED, 1.15),
    "torch": (TYPE, TORCH, (92, 110), FLAME, 1.1),
    "beacon": (TYPE, BEACON, (95, 105), AMBER, 0.8),
    "work": (TYPE, WORK, (95, 105), WHITE, 1.1),
    "street": ("lamppost", 0, (58, 62), WHITE, 1.8),
    # (en ville, au bord d'un grand axe sans réverbère : ceux de lay_lampposts)
    "city": ("lamppost", 0, (100, 100), WHITE, 1.5),
    "green": ("glowshroom", GREEN[0], (95, 130), GREEN[1], 0.9),
    "cyan": ("glowshroom", CYAN[0], (95, 130), CYAN[1], 0.9),
    "crystal": ("crystal", 2, (45, 60), CYAN[1], 0.9),
}
#: biome → les luminaires tirés le long de ses routes
KINDS = {
    "meadow": ("lantern",), "rock": ("lantern",), "sandstone": ("lantern",),
    "forest": ("lantern", "lantern", "green"), "jungle": ("torch", "torch", "cyan"),
    "sakura": ("paper",), "bamboo": ("paper",),
    "desert": ("torch",), "gorge": ("torch",), "redcanyon": ("torch",),
    "taiga": ("torch",), "helcrater": ("torch",), "beach": ("torch",),
    "volcano": ("torch",), "blacksand": ("torch",), "basalt": ("torch",),
    "snow": ("beacon",), "tundra": ("beacon",),
    "swamp": ("cyan", "green", "lantern"), "mushroom": ("cyan", "green"),
    "crystalwaste": ("crystal",), "forgevalley": ("work",), "wasteland": ("work",),
}
#: La lumière en plus sur un sol sombre (elle multiplie la couleur du sol)
DARK = {"volcano": 1.9, "forgevalley": 1.9, "basalt": 1.7, "rock": 1.2, "forest": 1.35,
        "taiga": 1.15, "swamp": 1.5, "helcrater": 1.6, "crystalwaste": 1.4, "snow": 0.75,
        "tundra": 1.1, "jungle": 1.3, "blacksand": 1.8}
#: Les biomes de nature sauvage : un pas irrégulier
WILD = {"forest", "jungle", "taiga", "swamp", "mushroom", "volcano", "desert", "rock",
        "redcanyon", "crystalwaste", "basalt", "tundra", "snow", "helcrater"}

#: px entre deux luminaires : une route (en ligne droite, dans un virage ou à un
#: carrefour), un chemin (de même) ; l'écart au hasard (sa part, en nature / ailleurs)
STEP = (165, 105)
TRAIL_STEP = (200, 130)
JITTER = (0.22, 0.05)
#: La demi-largeur des chemins éclairés (px), d'une route ; au-delà : une piste
TRAIL_MIN, ROAD_MIN, ROAD_MAX = 9, 16, 26
#: px du bord de la route à un luminaire, en plus au hasard ; un virage : degrés sur
#: BEND_SPAN px
OUT, OUT_MORE = 8.0, 4.0
BEND, BEND_SPAN = 16.0, 140.0
#: Un carrefour (px) ; les essais le long de la route quand la place est prise (px)
CROSS = 90.0
SLIDES = (0, 14, -14, 28, -28, 44, -44)
#: px gardés : au bord de toute route, d'un décor, d'une porte (et devant elle), du
#: tracé d'un défi, d'un tablier, d'un autre luminaire ; la dénivelée permise
CLEAR, PROP_CLEAR, DOOR_CLEAR, DOOR_OUT = 5.0, 3.0, 13.0, 34.0
COURSE_CLEAR, DECK_CLEAR, APART, DROP = 14.0, 14.0, 62.0, 7.0
BOX_CLEAR = 60.0
#: En ville : px de l'axe à un réverbère (island1_map.py LAMP_OFFSET), et aucun à moins
#: de tant d'un autre
CITY_OUT, CITY_APART = 48.0, 120.0
#: px : un réverbère de ville au moins si loin d'une bordure de trottoir
KERB_CLEAR = 1.5
#: Déjà éclairée : la carte des lueurs au-delà (linéaire)
LIT = 0.1
#: Une flaque : son étalement (cases) sur une route, un chemin ; où est son milieu
#: (part de la demi-largeur) ; la lumière au plus (linéaire)
SPREAD, TRAIL_SPREAD, POOL_AT, STRONGEST = 2.4, 1.7, 0.6, 0.6
POWER = 0.54
#: Le nombre de luminaires posés au moins (check)
MIN_LAID = 500


#: Les ponts : leurs garde-corps (unités du modèle, de l'axe), leur demi-longueur ; px
#: entre deux luminaires d'un même pont, d'un bout de pont au premier
RAILS = {"bridgewood": (19.0, 8), "bridgedeck": (20.0, 20), "bridgestone": (19.5, 16)}
RAIL_STEP, RAIL_END = 95.0, 40.0
#: Plus grands sur un pont : leur lumière au-dessus du parapet (8 px) ; assez hauts déjà,
#: la balise et le réverbère
RAIL_GROWTH, RAIL_TALL = 1.55, (BEACON,)


def spans(props, prop_types):
    """Les travées des ponts : (x, y), (l'écart du garde-corps, la demi-longueur) px"""
    kinds = {prop_types.index(t): r for t, r in RAILS.items()}
    kept = [p for p in props if p[0] in kinds]
    size = [[v * UNIT * p[3] / 100 for v in kinds[p[0]]] for p in kept]
    return np.array([p[1:3] for p in kept] or [(-1e6, -1e6)], float), \
        np.array(size or [(0, 0)], float)


def _walk(road, step):
    p = np.asarray(road, float)
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))])
    at = np.linspace(0, s[-1], max(2, int(round(s[-1] / step)) + 1))
    return at, np.c_[np.interp(at, s, p[:, 0]), np.interp(at, s, p[:, 1])]


class Edges:
    """La distance (px) au bord de la route la plus proche (< 0 : dessus)"""

    def __init__(self, roads, halves, step=6.0):
        by_half = {}
        for road, half in zip(roads, halves):
            if len(road) > 1:
                by_half.setdefault(float(half), []).append(_walk(road, step)[1])
        self.trees = [(h, cKDTree(np.vstack(v))) for h, v in by_half.items()]

    def __call__(self, xy):
        return np.minimum.reduce([t.query(xy)[0] - h for h, t in self.trees])


def door_fronts(props, prop_types):
    """Les points gardés devant les portes : la porte et DOOR_OUT px devant elle"""
    out = [(x + dx * r, y + dy * r) for *_, (x, y), (dx, dy) in homes(props, prop_types)
           for r in (0, DOOR_OUT / 2, DOOR_OUT)]
    return cKDTree(np.array(out or [(-1e6, -1e6)], float))


def lamp_lines(lines):
    """Les axes (x, y) des tabliers (island.json `decks`), un point tous les 8 px"""
    pts = [_walk([p[:2] for p in line], 8.0)[1] for line in lines if len(line) > 1]
    return cKDTree(np.vstack(pts) if pts else np.array([(-1e6, -1e6)]))


class Ground:
    """Où un luminaire tient"""

    def __init__(self, h, attrs, circuit, props, prop_types, roads, halves, decks, boxes,
                 cell):
        self.h, self.attrs, self.circuit, self.cell = h, attrs, circuit, cell
        self.edge = Edges(roads, halves)
        kept = [p for p in props if prop_types[p[0]] not in AIRBORNE and
                (OBSTACLES.get(prop_types[p[0]]) or
                 SOFT.get(prop_types[p[0]], OBSTACLE_DEFAULT) > 0)]
        reach = np.array([(OBSTACLES.get(prop_types[p[0]]) or
                           SOFT.get(prop_types[p[0]], OBSTACLE_DEFAULT)) *
                          UNIT * p[3] / 100 for p in kept])
        xy = np.array([p[1:3] for p in kept], float)
        # (les grands d'un côté : une recherche par taille)
        self.props = [(cKDTree(xy[m]), reach[m]) for m in
                      (reach < 12, (reach >= 12) & (reach < 40), reach >= 40) if m.any()]
        self.doors = door_fronts(props, prop_types)
        course = course_points()
        self.course = cKDTree(course if len(course) else np.array([(-1e6, -1e6)]))
        self.decks = lamp_lines([d["line"] for d in decks if "line" in d])
        self.deck_half = max([float(d.get("half", 0)) for d in decks if "line" in d] or [0])
        self.boxes = boxes
        self.laid = []

    def height(self, x, y):
        i, j = x / self.cell, y / self.cell
        a, b = int(i), int(j)
        u, v = i - a, j - b
        g = self.h[b:b + 2, a:a + 2]
        return float((g[0, 0] * (1 - u) + g[0, 1] * u) * (1 - v) +
                     (g[1, 0] * (1 - u) + g[1, 1] * u) * v)

    def boxed(self, x, y):
        return any(x0 - BOX_CLEAR < x < x1 + BOX_CLEAR and
                   y0 - BOX_CLEAR < y < y1 + BOX_CLEAR for x0, y0, x1, y1 in self.boxes)

    def free(self, x, y, road_height, apart=APART):
        rows, cols = self.h.shape
        i, j = int(round(x / self.cell)), int(round(y / self.cell))
        if not (2 <= i < cols - 2 and 2 <= j < rows - 2):
            return False
        near = (slice(j - 1, j + 2), slice(i - 1, i + 2))
        if self.attrs[j, i] & A_ROAD:
            return False
        if (self.attrs[near] & (A_WATER | A_BRIDGE | A_LAVA)).any() or \
                self.circuit[near].any() or self.boxed(x, y):
            return False
        if abs(self.height(x, y) - road_height) > DROP or self.edge((x, y)) < CLEAR:
            return False
        for tree, reach in self.props:
            for n in tree.query_ball_point((x, y), reach.max() + PROP_CLEAR):
                if math.dist(tree.data[n], (x, y)) < reach[n] + PROP_CLEAR:
                    return False
        return self.doors.query((x, y))[0] >= DOOR_CLEAR and \
            self.course.query((x, y))[0] >= COURSE_CLEAR and \
            self.decks.query((x, y))[0] >= self.deck_half + DECK_CLEAR and \
            all(math.dist(p, (x, y)) >= apart for p in self.laid)


def _turns(pts, step):
    """Le virage (degrés, + d'un côté) sur BEND_SPAN px autour de chaque point"""
    k = max(1, int(round(BEND_SPAN / 2 / step)))
    n = len(pts)
    a, b = np.maximum(np.arange(n) - k, 0), np.minimum(np.arange(n) + k, n - 1)
    before, after = pts - pts[a], pts[b] - pts
    cross = before[:, 0] * after[:, 1] - before[:, 1] * after[:, 0]
    return np.degrees(np.arctan2(cross, (before * after).sum(axis=1)))


def build(fin, h, attrs, biomes, props, prop_types, names, roads, halves, styles, surfaces,
          decks, tunnels, boxes, glow, cell, seed, kerb=None):
    """Les luminaires posés. `kerb(x, y)` : l'écart à la bordure de trottoir la plus
    proche (aucun réverbère à cheval dessus). `glow` : la carte des lueurs déjà là
    (linéaire, une valeur par case : sa plus forte teinte). Rend {"props", "spots" (les flaques), "counts"}"""
    ground = Ground(h, attrs, fin["circuit"], props, prop_types, roads, halves, decks, boxes,
                    cell)
    lit_ways = [k for k in range(len(roads)) if surfaces[k] is not None and
                TRAIL_MIN <= halves[k] <= ROAD_MAX and len(roads[k]) > 1]
    wide = [(k, _walk(roads[k], 12.0)[1]) for k in lit_ways if halves[k] > 11]
    crossing = cKDTree(np.vstack([p for _, p in wide]))
    owner = np.concatenate([np.full(len(p), k) for k, p in wide])
    mouths = np.array([t[e][:2] for t in tunnels for e in ("a", "b")] or [(-1e6, -1e6)])
    posts = [p[1:3] for p in props if p[0] == prop_types.index("lamppost")]
    city_lamps = cKDTree(np.array(posts or [(-1e6, -1e6)], float))
    span_at, span_size = spans(props, prop_types)
    span_tree = cKDTree(span_at)
    out, spots, counts = [], [], {}
    rows, cols = biomes.shape

    def lit(x, y):
        j, i = int(round(y / cell)), int(round(x / cell))
        return 0 <= j < glow.shape[0] and 0 <= i < glow.shape[1] and glow[j, i] > LIT

    # (les routes d'abord, les plus larges : les chemins gardent leur distance)
    for k in sorted(lit_ways, key=lambda k: -halves[k]):
        half = float(halves[k])
        trail = half < ROAD_MIN
        at, pts = _walk(roads[k], 8.0)
        gap = at[1] - at[0]
        way = np.gradient(pts, axis=0)
        way /= np.maximum(np.hypot(*way.T), 1e-9)[:, None]
        turn = _turns(pts, gap)
        i = np.clip(np.round(pts[:, 0] / cell).astype(int), 0, cols - 1)
        j = np.clip(np.round(pts[:, 1] / cell).astype(int), 0, rows - 1)
        look = look_at(surfaces[k], at)
        bridge = (attrs[j, i] & A_BRIDGE) > 0
        cross = np.array([any(owner[n] != k for n in found) for found in
                          crossing.query_ball_point(pts, half + 30)])
        near_cross = np.convolve(cross, np.ones(2 * int(CROSS / gap) + 1), "same") > 0

        def put(n, side, apart=APART):
            """Un luminaire au point n, de ce côté (+1 : la gauche de la carte)"""
            for slide in SLIDES:
                m = n + int(round(slide / gap))
                if not 0 <= m < len(pts) or bridge[m]:
                    continue
                biome = biomes[j[m], i[m]]
                name = names[biome] if biome < len(names) else "beach"
                if name == "sea" or (name == "city" and (
                        trail or city_lamps.query(pts[m])[0] < CITY_APART)):
                    continue
                kinds = KINDS.get(name, ("lantern",))
                u = local_uniform(seed, pts[m, 0], pts[m, 1], side, n=5)
                if name == "city":
                    kinds = ("city",)
                elif look[m] >= ASPHALT - 0.5:
                    kinds = ("street",)
                elif abs(look[m] - STONE) < 0.3 and name in ("meadow", "forest"):
                    kinds = ("lantern",)
                kind, hue, (lo, hi), color, power = LAMP[kinds[int(u[0] * len(kinds))]]
                off = CITY_OUT if name == "city" else half + OUT + OUT_MORE * u[1]
                nx, ny = -way[m, 1] * side, way[m, 0] * side
                x, y = int(round(pts[m, 0] + nx * off)), int(round(pts[m, 1] + ny * off))
                pool = pts[m] + np.array([nx, ny]) * half * POOL_AT
                if name == "city" and kerb is not None and kerb(x, y) < KERB_CLEAR:
                    continue
                if lit(*pool) or not ground.free(x, y, ground.height(*pts[m]), apart):
                    continue
                if kind == "lamppost":
                    # (son bras vers la route : island1_map.py lay_lampposts)
                    rot = math.degrees(math.atan2(way[m, 0], way[m, 1])) + \
                        (90 if side > 0 else 270)
                else:
                    rot = facing(-nx, -ny)
                if kind != "lamppost" and name in WILD:
                    rot += (u[2] - 0.5) * 24
                out.append([prop_types.index(kind), x, y, int(lo + (hi - lo) * u[3]),
                            int(rot) % 360, hue])
                ground.laid.append((x, y))
                spots.append((pool[0], pool[1], color,
                              POWER * power * DARK.get(name, 1.0) *
                              (0.8 if trail else 1.0),
                              TRAIL_SPREAD if trail else SPREAD))
                counts[name] = counts.get(name, 0) + 1
                return True
            return False

        def on_rail(n, side, m0):
            """Un luminaire sur le garde-corps du pont au point n, du style de la route
            qui mène au pont (son point m0)"""
            away, q = span_tree.query(pts[n])
            rail, along = span_size[q]
            if away > along + 12 or away > 60:
                return False
            biome = biomes[j[m0], i[m0]]
            name = names[biome] if biome < len(names) else "beach"
            if name == "city" or look[m0] >= ASPHALT - 0.5:
                kinds = ("street",)
            else:
                kinds = [k for k in KINDS.get(name, ("lantern",)) if LAMP[k][0] == TYPE] \
                    or ("lantern",)
            u = local_uniform(seed, pts[n, 0], pts[n, 1], side, n=5)
            kind, hue, (lo, hi), color, power = LAMP[kinds[int(u[0] * len(kinds))]]
            nx, ny = -way[n, 1] * side, way[n, 0] * side
            foot = span_at[q] + way[n] * np.dot(pts[n] - span_at[q], way[n])
            x, y = (int(round(v)) for v in foot + np.array([nx, ny]) * rail)
            cell_flags = attrs[int(round(y / cell)), int(round(x / cell))]
            if not cell_flags & A_BRIDGE or \
                    abs(ground.height(x, y) - ground.height(*pts[n])) > 2 or \
                    any(math.dist(p, (x, y)) < 40 for p in ground.laid):
                return False
            rot = math.degrees(math.atan2(way[n, 0], way[n, 1])) + \
                (90 if side > 0 else 270) if kind == "lamppost" else facing(-nx, -ny)
            grown = 1 if kind != TYPE or hue in RAIL_TALL else RAIL_GROWTH
            out.append([prop_types.index(kind), x, y,
                        int((lo + (hi - lo) * u[3]) * grown), int(rot) % 360, hue])
            ground.laid.append((x, y))
            pool = pts[n] + np.array([nx, ny]) * half * POOL_AT
            if not lit(*pool):
                spots.append((pool[0], pool[1], color,
                              POWER * power * DARK.get(name, 1.0),
                              TRAIL_SPREAD if trail else SPREAD))
            counts["ponts"] = counts.get("ponts", 0) + 1
            return True

        # Sur les ponts : d'un garde-corps à l'autre
        ends = np.flatnonzero(np.diff(np.r_[0, bridge.astype(int), 0]))
        for a, b in zip(ends[::2], ends[1::2]):
            side, span = 1, (b - a) * gap
            if span < 2 * RAIL_END:
                on_rail(int((a + b) / 2), side, max(a - 3, 0))
                continue
            for d in np.linspace(RAIL_END, span - RAIL_END,
                                 max(2, int(round((span - 2 * RAIL_END) / RAIL_STEP)) + 1)):
                on_rail(min(a + int(round(d / gap)), b - 1), side,
                        max(a - 3, 0) if d < span / 2 else min(b + 2, len(pts) - 1))
                side = -side
        # Par deux aux bouts des ponts et des tunnels
        for n in np.flatnonzero(np.diff(bridge.astype(int))):
            n = int(n) if not bridge[n] else int(n) + 1
            back = -1 if not bridge[max(n - 1, 0)] and bridge[min(n + 1, len(pts) - 1)] else 1
            for side in (1, -1):
                put(min(max(n + back * int(24 / gap), 0), len(pts) - 1), side, 40.0)
        if not trail:
            for mouth in mouths:
                d = np.hypot(*(pts - mouth).T)
                n = int(d.argmin())
                if d[n] < 60:
                    for m in (n - int(34 / gap), n + int(34 / gap)):
                        for side in (1, -1):
                            if 0 <= m < len(pts):
                                put(m, side, 40.0)
        # Le long de la route
        far, close = TRAIL_STEP if trail else STEP
        d, side = far * 0.4, 1 if k % 2 else -1
        while d < at[-1] - 20:
            n = min(int(round(d / gap)), len(pts) - 1)
            bend = abs(turn[n]) >= BEND
            # (dehors du virage : la route tourne vers le signe de `turn`)
            s = (-1 if turn[n] > 0 else 1) if bend else side
            put(n, s) or put(n, -s)
            side = -s
            biome = biomes[j[n], i[n]]
            wild = biome < len(names) and names[biome] in WILD
            u = local_uniform(seed + 1, pts[n, 0], pts[n, 1], n=1)[0]
            d += (close if bend or near_cross[n] else far) * \
                (1 + (u - 0.5) * 2 * JITTER[0 if wild else 1])
    # Les réverbères déjà là au bord d'une route, sans lumière au sol
    lamp = prop_types.index("lamppost")
    axes = cKDTree(np.vstack([_walk(roads[k], 8.0)[1] for k in lit_ways
                              if halves[k] >= ROAD_MIN]))
    old = 0
    for p in props:
        if p[0] != lamp:
            continue
        d, n = axes.query(p[1:3])
        if d > 62:
            continue
        x, y = axes.data[n] + (np.array(p[1:3], float) - axes.data[n]) * 0.4
        if lit(x, y):
            continue
        biome = biomes[int(round(p[2] / cell)), int(round(p[1] / cell))]
        name = names[biome] if biome < len(names) else ""
        spots.append((x, y, WHITE, POWER * 1.3 * DARK.get(name, 1.2), SPREAD))
        old += 1
    counts["réverbères allumés"] = old
    return {"props": props + out, "spots": spots, "counts": counts}


def light(spots, shape, cell, exposure):
    """Les flaques (linéaire, une valeur par case de toute la carte) : à ajouter aux
    lueurs des lieux (island1_map.py glow_atlas `over`)"""
    total = np.zeros((*shape, 3))
    for x, y, color, power, spread in spots:
        cx, cy = x / cell, y / cell
        r = int(math.ceil(spread * 3))
        i0, i1 = max(0, int(cx) - r), min(shape[1], int(cx) + r + 2)
        j0, j1 = max(0, int(cy) - r), min(shape[0], int(cy) + r + 2)
        if i0 >= i1 or j0 >= j1:
            continue
        jj, ii = np.mgrid[j0:j1, i0:i1]
        splash = np.exp(-((ii - cx) ** 2 + (jj - cy) ** 2) / (2 * spread ** 2))
        # (nulle à son bord : aucune case de plus dans l'atlas)
        splash = np.maximum(splash - math.exp(-4.5), 0) * power
        total[j0:j1, i0:i1] += splash[..., None] * (np.array(color, float) / 255) ** 2.2
    return STRONGEST * (1 - np.exp(-total * exposure))


def check(info, attrs, props):
    """Aucun luminaire de route sur une route, un pont, l'eau ou devant une porte ; assez
    de luminaires, toutes leurs variantes : (problèmes, compte rendu)"""
    types = info["propTypes"]
    if TYPE not in types:
        return ["road lights: type missing"], "absents"
    kind = types.index(TYPE)
    mine = [p for p in props if p[0] == kind]
    problems = []
    if len(mine) < MIN_LAID:
        problems.append("road lights: only %d laid" % len(mine))
    missing = [v for v in VARIANTS if not any(p[5] == v for p in mine)]
    if missing:
        problems.append("road lights: variants missing %s" % missing)
    if mine:
        xy = np.array([p[1:3] for p in mine], float)
        # (ceux des ponts : sur leur garde-corps, à part)
        at, size = spans(props, types)
        away, q = cKDTree(at).query(xy, k=min(3, len(at)))
        away, q = away.reshape(len(xy), -1), q.reshape(len(xy), -1)
        railed = ((away >= size[q, 0] - 3) &
                  (away <= np.hypot(size[q, 0], size[q, 1]) + 14)).any(axis=1)
        i, j = np.round(xy / info["cell"]).astype(int).T
        railed &= (attrs[j, i] & A_BRIDGE) > 0
        xy = xy[~railed]
        edge = Edges(info["roads"], info["roadHalves"])(xy)
        if (edge < CLEAR - 1).any():
            problems.append("road lights: %d on a road" % (edge < CLEAR - 1).sum())
        i, j = np.round(xy / info["cell"]).astype(int).T
        wet = (attrs[j, i] & (A_WATER | A_BRIDGE | A_LAVA)) > 0
        if wet.any():
            problems.append("road lights: %d on a bridge, water or lava" % wet.sum())
        near = door_fronts(props, types).query(xy)[0] < DOOR_CLEAR - 1
        if near.any():
            problems.append("road lights: %d before a door" % near.sum())
    return problems, "%d luminaires de route" % len(mine)
