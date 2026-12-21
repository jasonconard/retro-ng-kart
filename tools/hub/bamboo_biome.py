"""
La bambouseraie (biome `bamboo`, « Bambouseraie », étape 4 de la feuille de route
graphique) : la forêt de bambous de Wukong (bamboo_grove.py) devient un vrai biome, une
zone complète. Pas de graine : une partie des collines sakura repeinte autour de la
clairière de Wukong, après tout le reste (l'île garde sa taille, ses routes, ses lieux
et tous ses autres décors à la même place).

Appelé par l'export d'island1_map.py après les stèles d'indice (le dernier des décors) :

- `zone` : les cellules sakura dans un disque déformé (ZONE_RADIUS px autour du milieu
  de la clairière, ZONE_WOBBLE de bosses lentes, un bruit fin par cellule), arrêtées
  par les routes (la grande route à l'est de la clairière : la bambouseraie reste à
  l'ouest), loin des lieux (SITE_AWAY) et des carrés des circuits ; le morceau qui
  contient la clairière, ses trous bouchés, ses bords adoucis.
- `paint` : ces cellules prennent le biome `bamboo` (la mini-carte, les régions, le sol
  du moteur : hub-ground.ts, hub-style.ts STYLE_PALETTES, hub-grass.ts…).
- `dress` (SEED + 9200, tirages par position : local_random.py) : les cerisiers, les
  fleurs et les buissons de la zone enlevés (gardés en lisière, mêlés aux bambous sur
  EDGE_MIX px) ; une forêt de bambous sur une grille (PLANT_STEP px, décalée) hors de la
  forêt de la clairière déjà plantée (GROVE_FOREST px) : bambous géants
  (`bamboogrove` 1), touffes (`bamboo`), fougères, quelques rochers moussus (`rock`
  teinte MOSS_HUE), plus dense loin de la lisière, des clairières où un bruit lent
  passe sous CLEARING ; rien sur les routes, sentiers, l'eau, ni contre ce qui est
  bâti.
- `places` : les découvertes de la zone (le carnet, carnet-catalog.ts, région
  « bambou »), à des points fixes : leurs pièces posées, le sol aplani dessous, les
  plantes autour enlevées.
- `fauna` (SEED + 9203) : des pandas roux (`redpanda`) dans le sous-bois et des grues
  (`crane`) dans les clairières.
- `check` (check_island.py, « bamboo biome ») : la zone assez grande, d'un seul
  tenant, autour de la clairière ; ses découvertes posées ; ses animaux dans le biome,
  hors des routes et de l'eau ; plus un cerisier au cœur de la zone.
"""

import math

import numpy as np
from scipy import ndimage

from local_random import local_uniform

#: La zone : son rayon autour de la clairière (px), ses bosses lentes (part du rayon,
#: harmoniques 2 à 6), son bruit fin (px), sa distance aux lieux et aux circuits (px),
#: ses bords adoucis (cellules)
ZONE_RADIUS = 1500
ZONE_WOBBLE = 0.12
ZONE_GRAIN = 70
SITE_AWAY = 380
SQUARE_AWAY = 160
SMOOTH = 3
#: La forêt plantée : sa grille (px, décalée de ±40 %), la forêt de la clairière déjà
#: plantée (px du milieu : bamboo_grove.py ARENA_RADIUS + RING), la lisière où les
#: cerisiers restent mêlés aux bambous (px dans la zone)
PLANT_STEP = 30
GROVE_FOREST = 790
EDGE_MIX = 140
#: Sa densité : la part des points plantés au cœur et en lisière ; la profondeur (px
#: depuis la lisière) du plein ; les clairières (bruit lent sous ce seuil, ~450 px)
FILL = (0.72, 0.25)
DEPTH = 420
CLEARING = 0.36
CLEARING_SCALE = 450
#: Le mélange : part des bambous géants au cœur / en lisière, des touffes, le reste en
#: fougères ; des rochers moussus
GIANT_SHARE = (0.34, 0.12)
BAMBOO_SHARE = 0.4
ROCK_SHARE = 0.035
#: Leurs échelles (%)
GIANT_SCALE = (85, 125)
BAMBOO_SCALE = (95, 140)
FERN_SCALE = (85, 125)
ROCK_SCALE = (50, 95)
#: La teinte des rochers moussus (hub-props.ts PROP_TINTS rock 7)
MOSS_HUE = 7
#: Loin des routes et sentiers (px de leur ligne), des pièces bâties (px), entre eux
ROAD_CLEAR = 40
BUILT_CLEAR = 18
APART = 13
#: Les variantes de `bamboogrove` (hub-props.ts BAMBOO_GROVE.bits)
GIANT = 1
SHOOTS = 16
GARLAND = 32
POST = 64
SHRINE = 4
RUBBLE = 8
#: Les plantes du sakura enlevées dans la zone (hors lisière)
SAKURA_PLANTS = {"sakura", "flowers", "bush", "grass"}
#: Tout ce qui pousse ou se pose (le reste est bâti : on plante autour)
PLANTS = {"pine", "snowpine", "oak", "birch", "palm", "jungletree", "sakura", "cactus",
          "deadtree", "bush", "rock", "boulder", "reed", "mushroom", "grass", "flowers",
          "fern", "bamboo", "pebbles", "deadwood", "log", "bones", "reeds", "lilypads",
          "woodland", "bamboogrove", "helmist"}
ANIMALS = {"birds", "butterflies", "fish", "crabs", "squirrel", "monkey", "crocodile",
           "scorpion", "reindeer", "fox", "owl", "frog", "flamingo", "turtle", "lizard",
           "ibex", "hare", "parrot", "bat", "penguin", "marmot", "dipper", "falcon",
           "marsbot", "jerboa", "yak", "wolf", "eagle", "macaque", "duck", "pigeon",
           "salamander", "snail", "treant", "redpanda", "crane"}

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
    # (bilinéaire, puis un flou d'un pas : des taches rondes)
    jj = (np.arange(j0, j0 + rows) / step) - gj[0]
    ii = (np.arange(i0, i0 + cols) / step) - gi[0]
    fine = ndimage.map_coordinates(grid, np.meshgrid(jj, ii, indexing="ij"), order=1)
    fine = ndimage.gaussian_filter(fine, step * 0.5)
    lo, hi = np.percentile(fine, 2), np.percentile(fine, 98)
    return np.clip((fine - lo) / max(hi - lo, 1e-6), 0, 1)


def zone(fin, names, grove, sites, squares, cell, seed):
    """Les cellules de la bambouseraie (bool, la taille de l'île) autour de la clairière
    `grove` (bamboo_grove.plan) ; `sites` [(x, y)] px ; `squares` les carrés des
    circuits [(x0, y0, x1, y1)] px"""
    biome = fin["biome"]
    rows, cols = biome.shape
    cx, cy = grove["x"], grove["y"]
    reach = int(np.ceil(ZONE_RADIUS * (1 + ZONE_WOBBLE * 2) / cell)) + 4
    j0, i0 = max(0, int(cy / cell) - reach), max(0, int(cx / cell) - reach)
    j1, i1 = min(rows, int(cy / cell) + reach), min(cols, int(cx / cell) + reach)
    jj, ii = np.mgrid[j0:j1, i0:i1]
    dx, dy = ii * cell - cx, jj * cell - cy
    angle = np.arctan2(dy, dx)
    u = local_uniform(seed, np.arange(2, 7), n=2)
    wobble = sum(ZONE_WOBBLE / (k - 1) * np.cos(k * angle + u[k - 2, 0] * 2 * np.pi)
                 * (0.6 + 0.8 * u[k - 2, 1]) for k in range(2, 7))
    grain = (_slow_noise(jj.shape, cell, 180, seed + 1, j0, i0) - 0.5) * 2 * ZONE_GRAIN
    inside = np.hypot(dx, dy) < ZONE_RADIUS * (1 + wobble) + grain
    sak = biome[j0:j1, i0:i1] == names.index("sakura")
    wet = (fin["water"] | fin["lava"])[j0:j1, i0:i1]
    roads = ndimage.binary_dilation((fin["road"] | fin["bridge"])[j0:j1, i0:i1],
                                    iterations=2)
    away = np.ones(jj.shape, bool)
    for sx, sy in sites:
        away &= np.hypot(ii * cell - sx, jj * cell - sy) >= SITE_AWAY
    for x0, y0, x1, y1 in squares:
        ex = np.maximum(np.maximum(x0 - ii * cell, ii * cell - x1), 0)
        ey = np.maximum(np.maximum(y0 - jj * cell, jj * cell - y1), 0)
        away &= np.hypot(ex, ey) >= SQUARE_AWAY
    # (les routes arrêtent la zone ; son morceau qui contient la clairière)
    seed_mask = inside & sak & away & ~roads & ~wet
    labels, _ = ndimage.label(seed_mask)
    middle = labels[int(cy / cell) - j0, int(cx / cell) - i0]
    if middle == 0:
        print("bamboo biome: WARNING the clearing is outside its zone")
        return np.zeros(biome.shape, bool)
    part = labels == middle
    # (ses trous bouchés : les routes, l'eau dedans gardent leur biome, peint dessous)
    part = ndimage.binary_fill_holes(part)
    disc = np.hypot(*np.mgrid[-SMOOTH:SMOOTH + 1, -SMOOTH:SMOOTH + 1]) <= SMOOTH
    part = ndimage.binary_closing(part, disc, border_value=0)
    part = ndimage.binary_opening(part, disc, border_value=0)
    labels, _ = ndimage.label(part)
    middle = labels[int(cy / cell) - j0, int(cx / cell) - i0]
    part = (labels == middle) & sak & away
    mask = np.zeros(biome.shape, bool)
    mask[j0:j1, i0:i1] = part
    ys, xs = np.nonzero(mask)
    print("bamboo biome: %d cells, x %d-%d, y %d-%d" % (
        mask.sum(), xs.min() * cell, xs.max() * cell, ys.min() * cell,
        ys.max() * cell))
    return mask


def paint(fin, biomes, names, mask):
    """Le biome `bamboo` sur la zone : fin["biome"] (la mini-carte) et les biomes
    exportés (les régions)"""
    own = names.index("bamboo")
    fin["biome"][mask] = own
    biomes[mask] = own
    return biomes


def dress(props, prop_types, attrs, mask, grove, roads, cell, seed):
    """La forêt de bambous de la zone (voir plus haut) : les décors"""
    rows, cols = mask.shape
    cx, cy = grove["x"], grove["y"]
    depth = ndimage.distance_transform_edt(mask) * cell
    ys, xs = np.nonzero(mask)
    j0, j1, i0, i1 = ys.min() - 2, ys.max() + 3, xs.min() - 2, xs.max() + 3
    road_d = np.full(mask.shape, 1e9)
    road_d[j0:j1, i0:i1] = ndimage.distance_transform_edt(
        ~_ribbon_mask(mask.shape, roads, cell)[j0:j1, i0:i1]) * cell
    bad = ndimage.binary_dilation((attrs & (A_WATER | A_BRIDGE | A_LAVA)) != 0,
                                  iterations=1)
    clear = np.ones(mask.shape)
    clear[j0:j1, i0:i1] = _slow_noise((j1 - j0, i1 - i0), cell, CLEARING_SCALE,
                                      seed + 1, j0, i0)
    plant_types = {prop_types.index(t) for t in PLANTS if t in prop_types}
    sakura_types = {prop_types.index(t) for t in SAKURA_PLANTS if t in prop_types}

    def at(x, y):
        j, i = int(round(y / cell)), int(round(x / cell))
        return (j, i) if 0 <= j < rows and 0 <= i < cols else None

    # Les plantes du sakura enlevées (en lisière : gardées de moins en moins)
    kept, removed = [], 0
    for p in props:
        c = at(p[1], p[2])
        if p[0] in sakura_types and c and mask[c]:
            u = local_uniform(seed + 2, p[1], p[2])[0]
            if depth[c] > EDGE_MIX * (0.35 + 0.65 * u):
                removed += 1
                continue
        kept.append(p)
    props = kept
    # (ce qui reste : le bâti, contre lequel on ne plante pas ; les plantes, entre
    # lesquelles on plante)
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
    t_grove, t_bamboo = prop_types.index("bamboogrove"), prop_types.index("bamboo")
    t_fern, t_rock = prop_types.index("fern"), prop_types.index("rock")
    gj = np.arange((j0 * cell) // PLANT_STEP, (j1 * cell) // PLANT_STEP + 1)
    gi = np.arange((i0 * cell) // PLANT_STEP, (i1 * cell) // PLANT_STEP + 1)
    new = []
    placed = np.zeros((0, 2))
    counts = {"giant": 0, "bamboo": 0, "fern": 0, "rock": 0}
    for a in gj:
        for b in gi:
            u = local_uniform(seed, a, b, n=6)
            x = (b + 0.5 + (u[0] - 0.5) * 0.8) * PLANT_STEP
            y = (a + 0.5 + (u[1] - 0.5) * 0.8) * PLANT_STEP
            c = at(x, y)
            if not c or not mask[c] or bad[c] or road_d[c] < ROAD_CLEAR:
                continue
            if math.hypot(x - cx, y - cy) < GROVE_FOREST:
                continue
            share = min(1.0, depth[c] / DEPTH)
            fill = FILL[1] + (FILL[0] - FILL[1]) * share
            # (les clairières : de rares fougères et rochers)
            glade = clear[c] < CLEARING
            if glade:
                fill *= 0.08
            if u[2] > fill:
                continue
            if np.min(np.hypot(*(built - (x, y)).T)) < BUILT_CLEAR or \
                    np.min(np.hypot(*(plants - (x, y)).T)) < APART or \
                    (len(placed) and np.min(np.hypot(*(placed - (x, y)).T)) < APART):
                continue
            giant = GIANT_SHARE[1] + (GIANT_SHARE[0] - GIANT_SHARE[1]) * share
            rot = int(u[5] * 360)
            if glade or u[3] < ROCK_SHARE:
                kind = "rock" if u[3] < ROCK_SHARE else "fern"
            elif u[3] < ROCK_SHARE + giant:
                kind = "giant"
            elif u[3] < ROCK_SHARE + giant + BAMBOO_SHARE:
                kind = "bamboo"
            else:
                kind = "fern"
            if kind == "giant":
                new.append([t_grove, int(round(x)), int(round(y)),
                            int(GIANT_SCALE[0] + u[4] * (GIANT_SCALE[1] - GIANT_SCALE[0])),
                            rot, GIANT])
            elif kind == "bamboo":
                new.append([t_bamboo, int(round(x)), int(round(y)),
                            int(BAMBOO_SCALE[0] + u[4] * (BAMBOO_SCALE[1] - BAMBOO_SCALE[0])),
                            rot])
            elif kind == "fern":
                new.append([t_fern, int(round(x)), int(round(y)),
                            int(FERN_SCALE[0] + u[4] * (FERN_SCALE[1] - FERN_SCALE[0])),
                            rot])
            else:
                new.append([t_rock, int(round(x)), int(round(y)),
                            int(ROCK_SCALE[0] + u[4] * (ROCK_SCALE[1] - ROCK_SCALE[0])),
                            rot, MOSS_HUE])
            counts[kind] += 1
            placed = np.vstack([placed, (x, y)])
    print("bamboo biome: %d sakura plants removed; %d giant clumps, %d bamboo, %d "
          "ferns, %d mossy rocks planted" % (removed, counts["giant"], counts["bamboo"],
                                             counts["fern"], counts["rock"]))
    return props + new


# ---- Les découvertes de la zone (carnet-catalog.ts, région « bambou ») ----

#: Les pièces (type, variante)
TORO, FENCE, TORII = ("dojowall", 2), ("dojowall", 4), ("dojohall", 32)
FOUNTAIN, SHRINE_SMALL = ("highsite", 2), ("highsite", 1)
CAIRN = ("alpinesite", 512)
LANTERN_POST, RUBBLE_PILE = ("bamboogrove", POST), ("bamboogrove", RUBBLE)
#: Un modèle dessiné 1,5 px par unité à l'échelle 100
DRAWN = 1.5
#: Les plantes et pierres enlevées autour d'un lieu (px au-delà de sa plateforme)
PLACE_CLEAR = 26
#: Les lieux : id (carnet-catalog.ts), nom, point (px), rayon de la plateforme (px,
#: 0 : pas de plateforme), vers où il regarde (un point px : son devant, +y du modèle),
#: ses pièces (type, variante, x, y en unités du modèle dans son repère, son tour en
#: plus, échelle %)
PLACES = [
    {
        # (le bassin des moines au sud, près de la grande route : la fontaine de
        # purification sous son toit, une palissade de bambou derrière, deux
        # lanternes de pierre devant, deux lampions sur perche)
        "id": "bambou-fontaine", "name": "Fontaine des Moines",
        "at": (3950, 6300), "platform": 40, "face": (4600, 6260),
        # (une clairière autour : de la place pour son défi de dérapage)
        "clear": 120,
        "pieces": [
            (FOUNTAIN, 0, 0, 0, 170),
            (FENCE, -16, -9, 0, 100), (FENCE, 0, -11, 0, 100),
            (FENCE, 16, -9, 0, 100),
            (TORO, -11, 9, 0, 60), (TORO, 11, 9, 0, 60),
            (LANTERN_POST, -19, 2, 90, 100), (LANTERN_POST, 19, 2, 270, 100),
        ],
    },
    {
        # (l'oratoire du Roi singe sur la butte du nord : un petit sanctuaire moussu,
        # ses lanternes, un cairn et des pierres tombées)
        "id": "bambou-oratoire", "name": "Oratoire du Roi singe",
        "at": (4100, 4480), "platform": 40, "face": (4100, 4700),
        "pieces": [
            (SHRINE_SMALL, 0, -4, 0, 130),
            (TORO, -12, 10, 0, 60), (TORO, 12, 10, 0, 60),
            (CAIRN, 15, -6, 0, 100),
            (RUBBLE_PILE, -15, -8, 0, 110), (RUBBLE_PILE, 9, 15, 40, 90),
            (LANTERN_POST, -8, 16, 0, 100),
        ],
    },
]
#: L'allée des lanternes au sud-ouest : de A à B (px), un torii à chaque bout, une
#: paire de lanternes de pierre tous les ALLEY_STEP px, à ALLEY_SIDE px de l'axe, une
#: palissade de bambou derrière une paire sur deux ; rien ne pousse à ALLEY_CLEAR px
#: de l'axe
ALLEY = {"id": "bambou-allee", "name": "Allée des Lanternes",
         "from": (2660, 6140), "to": (2950, 6300)}
ALLEY_STEP = 46
ALLEY_SIDE = 15
ALLEY_CLEAR = 24
ALLEY_TORII = 48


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
        new.append(p)

    for place in PLACES:
        x, y = place["at"]
        fx, fy = place["face"]
        rot = _facing(fx - x, fy - y)
        if place["platform"]:
            _platform(h, hard, cell, x, y, place["platform"])
        for kind, u, v, dturn, scale in place["pieces"]:
            px, py = _to_map(x, y, rot, 100, u, v)
            piece(kind, px, py, scale, rot + dturn)
        clear.append(("disc", x, y, place.get("clear", place["platform"] + PLACE_CLEAR)))
        spots.append((place["id"], place["name"], x, y))
    # L'allée des lanternes
    (ax, ay), (bx, by) = ALLEY["from"], ALLEY["to"]
    length = math.hypot(bx - ax, by - ay)
    ux, uy = (bx - ax) / length, (by - ay) / length
    nx, ny = -uy, ux
    rot = _facing(ux, uy)
    pairs = int(length // ALLEY_STEP)
    for k in range(pairs + 1):
        t = (length - pairs * ALLEY_STEP) / 2 + k * ALLEY_STEP
        cx_, cy_ = ax + ux * t, ay + uy * t
        for side in (-1, 1):
            piece(TORO, cx_ + nx * side * ALLEY_SIDE, cy_ + ny * side * ALLEY_SIDE, 60,
                  rot)
            if k % 2 == 1:
                piece(FENCE, cx_ + nx * side * (ALLEY_SIDE + 9),
                      cy_ + ny * side * (ALLEY_SIDE + 9), 100, rot + 90)
    for (ex, ey), turn in (((ax, ay), rot), ((bx, by), rot + 180)):
        piece(TORII, ex - ux * 10 * (1 if turn == rot else -1),
              ey - uy * 10 * (1 if turn == rot else -1), ALLEY_TORII, turn)
    clear.append(("line", ax - ux * 30, ay - uy * 30, bx + ux * 30, by + uy * 30))
    spots.append((ALLEY["id"], ALLEY["name"], int(round((ax + bx) / 2)),
                  int(round((ay + by) / 2))))

    def cleared(p):
        if p[0] not in plants:
            return False
        for c in clear:
            if c[0] == "disc" and math.hypot(p[1] - c[1], p[2] - c[2]) < c[3]:
                return True
            if c[0] == "line":
                _, x0, y0, x1, y1 = c
                dx, dy = x1 - x0, y1 - y0
                t = max(0.0, min(1.0, ((p[1] - x0) * dx + (p[2] - y0) * dy) /
                                 (dx * dx + dy * dy)))
                if math.hypot(x0 + dx * t - p[1], y0 + dy * t - p[2]) < ALLEY_CLEAR:
                    return True
        return False

    kept = [p for p in props if not cleared(p)]
    print("bamboo biome: places %s; %d pieces, %d plants cleared" % (
        ", ".join("%s (%d, %d)" % (s[1], s[2], s[3]) for s in spots), len(new),
        len(props) - len(kept)))
    return kept + new, spots


# ---- Ses animaux ----

#: Les pandas roux : une grille (px), la part gardée, dans le sous-bois (px de la
#: lisière au moins, hors des clairières), loin des routes (px) ; leurs échelles (%)
PANDAS = (300, 0.5, 160, 70, (36, 42))
#: Les grues : par trois dans les clairières, une grille (px), la part gardée, px de
#: la lisière, des routes ; leurs échelles (%)
CRANES = (220, 0.9, 100, 70, (34, 39))
#: Loin des autres animaux (px), du bâti (px)
ANIMAL_APART = 60
ANIMAL_BUILT = 30


def fauna(props, prop_types, attrs, mask, grove, roads, cell, seed):
    """Les pandas roux et les grues de la zone : [type, x, y, échelle, tour, teinte]"""
    rows, cols = mask.shape
    depth = ndimage.distance_transform_edt(mask) * cell
    ys, xs = np.nonzero(mask)
    j0, j1, i0, i1 = ys.min() - 2, ys.max() + 3, xs.min() - 2, xs.max() + 3
    road_d = np.full(mask.shape, 1e9)
    road_d[j0:j1, i0:i1] = ndimage.distance_transform_edt(
        ~_ribbon_mask(mask.shape, roads, cell)[j0:j1, i0:i1]) * cell
    bad = ndimage.binary_dilation((attrs & (A_WATER | A_BRIDGE | A_LAVA)) != 0,
                                  iterations=2)
    clear = np.ones(mask.shape)
    clear[j0:j1, i0:i1] = _slow_noise((j1 - j0, i1 - i0), cell, CLEARING_SCALE,
                                      seed - 2, j0, i0)
    near = [(p[1], p[2], prop_types[p[0]]) for p in props
            if i0 * cell - 80 <= p[1] <= i1 * cell + 80 and
            j0 * cell - 80 <= p[2] <= j1 * cell + 80]
    animals = [(x, y) for x, y, t in near if t in ANIMALS]
    built = [(x, y) for x, y, t in near if t not in ANIMALS and t not in PLANTS]
    out = []
    cx, cy = grove["x"], grove["y"]
    for kind, (step, keep, edge, road, scales), glade in (
            ("redpanda", PANDAS, False), ("crane", CRANES, True)):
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
                # (hors de l'arène de Wukong et de sa forêt serrée)
                if math.hypot(x - cx, y - cy) < GROVE_FOREST:
                    continue
                if (clear[j, i] < CLEARING) != glade:
                    continue
                if any(math.hypot(x - ax, y - ay) < ANIMAL_APART for ax, ay in animals) or \
                        any(math.hypot(x - bx_, y - by_) < ANIMAL_BUILT
                            for bx_, by_ in built):
                    continue
                out.append([t, int(round(x)), int(round(y)),
                            int(scales[0] + u[3] * (scales[1] - scales[0])),
                            int(u[4] * 360), 0])
                animals.append((x, y))
    print("bamboo biome: %d red pandas, %d groups of cranes" % (
        sum(p[0] == prop_types.index("redpanda") for p in out),
        sum(p[0] == prop_types.index("crane") for p in out)))
    return props + out


# ---- Le contrôle (check_island.py) ----

#: La zone : au moins tant de cellules ; le cœur (px de la lisière) sans cerisier
ZONE_MIN = 15000
CORE = 300
#: Au moins tant de pandas roux, de groupes de grues
FAUNA_MIN = {"redpanda": 4, "crane": 3}


def check(info, h, attrs, biomes, props):
    """La bambouseraie d'une île exportée : (problèmes, rapport). Son biome assez grand,
    d'un seul tenant, autour de la clairière de Wukong ; ses découvertes posées ; ses
    animaux dans le biome, hors des routes et de l'eau ; plus un cerisier en son cœur"""
    problems, report = [], {}
    ids = [b["id"] for b in info["biomes"]]
    types = info["propTypes"]
    cell = info["cell"]
    if "bamboo" not in ids:
        return ["bamboo biome: no `bamboo` biome"], report
    own = biomes == ids.index("bamboo")
    labels, count = ndimage.label(own)
    cells = int(own.sum())
    report["bamboo biome"] = "%d cells in %d piece(s)" % (cells, count)
    if cells < ZONE_MIN:
        problems.append("bamboo biome: only %d cells" % cells)
    if count != 1:
        problems.append("bamboo biome: %d pieces" % count)
    arena = next((b for b in info.get("bosses", []) if b["id"] == "wukong"), None)
    if arena and not own[int(round(arena["y"] / cell)), int(round(arena["x"] / cell))]:
        problems.append("bamboo biome: Wukong's clearing outside it")
    depth = ndimage.distance_transform_edt(own) * cell
    rows, cols = own.shape

    def at(x, y):
        j, i = int(round(y / cell)), int(round(x / cell))
        return (j, i) if 0 <= j < rows and 0 <= i < cols else None

    sakura = types.index("sakura")
    core = [p for p in props if p[0] == sakura and at(p[1], p[2]) and
            depth[at(p[1], p[2])] > CORE]
    if core:
        problems.append("bamboo biome: %d cherry trees in its core, first (%d, %d)" % (
            len(core), core[0][1], core[0][2]))
    for place in PLACES:
        x, y = place["at"]
        name, variant = place["pieces"][0][0]
        if not any(p[0] == types.index(name) and len(p) > 5 and p[5] == variant and
                   math.hypot(p[1] - x, p[2] - y) < 40 for p in props):
            problems.append("bamboo biome: %s's piece missing" % place["name"])
    toro = types.index(TORO[0])
    (ax, ay), (bx, by) = ALLEY["from"], ALLEY["to"]
    lanterns = sum(1 for p in props if p[0] == toro and len(p) > 5 and p[5] == TORO[1]
                   and min(math.hypot(p[1] - ax, p[2] - ay),
                           math.hypot(p[1] - bx, p[2] - by)) < 400 and
                   at(p[1], p[2]) and own[at(p[1], p[2])])
    if lanterns < 10:
        problems.append("bamboo biome: the alley's lanterns %d" % lanterns)
    counts = {}
    for kind, least in FAUNA_MIN.items():
        t = types.index(kind)
        mine = [p for p in props if p[0] == t]
        counts[kind] = len(mine)
        if len(mine) < least:
            problems.append("bamboo biome: %d %s" % (len(mine), kind))
        for p in mine:
            c = at(p[1], p[2])
            if not c or not own[c] or attrs[c] & (A_WATER | A_ROAD | A_LAVA):
                problems.append("bamboo biome: a %s off its ground at (%d, %d)" % (
                    kind, p[1], p[2]))
    report["bamboo biome"] += "; %d lanterns along the alley; %d red pandas, %d " \
        "cranes' groups" % (lanterns, counts["redpanda"], counts["crane"])
    return problems, report
