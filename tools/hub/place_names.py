"""
The island's named places (the big map's points of interest, the notebook's points):
every village, hamlet, farm, port, lighthouse, oasis, lake, forest, pass, bridge...
found in the exported island, each given a name of its own, made up, fitting its biome.

The places are read back from the export (island.json, landmarks.json, the regions'
props, biomes and flags): the landmarks of a kind close to one another one place (their
middle), the buildings' clusters (fishing huts, barns, houses, chalets), the oases (the
desert's ponds), the lakes (LAKES), the big biome areas (forests, desert, swamp...), the
passes (the mountain roads' highest points), the tunnels. Each one gets a rank (1: seen
from the whole island, 2: from a medium zoom, 3: only zoomed in, hub-map).

The names: a template by kind of place ("Phare de …", "Ferme des …", the village's
name alone) around a made-up root drawn from its biome's list (ROOTS), shuffled once by
`np.random.default_rng(SEED + 2100)`: the same island always gets the same names, never
twice the same root nor the same name. A few places keep a name of their own (FIXED: a
circuit's summit). A line's two ends are two places, one root (ENDS: "Gare basse de …",
"Gare du sommet de …"). No real game's names.

Written to src/app/engine/hub/carnet/island-places.ts (committed: the map and the
notebook read it); island1_map.py --export calls it last, or by hand:

usage: .venv/bin/python tools/hub/place_names.py [island dir] [--ts FILE]
"""

import json
import math
import os
import sys

import numpy as np
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from island1_map import H, LAKES, SEED, W  # noqa: E402
from prairie_fair import LAND as FAIR_LAND  # noqa: E402
from prelude_island import HAMLET_NAME, HAMLET_SQUARE  # noqa: E402

DEFAULT_DIR = os.path.join(HERE, "..", "..", "src", "assets", "hub", "island1")
DEFAULT_TS = os.path.join(HERE, "..", "..", "src", "app", "engine", "hub", "carnet",
                          "island-places.ts")

A_WATER = 16
NO_BIOME = 255
# A landmark (or a building) this close to a race site is part of it: left out (px)
NEAR_SITE = 600

# ---- The made-up roots, by biome group (an article kept: "de" elided on it) ----
ROOTS = {
    # the countryside: meadows, fields
    "campagne": [
        "Prébrise", "Vaudelin", "Courtepaille", "Bellemotte", "Clos-Fleuri",
        "Mirelande", "Fontaugrain", "Champjoli", "Haute-Avoine", "Trèfle-Doré",
        "Grangeval", "Saint-Glaneur","Coquelande", "Pommerive", "Bourdaine",
        "la Sauge-Bleue", "les Trois-Saules", "Javelotte", "Méliflor", "Orgebelle",
        "Ventelune", "Brindaval", "Paillerose", "Rivelande",
    ],
    # the woods: forest, glowing mushrooms
    "bois": [
        "Sombrefeuille", "Chênevert", "Mousseval", "Fougeraie", "Vertegrive",
        "Roncebrune", "la Hulotte", "Brumefeuille", "Fayard-Doux", "Clairbois",
        "Lichenoir", "Feuillemorte", "Écorcelune", "Tilleraie", "Bruissac",
    ],
    # the cherry hills
    "sakura": [
        "Hanamori", "Kumobashi", "Momiyuki", "Tsukishiro", "Kazehana", "Shirakumo",
        "Yorunami", "Hoshizora", "Sakurabe", "Mizutani", "Kogarashi", "Usuzumi",
    ],
    # the northern forests (the taiga)
    "nord": [
        "Brennvik", "Skogheim", "Kaldvik", "Ravnsund", "Isfjell", "Tordal", "Ulvholm",
        "Snorrvik", "Grimsdal", "Hrafnby", "Eikeberg", "Norrlid",
    ],
    # the mountains: rock, snow
    "montagne": [
        "Rochebise", "Crêtaigle", "Grisepierre", "Givrelune", "Bisecombe",
        "Pierrevent", "Glacebrune", "Combe-aux-Loups", "Hautbarre", "Névéclair",
        "Aiguenoire", "Ventecrête", "Roc-Chamois", "Blanchecime", "Frimas",
        "l'Éperon-Gris",
    ],
    # the jungle and the volcano
    "jungle": [
        "Tikaru", "Kaluna", "Ombaki", "Tamboro", "Makoreo", "Vaïnapo", "Koraloa",
        "Pukatéa", "Ourouma", "Malakoa", "Tiaréva", "Hokulani",
    ],
    # the deserts: sand, salt, red canyon, crystals
    "desert": [
        "Qarsîn", "Tazrit", "Zafrane", "Merzaïa", "Tinzouf", "Kalidjar", "Saffraya",
        "Bir-Lazouz", "Ouarzim", "Hassi-Nour", "Djebrine", "Amezraï", "Tadmekka",
        "Zerkoun", "Iferouane-Rouge", "Sidi-Brahma", "Kef-Ambar", "Rimal-Dor",
        "Ksar-Lahmar", "Oum-Dhiba", "Tifouzzar", "Zagrafa", "Beni-Sablon", "Takermine",
        "Imzourène", "Dar-Samsar", "Aïn-Zahra", "Sebkha-Lune", "Toumriat", "Tazoult",
    ],
    # the swamp, the wasteland
    "marais": [
        "Fangebrune", "Brumemare", "Croassac", "Mornelune", "Saulemort",
        "Bourbe-Basse", "Vasière", "Gadouillac", "Roseaumort", "Mare-Grise",
        "Fondelise", "Crapaudine",
    ],
    # the coast
    "cote": [
        "Brisecap", "Goélandière", "Écumevent", "Anse-Claire", "Roc-Vigie",
        "Sablebrune", "Embrunville", "Pointe-Sel", "Varechval", "Mouettebourg",
        "Ressac", "Port-Coquille", "Haute-Marée", "Galetière", "Algueval",
    ],
    # the city
    "ville": [
        "Néonval", "Chromepont", "Haute-Antenne", "les Docks-Cobalt", "Bitumeraie",
        "Quai-Pixel", "Saint-Volt", "Rivecuivre", "Faubourg-Arcade", "Vitrolux",
    ],
}
# The roots of the lands added after the others (their own pool, drawn after the
# ships: the names drawn before stay the same): the sandstone pillars' new land
LATE_ROOTS = {
    "gres": [
        "Mille-Aiguilles", "Pic-Doré", "Nuée-Haute", "Roche-Lanterne", "Grès-Fleuri",
        "Brumepin", "Sept-Griffes", "Ciel-Suspendu", "Haute-Vire", "Pinacle-Vert",
    ],
}
#: The biomes of those lands (their places last of their kind: place_names' ids)
LATE_BIOMES = ("sandstone",)
# A biome's roots (island.json's biome ids)
BIOME_GROUP = {
    "meadow": "campagne", "wasteland": "marais", "forest": "bois", "mushroom": "bois",
    "sakura": "sakura", "bamboo": "sakura", "taiga": "nord", "tundra": "nord", "helcrater": "nord", "rock": "montagne", "snow": "montagne",
    "jungle": "jungle", "volcano": "jungle", "forgevalley": "jungle",
    "desert": "desert", "gorge": "desert", "redcanyon": "desert",
    "crystalwaste": "desert", "swamp": "marais", "beach": "cote", "basalt": "cote", "blacksand": "cote", "sea": "cote",
    "city": "ville", "sandstone": "gres",
}
# The kinds of places drawing from one group whatever their biome (the lighthouses:
# the coast's names)
TYPE_GROUP = {"lighthouse": "cote"}
# The wrecks' ships
SHIPS = [
    "la Belle-Ondine", "le Cormoran-Têtu", "l'Étoile-des-Brumes", "le Fier-Gabier",
    "la Mouette-Rieuse", "le Grand-Hareng", "la Sardine-Volante", "le Vent-Contraire",
]

# ---- The kinds of places: their template ("{de}": de + the root, "{root}": the root
# alone), their rank (1: always on the map, 2: medium zoom, 3: zoomed in) ----
TYPES = {
    "lighthouse": ("Phare {de}", 1),
    "castle": ("Château {de}", 1),
    "volcano": ("Mont {root}", 1),
    "summit": ("{root}", 1),
    "village": ("{root}", 2),
    "fishing": ("{root}", 2),
    "hamlet": ("{root}", 2),
    "district": ("Quartier {de}", 2),
    "port": ("Port {de}", 2),
    "oasis": ("Oasis {de}", 2),
    "caravanserai": ("Caravansérail {de}", 2),
    "colossus": ("Colosse {de}", 2),
    "forge": ("Forges {de}", 2),
    "canyon": ("Arches {de}", 2),
    "cablecar": ("Gare {end} {de}", 2),
    "longhall": ("Halle {de}", 2),
    "windmills": ("Moulins {de}", 2),
    "lake": ("Lac {de}", 2),
    "area": ("{area} {de}", 2),
    "farm": ("Ferme {de}", 3),
    "watermill": ("Moulin {de}", 3),
    "tower": ("Tour {de}", 3),
    "ruins": ("Ruines {de}", 3),
    "camp": ("Campement {de}", 3),
    "rockarch": ("Arche {de}", 3),
    "wreck": ("Épave {ship}", 3),
    "pass": ("Col {de}", 3),
    "bridge": ("Pont {de}", 3),
    "tunnel": ("Tunnel {de}", 3),
    # (Skjaldvik, the Viking village: its own name, FIXED; last, no root drawn: the
    # others' names stay as they were)
    "vikingvillage": ("{root}", 2),
}
# The big areas' word, by biome (those not listed are not named as areas)
AREAS = {
    "forest": "Bois", "taiga": "Forêt", "mushroom": "Sous-bois", "jungle": "Jungle",
    "swamp": "Marais", "desert": "Erg", "gorge": "Gorge", "redcanyon": "Canyon",
    "crystalwaste": "Plaine", "sakura": "Collines", "wasteland": "Friches",
    # (the sandstone pillars' new land, last: the others keep their ids)
    "sandstone": "Piliers",
}
# The areas named by their site, by biome (Gorge rouage: its site's name on the map
# and on the signposts): no place of their own; their root drawn all the same, their
# number kept (the other places keep their names and their ids)
AREA_SITES = ("gorge",)
# The biomes cut out of an area's biome after the fact, counted in it for its place
# (its deepest point, its extents; the HUD tells them apart by the kart's own biome):
# the bamboo grove repainted over the sakura hills (bamboo_biome.py) leaves the sakura
# hills' area where it was (its id, its name in src/data/lieux.json, its order); the
# tundra repainted over the taiga's upper edge (tundra_biome.py) the taiga's forest;
# the basalt coast raised over the jungle's east shore (basalt_biome.py) the jungle's
AREA_WITH = {"sakura": ("bamboo",), "taiga": ("tundra",), "jungle": ("basalt",)}
# An area this big at least (cells) is named
AREA_MIN = 9000
# The named areas' extents, exported for the HUD (the kart in an area: its name, not
# its biome's): a coarse grid of this many map px, each square any of the area's cells
# falls in (the HUD checks the kart's own biome as well: the area's edge as fine as the
# biomes')
AREA_GRID = 256
# The areas with a name of their own: biome, window (map px: x0, x1, y0, y1) its
# deepest point in, its name, the biome its root is drawn from all the same (the Mars
# of the south-west's red ground, mars_ground.py, the red canyon's biome cut out of the
# wasteland: « Plaine de Tharsis », a root drawn from the wasteland's list in the
# former wasteland area's turn, about where it stood: the others keep their names)
OWN_AREAS = [("redcanyon", (2000, 9400, 14600, 19400), "Plaine de Tharsis", "wasteland")]
# The prelude's island (prelude_island.py, its box in island.json): its area's name,
# none drawn, last of the areas (the others keep their names and ids)
PRELUDE_AREA = "Île du Prélude"
# The two ends of a line (a cable car's stations): one root for both, each end its word
# ("Gare basse de …", "Gare du sommet de …"), the lower one first
ENDS = {"cablecar": ("basse", "du sommet")}
# Names of their own: a circuit's summit, the Viking village (viking_village.py: « the
# shields' bay »)
FIXED = {"summit": "Sommet de Frost Peak", "vikingvillage": "Skjaldvik"}

# The landmarks grouped into places (landmarks.json): type -> (place, grouping px)
LANDMARKS = {
    "lighthouse": ("lighthouse", 800),
    "castle": ("castle", 3000),
    "caravanserai": ("caravanserai", 800),
    "colossus": ("colossus", 800),
    "colossushead": ("colossus", 800),
    "longhall": ("longhall", 800),
    "cablestation": ("cablecar", 1500),
    "forge": ("forge", 2500),
    "stonearch": ("canyon", 3000),
    "obelisk": ("ruins", 4000),
    "windmill": ("windmills", 3000),
    "frostpeak": ("summit", 1500),
    "rockarch": ("rockarch", 800),
    "portcrane": ("port", 1500),
    # (Neon Harbour's circuit's own cranes and ship, its race's: the port as before)
    "harbourcrane": ("port", 1500),
    "harbourship": ("port", 1500),
    "bridgedeck": ("bridge", 800),
    "bridgestone": ("bridge", 800),
    # (Neon Harbour's bridge, its race's: `harbourkit` 16, the landmark's only variant)
    "harbourkit": ("bridge", 800),
    "chalet": ("hamlet", 1500),
}
# The buildings grouped into places (the regions' props): types -> (place, grouping
# px, at least so many)
BUILDINGS = [
    (("fishhut",), "fishing", 800, 3),
    (("barn",), "farm", 700, 1),
    (("house", "house2", "cottage"), "village", 900, 5),
    (("tent",), "camp", 500, 3),
    (("tiki",), "village", 800, 5),
    (("watermill",), "watermill", 300, 1),
    (("wreck",), "wreck", 300, 1),
    (("gallery", "cliffgallery"), "pass", 2500, 1),
    # (Skjaldvik: its houses, hall, gate, pier and drakkar)
    (("vikingvillage",), "vikingvillage", 1200, 3),
]
#: The city's two quarters remade (retro_city.py, visite_urbaine.py): their races'
#: sites before (island1_map.py SITES; their arches since on their start lines,
#: island.json), the places beside them left out as before; the Visite Urbaine's a
#: district of its own where the city's houses made one before (its middle, map px),
#: after the houses' districts: the other places' names kept. Les deux premiers : les
#: quartiers que faisaient les maisons de la ville avant ses îlots (city_life.py)
OLD_SITES = [(3662, 11908), (4652, 13482)]
QUARTER_DISTRICTS = [(2696, 14774), (3929, 8773), (4000, 14430)]


# (a lighthouse stays even beside a site: La jetée's at Neon Harbour)
KEEP_NEAR_SITE = {"lighthouse"}
# A village's houses this close to a farm's barn are the farm's
FARM_HOUSES = 600
# (unless they are this many: a village beside a farm)
VILLAGE_ALONE = 8
# The oases: a desert pond of this size (cells)
OASIS_CELLS = (40, 260)
OASIS_BIOMES = ("desert", "redcanyon", "gorge")
# The passes: a mountain road's highest point at least this high (px), in these biomes
PASS_HEIGHT = 380
PASS_BIOMES = ("rock", "snow")
# Two places of the same kind this close are one (px)
SAME_PLACE = 1200
# The hamlet at the foot of the prelude's ledge (prelude_island.py): its square, its
# houses within this reach of it (px), its name
HAMLET = HAMLET_SQUARE[:2]
HAMLET_REACH = 260


def load(base):
    """The exported island: info, heights (px), flags, biomes, props, landmarks"""
    info = json.load(open(os.path.join(base, "island.json"), encoding="utf-8"))
    side = info["region"] + 1
    rows, cols, size = info["rows"], info["cols"], info["region"]
    heights = np.zeros((rows, cols))
    attrs = np.zeros((rows, cols), np.uint8)
    biomes = np.full((rows, cols), NO_BIOME, np.uint8)
    props = []
    for ry in range(info["regionRows"]):
        for rx in range(info["regionCols"]):
            raw = open(os.path.join(base, "r%d-%d.bin" % (rx, ry)), "rb").read()
            n = side * side
            h = np.frombuffer(raw[:n * 2], "<i2").reshape(side, side)
            a = np.frombuffer(raw[n * 2:n * 3], np.uint8).reshape(side, side)
            b = np.frombuffer(raw[n * 3:n * 4], np.uint8).reshape(side, side)
            j0, i0 = ry * size, rx * size
            hh, ww = min(size, rows - j0), min(size, cols - i0)
            heights[j0:j0 + hh, i0:i0 + ww] = h[:hh, :ww] * info["heightUnit"]
            attrs[j0:j0 + hh, i0:i0 + ww] = a[:hh, :ww]
            biomes[j0:j0 + hh, i0:i0 + ww] = b[:hh, :ww]
            path = os.path.join(base, "r%d-%d.props.json" % (rx, ry))
            if os.path.exists(path):
                props += json.load(open(path))
    landmarks = json.load(open(os.path.join(base, "landmarks.json")))
    return info, heights, attrs, biomes, props, landmarks


def cluster(points, reach):
    """Points grouped: each joins the first group whose middle is within reach.
    [(x, y, count)], in the points' order"""
    groups = []
    for x, y in points:
        near = next((g for g in groups
                     if math.hypot(g[0] / g[2] - x, g[1] / g[2] - y) < reach), None)
        if near:
            near[0] += x
            near[1] += y
            near[2] += 1
        else:
            groups.append([x, y, 1])
    return [(int(round(sx / n)), int(round(sy / n)), n) for sx, sy, n in groups]


def area_runs(mask, cell):
    """An area's cells on the coarse grid (AREA_GRID): its rows' runs of squares,
    "row:from-to from-to|row:..." (ends included)"""
    step = AREA_GRID // cell
    rows, cols = mask.shape
    pad = np.zeros((-(-rows // step) * step, -(-cols // step) * step), bool)
    pad[:rows, :cols] = mask
    grid = pad.reshape(pad.shape[0] // step, step, pad.shape[1] // step, step) \
        .any(axis=(1, 3))
    out = []
    for r, row in enumerate(grid):
        cols_on = np.flatnonzero(row)
        if not len(cols_on):
            continue
        breaks = np.flatnonzero(np.diff(cols_on) > 1)
        starts = np.concatenate(([cols_on[0]], cols_on[breaks + 1]))
        ends = np.concatenate((cols_on[breaks], [cols_on[-1]]))
        out.append("%d:%s" % (r, " ".join("%d-%d" % se for se in zip(starts, ends))))
    return "|".join(out)


def find_places(info, heights, attrs, biomes, props, landmarks):
    """The places: [{type, x, y, biome}], before their names"""
    cell = info["cell"]
    names = [b["id"] for b in info["biomes"]]
    rows, cols = biomes.shape
    types = info["propTypes"]
    sites = info["sites"]

    def biome_at(x, y):
        j = min(rows - 1, max(0, int(round(y / cell))))
        i = min(cols - 1, max(0, int(round(x / cell))))
        b = biomes[j, i]
        return names[b] if b < len(names) else "sea"

    def near_site(x, y, reach=NEAR_SITE):
        return any(math.hypot(s["x"] - x, s["y"] - y) < reach for s in sites) or \
            any(math.hypot(sx - x, sy - y) < reach for sx, sy in OLD_SITES)

    places = []

    def add(kind, x, y, **extra):
        places.append({"type": kind, "x": int(x), "y": int(y),
                       "biome": extra.pop("biome", None) or biome_at(x, y), **extra})

    # (the fair's farms and windmills, prairie_fair.py: the fair's, no places of their
    # own; the others keep their middles and their names)
    x0, y0, x1, y1 = FAIR_LAND
    props = [p for p in props if not (x0 < p[1] < x1 and y0 < p[2] < y1)]
    landmarks = [m for m in landmarks if not (x0 < m[1] < x1 and y0 < m[2] < y1)]

    # The landmarks, by place (a line's ends: kept apart, ENDS)
    by_place = {}
    ends = {}
    for row in landmarks:
        t, x, y = types[row[0]], row[1], row[2]
        if t not in LANDMARKS:
            continue
        place, reach = LANDMARKS[t]
        # (a landmark standing in the lava: one of Lava Works' track's blocks, the
        # circuit's, not a place; counted with the valley's forges, the place's name
        # stood in the jungle between the two)
        j = min(rows - 1, max(0, int(round(y / cell))))
        i = min(cols - 1, max(0, int(round(x / cell))))
        if attrs[j, i] & 0x80:
            continue
        near = place not in KEEP_NEAR_SITE and near_site(x, y)
        if place in ENDS:
            # (every end, a site's too: which one is the lower one)
            ends.setdefault(place, []).append((x, y, row[6], near))
        if near:
            continue
        by_place.setdefault((place, reach), []).append((x, y))
    for (place, reach), points in by_place.items():
        if place in ENDS:
            # A line (a cable car): its ends grouped by their middle, each end its own
            # place, named after the line's root (drawn from the middle's biome)
            for k, (mx, my, n) in enumerate(cluster(points, reach)):
                mine = [e for e in ends[place]
                        if math.hypot(e[0] - mx, e[1] - my) < reach]
                low = min(e[2] for e in mine)
                for x, y, ground, near in mine:
                    if not near:
                        add(place, x, y, line=(place, k), line_biome=biome_at(mx, my),
                            end=None if len(mine) == 1 else 0 if ground == low else 1)
            continue
        for x, y, n in cluster(points, reach):
            # (a castle in one piece: a watchtower)
            add("tower" if place == "castle" and n == 1 else place, x, y)

    # The buildings' clusters
    farms = []
    for kinds, place, reach, least in BUILDINGS:
        ids = {types.index(k) for k in kinds if k in types}
        # (the hamlet at the foot of the prelude's ledge: a place of its own, below)
        points = [(p[1], p[2]) for p in props if p[0] in ids and
                  math.hypot(p[1] - HAMLET[0], p[2] - HAMLET[1]) > HAMLET_REACH]
        for x, y, n in cluster(points, reach):
            if n < least or (place != "wreck" and near_site(x, y, 800)):
                continue
            kind = place
            if place == "farm":
                farms.append((x, y))
            if place == "village":
                if n < VILLAGE_ALONE and any(
                        math.hypot(fx - x, fy - y) < FARM_HOUSES for fx, fy in farms):
                    continue
                if biome_at(x, y) == "city":
                    kind = "district"
            add(kind, x, y)
        # (the Visite Urbaine's quarter: the district its houses were before,
        # QUARTER_DISTRICTS)
        if "house" in kinds:
            for x, y in QUARTER_DISTRICTS:
                add("district", x, y)

    # The oases: the desert's ponds
    desert = [names.index(b) for b in OASIS_BIOMES if b in names]
    water = (attrs & A_WATER) > 0
    lab, count = ndimage.label(water & np.isin(biomes, desert))
    for k, box in enumerate(ndimage.find_objects(lab)):
        mask = lab[box] == k + 1
        size = int(mask.sum())
        if OASIS_CELLS[0] <= size <= OASIS_CELLS[1]:
            jj, ii = np.nonzero(mask)
            add("oasis", (ii.mean() + box[1].start) * cell, (jj.mean() + box[0].start) * cell)

    # The lakes
    for lake in LAKES:
        cx, cy = lake["center"]
        # (the layout's fractions: in its frame, W x H, the island grown south under
        # it since, island1_map.py grow_south)
        add("lake", cx * (W - 1) * cell, cy * (H - 1) * cell)

    # The big areas (their deepest point: the name well inside) and the volcano
    prelude = []
    for b, word in list(AREAS.items()) + [("volcano", None)]:
        if b not in names:
            continue
        lab, count = ndimage.label(np.isin(biomes, [names.index(b)] + [
            names.index(w) for w in AREA_WITH.get(b, ()) if w in names]))
        sizes = ndimage.sum(np.ones_like(lab), lab, range(1, count + 1))
        for k in np.argsort(-sizes):
            if sizes[k] < (AREA_MIN if word else 2000):
                break
            inside = ndimage.distance_transform_edt(lab == k + 1)
            j, i = np.unravel_index(np.argmax(inside), inside.shape)
            # (the prelude's island, PRELUDE_AREA: its own name, last of the areas)
            box = (info.get("prelude") or {}).get("box")
            if box and box[0] <= i * cell <= box[2] and box[1] <= j * cell <= box[3]:
                prelude.append(dict(x=i * cell, y=j * cell, biome=b,
                                    runs=area_runs(lab == k + 1, cell)))
                continue
            own = next((o for o in OWN_AREAS if o[0] == b and
                        o[1][0] <= i * cell < o[1][1] and o[1][2] <= j * cell < o[1][3]),
                       None)
            if word and own:
                add("area", i * cell, j * cell, biome=b, area=word, own=own[2],
                    root_biome=own[3], runs=area_runs(lab == k + 1, cell))
            elif word:
                add("area", i * cell, j * cell, biome=b, area=word,
                    runs=area_runs(lab == k + 1, cell))
            else:
                add("volcano", i * cell, j * cell, biome=b)
                break

    for area in prelude[:1]:
        add("area", area["x"], area["y"], biome=area["biome"], area="",
            fixed=PRELUDE_AREA, prelude=True, runs=area["runs"])
    # (the hamlet at the foot of the prelude's ledge, prelude_island.py HAMLET_*: its
    # own name, last of the hamlets, if its houses are there)
    house_ids = {types.index(k) for k in ("house", "house2", "cottage") if k in types}
    if any(p[0] in house_ids and math.hypot(p[1] - HAMLET[0], p[2] - HAMLET[1]) <
           HAMLET_REACH for p in props):
        add("hamlet", HAMLET[0], HAMLET[1], fixed=HAMLET_NAME, prelude=True)

    # The passes: the mountain roads' highest points
    styles = info.get("roadStyles", [])
    for k, road in enumerate(info["roads"]):
        if k < len(styles) and styles[k] != "road":
            continue
        best = None
        for x, y in road:
            if biome_at(x, y) not in PASS_BIOMES or near_site(x, y, 1500):
                continue
            j = min(rows - 1, int(round(y / cell)))
            i = min(cols - 1, int(round(x / cell)))
            if heights[j, i] >= PASS_HEIGHT and (best is None or heights[j, i] > best[2]):
                best = (x, y, heights[j, i])
        if best:
            add("pass", best[0], best[1])

    # The tunnels (not a circuit's lap's own, `open`: Valhalla's through its peak, a
    # stretch of its track, valhalla_detour.py; the others' names and ids as they were)
    for tunnel in info.get("tunnels") or []:
        if tunnel.get("open"):
            continue
        add("tunnel", (tunnel["a"][0] + tunnel["b"][0]) / 2,
            (tunnel["a"][1] + tunnel["b"][1]) / 2)

    # Two places of the same kind this close: one (the passes of two roads, the
    # galleries' road and its top)
    kept = []
    for place in places:
        if place["type"] in ("pass", "area") and any(
                k["type"] == place["type"] and
                math.hypot(k["x"] - place["x"], k["y"] - place["y"]) < SAME_PLACE
                for k in kept):
            continue
        kept.append(place)
    # (stable order: by kind, then west to east, north to south; the lands added after
    # the others last of their kind, LATE_BIOMES: the others keep their ids)
    order = list(TYPES)
    kept.sort(key=lambda p: (order.index(p["type"]), p.get("prelude", False),
                             p.get("biome") in LATE_BIOMES, p["x"], p["y"]))
    return kept


def de(root):
    """"de" + a root: du, des, d', de"""
    if root.startswith("le "):
        return "du " + root[3:]
    if root.startswith("les "):
        return "des " + root[4:]
    if root[0].lower() in "aeiouyéèêâîïôû" or root.startswith("l'"):
        return ("de " if root.startswith("l'") else "d'") + root
    return "de " + root


def capital(name):
    return name[0].upper() + name[1:]


def name_places(places, seed=SEED + 2100):
    """Each place its name (and its id, rank): roots drawn from its biome's shuffled
    list, never twice the same; the ships likewise"""
    rng = np.random.default_rng(seed)
    pools = {group: list(rng.permutation(roots)) for group, roots in sorted(ROOTS.items())}
    ships = list(rng.permutation(SHIPS))
    pools.update({group: list(rng.permutation(roots))
                  for group, roots in sorted(LATE_ROOTS.items())})
    used = set()
    # (spare roots, any biome: once a biome's own list is used up)
    order = ["campagne", "bois", "montagne", "cote", "nord", "marais", "desert", "jungle",
             "sakura", "ville", "gres"]

    def root_for(kind, biome):
        group = TYPE_GROUP.get(kind) or BIOME_GROUP.get(biome, "campagne")
        for g in [group] + [o for o in order if o != group]:
            while pools[g]:
                root = str(pools[g].pop(0))
                if root not in used:
                    used.add(root)
                    return root
        raise ValueError("no root left")

    seen = set()
    counts = {}
    lines = {}
    for place in places:
        kind = place["type"]
        template, rank = TYPES[kind]
        if kind in FIXED:
            name = FIXED[kind]
        elif place.get("fixed"):
            # (a name given, no root drawn: the others keep theirs)
            name = place["fixed"]
        elif kind == "wreck":
            name = template.replace("{ship}", de(str(ships.pop(0))))
        else:
            if "line" in place:
                # (a line's two ends: the same root, drawn at the first one)
                if place["line"] not in lines:
                    lines[place["line"]] = root_for(kind, place["line_biome"])
                root = lines[place["line"]]
                template = template.replace(" {end}", "") if place["end"] is None \
                    else template.replace("{end}", ENDS[kind][place["end"]])
            else:
                root = root_for(kind, place.get("root_biome") or place["biome"])
            name = template.replace("{de}", de(root)).replace("{root}", capital(root)) \
                .replace("{area}", place.get("area", ""))
            # (an area with a name of its own, OWN_AREAS: its root drawn all the same)
            name = place.get("own") or name
        name = capital(name)
        assert name not in seen, name
        seen.add(name)
        counts[kind] = counts.get(kind, 0) + 1
        place["id"] = "%s-%d" % (kind, counts[kind])
        place["name"] = name
        place["rank"] = rank
    return [p for p in places
            if not (p["type"] == "area" and p.get("biome") in AREA_SITES)]


TS_HEAD = '''/**
 * The island's named places (generated by tools/hub/place_names.py from the exported
 * island: do not edit by hand, run it again). The big map's points of interest
 * (hub-map) and the notebook's points (carnet-catalog.ts) read their names here: the
 * same place, the same name. Coordinates in map px; rank 1: seen from the whole island,
 * 2: from a medium zoom, 3: only zoomed in.
 */

export type IslandPlaceType =
%s;

export interface IslandPlace {
  id: string;
  type: IslandPlaceType;
  name: string;
  x: number;
  y: number;
  /** Its biome (island.json's biome ids) */
  biome: string;
  rank: 1 | 2 | 3;
}

export const ISLAND_PLACES: readonly IslandPlace[] = [
%s
];

/** The named areas' grid (map px): the squares ISLAND_AREAS' runs count */
export const ISLAND_AREA_GRID = %d;

/**
 * The named areas' extents (the HUD's zone name, area-names.ts): an area place's id,
 * its squares on the grid, "row:from-to from-to|row:..." (ends included)
 */
export const ISLAND_AREAS: readonly { id: string; runs: string }[] = [
%s
];

/** The place of that type nearest (x, y) within reach (map px), if any */
export function islandPlaceNear(
  type: IslandPlaceType,
  x: number,
  y: number,
  reach = 900
): IslandPlace | undefined {
  let best: IslandPlace | undefined;
  for (const place of ISLAND_PLACES) {
    const d = Math.hypot(place.x - x, place.y - y);
    if (place.type === type && d < reach) {
      reach = d;
      best = place;
    }
  }
  return best;
}
'''


def ts_number(n):
    """An integer as the lint wants it: 12_345 from five digits on"""
    return "{:_}".format(n) if abs(n) >= 10000 else str(n)


def write_ts(places, path):
    """The places as a TS module, already in the lint's shape (prettier, numeric
    separators): written again, it changes only where a place changed"""
    kinds = "\n".join("  | %s" % json.dumps(k) for k in TYPES)
    rows = "\n".join(
        "  {\n    id: %s,\n    type: %s,\n    name: %s,\n    x: %s,\n    y: %s,\n"
        "    biome: %s,\n    rank: %d,\n  },"
        % (json.dumps(p["id"]), json.dumps(p["type"]),
           json.dumps(p["name"], ensure_ascii=False), ts_number(p["x"]),
           ts_number(p["y"]), json.dumps(p["biome"]), p["rank"])
        for p in places)
    areas = "\n".join(
        "  {\n    id: %s,\n    runs: %s,\n  }," % (json.dumps(p["id"]), json.dumps(p["runs"]))
        for p in places if p.get("runs"))
    with open(path, "w", encoding="utf-8") as f:
        f.write(TS_HEAD % (kinds, rows, AREA_GRID, areas))


def write(base=DEFAULT_DIR, ts=DEFAULT_TS):
    """The places of the island exported in `base`, named, written to `ts`"""
    island = load(base)
    places = name_places(find_places(*island))
    # (a place never named as a site: one name, one point on the map)
    sites = {s["name"] for s in island[0]["sites"]}
    assert not sites & {p["name"] for p in places}, sites & {p["name"] for p in places}
    write_ts(places, ts)
    counts = {}
    for p in places:
        counts[p["type"]] = counts.get(p["type"], 0) + 1
    print("places: %d named (%s) -> %s" % (
        len(places), ", ".join("%s %d" % kv for kv in counts.items()),
        os.path.relpath(ts)))
    return places


def main():
    args = sys.argv[1:]
    ts = DEFAULT_TS
    if "--ts" in args:
        k = args.index("--ts")
        ts = args[k + 1]
        del args[k:k + 2]
    places = write(os.path.normpath(args[0]) if args else DEFAULT_DIR, ts)
    for p in places:
        print("  %-14s %-34s (%5d, %5d) %s" % (p["type"], p["name"], p["x"], p["y"],
                                               p["biome"]))


if __name__ == "__main__":
    main()
