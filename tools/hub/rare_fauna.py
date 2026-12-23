"""
The island's rare animals (the notebook's « ✦ Animaux rares »): where each may show,
laid here once, off line, never drawn at random in the game (hub-rare-fox.ts). The
first one: the white fox of the « Sanctuaire du Renard blanc » (highlands_west.py
hw-sanctuaire, its platform on the sakura hills north of the road), out only at night
(21 h - 5 h, the island's clock) when the mist covers the shrine; the game shows it at
one of its few places, the island's day picking which (hub-rare-fox.ts rareFoxSpot).

Its places: on a ring round the shrine's platform (RING px from its point), in front of
it and on its sides (« au seuil du sanctuaire »: within FRONT degrees of the way its
path comes in, the hall's front), on dry, even ground off the roads, the paths, the
water and the circuits, clear of every prop (CLEAR px) and of each other (APART px),
each one facing the shrine (a little turned, TURN degrees at most). Not the two white
foxes on their pedestals (`highsite` 4, the shrine's own): this one is alive.

island.json's `rareFauna`: [{"species": "renard-blanc", "spots": [[x, y, turn], ...]}]
(map px, turn in degrees: a prop's, its front +y toward the shrine).

Les suivants (RARES, `rare_fauna_more`) : trois places chacun, cherchées de même dans
un anneau autour de leur lieu ; le yéti y plante son sapin, trop petit pour lui ; le
mouton nuage flotte au-dessus de troupeaux (`flock`). Leur vie : rare/rare-animals.ts.

Its random numbers: `np.random.default_rng(SEED + 8500)` (the candidates' order and the
turns). island1_map.py's export calls `rare_fauna` once every prop is laid (its
`props` are only read); check_island.py calls `check`.
"""

import math

import numpy as np

#: The notebook's species (carnet-catalog.ts) and the shrine it lives by
FOX_SPECIES = "renard-blanc"
SHRINE_SITE = "hw-sanctuaire"
#: The shrine's hall (highlands_west.py: `highsite`, its variant 1)
SHRINE_TYPE, SHRINE_BIT = "highsite", 1
#: Its places: so many, on a ring from the shrine's point (px)
COUNT = 3
RING = (82.0, 130.0)
#: ... within this many degrees of the shrine's front
FRONT = 100.0
#: ... this far from any prop, from each other, from a road's or a path's middle (px)
CLEAR = 14.0
APART = 48.0
PATH_CLEAR = 22.0
#: ... on ground this even: its height over the CLEAR circle within this (px)
EVEN = 6.0
#: ... facing the shrine, turned this much at most (degrees)
TURN = 25.0
#: The island's flags (island1_map.py A_*)
A_WATER, A_ROAD, A_BRIDGE = 0x10, 0x20, 0x40
A_LAVA = 0x80

#: Les autres animaux rares : leur lieu (px de carte), l'anneau de leurs places, le sol
#: libre autour (px), son dénivelé au plus dans ce cercle, l'écart entre deux places, la
#: distance aux chemins ; `tree` : l'échelle du sapin planté à chaque place
RARES = [
    {"species": "mouton-nuage", "flock": [(7950, 11263), (12810, 10566), (8570, 11191)]},
    {"species": "yeti-timide", "at": (16080, 2976), "ring": (70, 520), "clear": 30,
     "even": 16, "apart": 130, "path": 62, "tree": 62},
    {"species": "macareux-pirate", "at": (27570, 9828), "ring": (16, 150), "clear": 13,
     "even": 5, "apart": 40, "path": 30},
    {"species": "bebe-dinosaure", "at": (15743, 12065), "ring": (84, 150), "clear": 14,
     "even": 9, "apart": 60, "path": 40},
    # (le pigeon doré au milieu de la volée d'un banc)
    {"species": "pigeon-dore", "flock": [(3922, 12360), (4478, 12676), (2466, 13478)],
     "with": "pigeon", "within": 4},
    {"species": "dragon-bambou", "at": (2805, 6220), "ring": (40, 300), "clear": 9,
     "even": 9, "apart": 60, "path": 24},
    {"species": "cerf-spores", "at": (14681, 7342), "ring": (30, 460), "clear": 30,
     "even": 16, "apart": 130, "path": 50},
    {"species": "ours-moussu", "at": (9799, 7102), "ring": (260, 760), "clear": 24,
     "even": 12, "apart": 130, "path": 46},
    {"species": "mammouth-fantome", "at": (15400, 4370), "ring": (30, 420), "clear": 20,
     "even": 18, "apart": 120, "path": 44},
    # (au bord du vide, tournés vers lui)
    {"species": "phenix-cendre", "at": (24453, 4123), "ring": (40, 420), "clear": 13,
     "even": 9, "apart": 45, "path": 24, "edge": 50},
    {"species": "singe-musicien", "at": (27232, 20736), "ring": (20, 520), "clear": 12,
     "even": 9, "apart": 45, "path": 20, "edge": 50},
    # (un par village de pêcheurs)
    {"species": "bernard-kart", "ats": [(1883, 7009), (10654, 1780), (27107, 7009)],
     "ring": (50, 420), "clear": 17, "even": 9, "path": 30},
    # Des places choisies, dans l'eau ; la chute de la cascade, la seule
    {"species": "dragon-cascade", "fixed": [(27328, 19648, 90)]},
    {"species": "axolotl-lanterne", "wet": True,
     "fixed": [(10888, 17181, 180), (9229, 15851, 180), (11064, 16989, 180)]},
    # (au large d'un phare)
    {"species": "baleine-etoiles", "wet": True,
     "fixed": [(4062, 2107, 120), (24563, 1914, 230), (13561, 19949, 0)]},
    # (là où aucune carte ne marque d'îlot)
    {"species": "tortue-ile", "wet": True,
     "fixed": [(18800, 20800, 0), (1000, 20000, 270), (700, 14000, 270)]},
    # (le bout du mât cassé de chaque épave)
    {"species": "perroquet-fantome", "wet": True,
     "fixed": [(2509, 16082, 12), (4851, 18408, 78), (26239, 17745, 123)]},
]
#: Un troupeau : un mouton au moins à tant de px de sa place
FLOCK = 90.0
#: Au bord du vide : il tombe à moins de tant de px
EDGE = 64.0
#: Des plantes basses : rien à éviter
LOW = {"grass", "flowers", "tuft", "lichen", "pebbles"}


def _facing(dx, dy):
    """trails.py facing: the turn bringing a model's front (+y) toward (dx, dy)"""
    return math.degrees(math.atan2(-dx, -dy)) % 360


def _segments(paths):
    """The paths' segments (map px): an array of [x0, y0, x1, y1]"""
    segs = [np.hstack([np.asarray(p[:-1], float), np.asarray(p[1:], float)])
            for p in paths if len(p) > 1]
    return np.concatenate(segs) if segs else np.zeros((0, 4))


def _to_segments(x, y, segs):
    """The distance from (x, y) to the nearest segment (inf: none)"""
    if len(segs) == 0:
        return math.inf
    a, b = segs[:, :2], segs[:, 2:]
    ab = b - a
    t = np.clip(((x - a[:, 0]) * ab[:, 0] + (y - a[:, 1]) * ab[:, 1]) /
                np.maximum((ab ** 2).sum(1), 1e-9), 0, 1)
    px, py = a[:, 0] + ab[:, 0] * t, a[:, 1] + ab[:, 1] * t
    return float(np.min(np.hypot(px - x, py - y)))


def _shrine(props, prop_types, site):
    """The shrine's hall (its prop) nearest its site's point, None if not laid"""
    if SHRINE_TYPE not in prop_types:
        return None
    kind = prop_types.index(SHRINE_TYPE)
    halls = [p for p in props if p[0] == kind and len(p) > 5 and p[5] & SHRINE_BIT]
    if not halls:
        return None
    return min(halls, key=lambda p: math.hypot(p[1] - site[0], p[2] - site[1]))


def rare_fauna(h, attrs, props, prop_types, cell, paths, sites, seed):
    """The rare animals' places (island.json's `rareFauna`). `h` the ground's heights
    (px), `attrs` its flags, `props` every prop laid ([type, x, y, scale, turn, ...]),
    `paths` the roads' and the paths' lines (map px), `sites` the island's sites"""
    site = next((s for s in sites if s["id"] == SHRINE_SITE), None)
    if site is None:
        return []
    point = (float(site["x"]), float(site["y"]))
    hall = _shrine(props, prop_types, point)
    # (its front: +y of its turn, toward its path; none laid: south)
    turn = math.radians(hall[4]) if hall else 0.0
    front = (-math.sin(turn), math.cos(turn)) if hall else (0.0, 1.0)
    rows, cols = h.shape
    rng = np.random.default_rng(seed)
    near = np.asarray([[p[1], p[2]] for p in props
                       if abs(p[1] - point[0]) < RING[1] + 40 and
                       abs(p[2] - point[1]) < RING[1] + 40], float).reshape(-1, 2)
    segs = _segments(paths)
    candidates = []
    for radius in np.arange(RING[0], RING[1] + 1, 8.0):
        for k in range(48):
            a = k / 48 * 2 * math.pi
            dx, dy = math.cos(a), math.sin(a)
            if math.degrees(math.acos(max(-1.0, min(1.0, dx * front[0] + dy * front[1])))) \
                    > FRONT:
                continue
            candidates.append((point[0] + dx * radius, point[1] + dy * radius))
    order = rng.permutation(len(candidates))
    spots = []
    for index in order:
        x, y = candidates[index]
        j, i = int(round(y / cell)), int(round(x / cell))
        if not (2 <= j < rows - 2 and 2 <= i < cols - 2):
            continue
        around = attrs[j - 1:j + 2, i - 1:i + 2]
        if np.any(around & (A_WATER | A_ROAD | A_BRIDGE | A_LAVA)):
            continue
        r = int(math.ceil(CLEAR / cell))
        ground = h[j - r:j + r + 1, i - r:i + r + 1]
        if float(ground.max() - ground.min()) > EVEN:
            continue
        if len(near) and float(np.min(np.hypot(near[:, 0] - x, near[:, 1] - y))) < CLEAR:
            continue
        if _to_segments(x, y, segs) < PATH_CLEAR:
            continue
        if any(math.hypot(x - sx, y - sy) < APART for sx, sy, _ in spots):
            continue
        face = _facing(point[0] - x, point[1] - y) + rng.uniform(-TURN, TURN)
        spots.append([int(round(x)), int(round(y)), int(round(face)) % 360])
        if len(spots) == COUNT:
            break
    # (in a fixed order: along the ring, west to east)
    spots.sort(key=lambda s: (s[0], s[1]))
    print("rare fauna: %s, %d places by %s (%s)" % (
        FOX_SPECIES, len(spots), SHRINE_SITE,
        ", ".join("(%d, %d)" % (s[0], s[1]) for s in spots)))
    return [{"species": FOX_SPECIES, "spots": spots}] if spots else []


def _void(h, x, y, cell, drop):
    """Vers où le sol tombe d'autant de px, à moins de EDGE px (None : nulle part)"""
    here = h[int(round(y / cell)), int(round(x / cell))]
    best = None
    for k in range(24):
        dx, dy = math.cos(k / 24 * 2 * math.pi), math.sin(k / 24 * 2 * math.pi)
        j, i = int(round((y + dy * EDGE) / cell)), int(round((x + dx * EDGE) / cell))
        if 0 <= j < h.shape[0] and 0 <= i < h.shape[1]:
            fall = float(here - h[j, i])
            if fall > drop and (best is None or fall > best[0]):
                best = (fall, dx, dy)
    return best and best[1:]


def rare_fauna_more(h, attrs, props, prop_types, cell, paths, seed):
    """Les places des autres animaux rares (RARES) : (décors avec les sapins du yéti,
    entrées de `rareFauna`). Appelé une fois tous les décors posés : rien d'autre ne
    bouge"""
    rng = np.random.default_rng(seed)
    rows, cols = h.shape
    segs = _segments(paths)
    solid = np.asarray([[p[1], p[2]] for p in props if prop_types[p[0]] not in LOW],
                       float).reshape(-1, 2)
    out, trees = [], []
    for spec in RARES:
        if "flock" in spec:
            spots = [[x, y, int(rng.integers(0, 360))] for x, y in spec["flock"]]
            out.append({"species": spec["species"], "spots": spots})
            continue
        if "fixed" in spec:
            out.append({"species": spec["species"],
                        "spots": [list(s) for s in spec["fixed"]]})
            continue
        clear, spots = spec["clear"], []
        # (un lieu, ou un par place)
        homes = spec.get("ats", [spec.get("at")] * COUNT)
        px, py = homes[0]
        around = [(math.cos(k / 48 * 2 * math.pi) * r, math.sin(k / 48 * 2 * math.pi) * r)
                  for r in np.arange(spec["ring"][0], spec["ring"][1] + 1, 8.0)
                  for k in range(48)]
        candidates = [(hx + dx, hy + dy, n) for n, (hx, hy) in
                      enumerate(homes if "ats" in spec else homes[:1]) for dx, dy in around]
        taken = set()
        r = int(math.ceil(clear / cell))
        for index in rng.permutation(len(candidates)):
            x, y, home = candidates[index]
            if home in taken:
                continue
            px, py = homes[home]
            j, i = int(round(y / cell)), int(round(x / cell))
            if not (r < j < rows - r - 1 and r < i < cols - r - 1):
                continue
            box = np.s_[j - r:j + r + 1, i - r:i + r + 1]
            if np.any(attrs[box] & (A_WATER | A_ROAD | A_BRIDGE | A_LAVA)):
                continue
            if float(h[box].max() - h[box].min()) > spec["even"]:
                continue
            if float(np.min(np.hypot(solid[:, 0] - x, solid[:, 1] - y))) < clear + 1:
                continue
            if _to_segments(x, y, segs) < spec["path"]:
                continue
            if any(math.hypot(x - s[0], y - s[1]) < spec.get("apart", 0) for s in spots):
                continue
            face = _facing(px - x, py - y)
            if "edge" in spec:
                drop = _void(h, x, y, cell, spec["edge"])
                if drop is None:
                    continue
                face = _facing(*drop)
            if "ats" in spec:
                taken.add(home)
            spots.append([int(round(x)), int(round(y)), int(round(face)) % 360])
            if len(spots) == COUNT:
                break
        spots.sort()
        print("rare fauna: %s, %d places (%s)" % (
            spec["species"], len(spots),
            ", ".join("(%d, %d)" % (s[0], s[1]) for s in spots)))
        if "tree" in spec:
            trees += [[prop_types.index("snowpine"), x, y, spec["tree"], turn]
                      for x, y, turn in spots]
        if spots:
            out.append({"species": spec["species"], "spots": spots})
    return props + trees, out


def _check_more(rares, attrs, props, types, cell):
    """Les places des autres (RARES) : (problèmes, lignes du rapport)"""
    problems, lines = [], []
    rows, cols = np.asarray(attrs).shape
    herds = {"livestock": [p for p in props if types[p[0]] == "livestock" and
                           (p[5] if len(p) > 5 else 0) % 4 == 0],
             "pigeon": [p for p in props if types[p[0]] == "pigeon"]}
    solid = [p for p in props if types[p[0]] not in LOW]
    for spec in RARES:
        name = spec["species"]
        entry = next((r for r in rares if r.get("species") == name), {})
        spots = entry.get("spots", [])
        wanted = len(spec.get("fixed", range(COUNT)))
        if len(spots) != wanted:
            problems.append("%s: %d places, %d wanted" % (name, len(spots), wanted))
        for x, y, _ in spots:
            where = "%s at (%d, %d): " % (name, x, y)
            if "flock" in spec:
                herd = herds[spec.get("with", "livestock")]
                if not any(math.hypot(p[1] - x, p[2] - y) < spec.get("within", FLOCK)
                           for p in herd):
                    problems.append(where + "no flock under it")
                continue
            j = min(rows - 1, max(0, int(round(y / cell))))
            i = min(cols - 1, max(0, int(round(x / cell))))
            if "fixed" in spec:
                if spec.get("wet") and not int(attrs[j, i]) & A_WATER:
                    problems.append(where + "out of the water")
                continue
            if int(attrs[j, i]) & (A_WATER | A_ROAD | A_BRIDGE | A_LAVA):
                problems.append(where + "on a road, the water or the lava")
            d = min(math.hypot(x - ax, y - ay) for ax, ay in spec.get("ats", [spec.get("at")]))
            if not spec["ring"][0] - 1 <= d <= spec["ring"][1] + 1:
                problems.append(where + "%d px from its place" % d)
            near = [p for p in solid if math.hypot(p[1] - x, p[2] - y) < spec["clear"] - 1]
            own = [p for p in near if "tree" in spec and types[p[0]] == "snowpine" and
                   p[1] == x and p[2] == y]
            if len(near) > len(own):
                problems.append(where + "in a prop")
            if "tree" in spec and not own:
                problems.append(where + "no tree to hide behind")
        lines.append("%s: %d places" % (name, len(spots)))
    return problems, lines


def check(info, h, attrs, props):
    """An exported island's rare animals: (problems, report). The white fox has its
    places (COUNT), near its shrine, on dry ground off the roads, clear of the props"""
    problems, report = [], {}
    cell = info["cell"]
    rows, cols = np.asarray(attrs).shape
    rares = info.get("rareFauna", [])
    fox = next((r for r in rares if r.get("species") == FOX_SPECIES), None)
    site = next((s for s in info.get("sites", []) if s["id"] == SHRINE_SITE), None)
    if site is None:
        return problems, {"rare fauna": "no shrine"}
    if fox is None or len(fox.get("spots", [])) != COUNT:
        problems.append("the white fox: %d places, %d wanted" % (
            len((fox or {}).get("spots", [])), COUNT))
        return problems, report
    xy = np.asarray([[p[1], p[2]] for p in props], float).reshape(-1, 2)
    for x, y, _ in fox["spots"]:
        d = math.hypot(x - site["x"], y - site["y"])
        if not RING[0] - 1 <= d <= RING[1] + 1:
            problems.append("the white fox at (%d, %d): %d px from its shrine" % (x, y, d))
        j = min(rows - 1, max(0, int(round(y / cell))))
        i = min(cols - 1, max(0, int(round(x / cell))))
        if int(attrs[j, i]) & (A_WATER | A_ROAD | A_BRIDGE):
            problems.append("the white fox at (%d, %d): on a road or the water" % (x, y))
        if len(xy) and float(np.min(np.hypot(xy[:, 0] - x, xy[:, 1] - y))) < CLEAR - 1:
            problems.append("the white fox at (%d, %d): in a prop" % (x, y))
    more, lines = _check_more(rares, attrs, props, info["propTypes"], cell)
    problems += more
    report["rare fauna"] = "; ".join(["white fox: %d places (%s)" % (
        len(fox["spots"]), ", ".join("(%d, %d)" % (s[0], s[1]) for s in fox["spots"]))]
        + lines)
    return problems, report
