"""
The island's talking characters (PNJ): a speech bubble over their head when the kart
comes near (the engine's hub-talk.ts and the hub page's hub-talk component), nothing to
press, no choice. Each is exported in island.json's `npcs`: its id, its name, its foot
(map px), its head's height over the ground (px, the bubble's anchor), the point the
kart is put on to look at it (`view`: hubDebug.npc), its lines (French, shown in turn,
one each time the kart comes near).

- « Vieux Brumaire » (`villager`, one prop at SCALE: hub-props.ts villager; a straw
  hat, a white beard, a blue tunic, a staff; island.ts SOLID_PROPS): an old villager
  by the street of the sakura hills' hidden village (Dédale Ninja's former site,
  ninja_village.py), the spur road down between its training yard and its koi pond.
  He stands off the street's edge, at the clearest spot nearest TARGET (no road, no
  water, no lava, nothing standing within CLEAR px, the ground level enough), turned
  toward the street (a few degrees at random: `np.random.default_rng(SEED + 8700)`);
  the small things under his feet (flowers, grass...) are taken away. Nothing if no
  spot is found (a warning).
- « Boulon », Lava Works' foreman robot, already laid by lava_floor.py (`lavaprop`
  16 at FOREMAN_AT, at world_scale.py's size): only his bubble here.

island1_map.py's export calls place_npcs last of the props (after the bosses'
arenas): nothing else moves. check_island.py runs `check`.
"""

import math

import numpy as np

from lava_floor import FOREMAN, FOREMAN_AT, FOREMAN_FACES
from world_scale import scaled

#: Brumaire: the point he is laid nearest (map px: the village's street, a third of the
#: way down from the crossroads), the road's centreline found within ROAD_REACH px
TARGET = (6110, 3770)
ROAD_REACH = 160
#: The candidates: along the street within ALONG px of the point nearest TARGET, every
#: STEP px, at these distances from its centreline (px; the road's half 26)
ALONG = 220
STEP = 8
OFFSETS = (44, 52, 62)
#: Nothing standing within CLEAR px of his feet (the small things are taken away within
#: SMALL_CLEAR px); no road, water nor lava within DRY px; the ground within LEVEL px
#: over his footprint (FOOT px round)
CLEAR = 22
SMALL_CLEAR = 14
DRY = 10
LEVEL = 4
FOOT = 8
#: The small things on the ground he may stand on
SMALL = {"grass", "flowers", "pebbles", "deadwood", "butterflies", "fern", "bush",
         "mushroom", "reeds"}
#: His scale (%, the model's units 1.5 px at 100) and his model's top (model units:
#: the hat's tip, hub-props.ts VILLAGER.top): an adult as the villages' (~7 px to his
#: hat's tip: village-folk.ts ADULT, 0.74 px a unit)
SCALE = 49
VILLAGER_TOP = 9.6
#: The kart put this far from him along the street to look at him (hubDebug.npc), on
#: the crossroads' side (VIEW_SIDE: the point it comes from)
VIEW_ALONG = 48
VIEW_SIDE = (5985, 3640)
#: Boulon's top (the foreman's hard hat, model units at scale 100) and the kart's view
#: point (px toward FOREMAN_FACES)
FOREMAN_TOP = 15
FOREMAN_VIEW = 120
#: The prop's model units to map px at scale 100 (island.ts HUB_PROP_SCALE)
UNIT = 1.5

#: The characters and their lines (the engine shows them in turn)
BRUMAIRE = {"id": "brumaire", "name": "Vieux Brumaire",
            "lines": ["Je crois que ça va être brumeux cette nuit…"]}
#: Les personnages posés en `villager` (les autres : Boulon, un `lavaprop`) : Brumaire,
#: le mentor du prélude (prelude_island.py)
VILLAGERS = ("brumaire", "mentor")
BOULON = {"id": "boulon", "name": "Boulon",
          "lines": ["Attention, la lave monte toutes les vingt secondes !"]}


def facing(dx, dy):
    """The turn (degrees) bringing a model's front (+y) toward map direction (dx, dy)
    (island1_map.py facing)"""
    return math.degrees(math.atan2(-dx, -dy)) % 360


def _dense(road, step=4.0):
    """A polyline resampled every `step` px (its points, their distance along it)"""
    pts = [np.asarray(road[0], float)]
    for a, b in zip(road[:-1], road[1:]):
        a, b = np.asarray(a, float), np.asarray(b, float)
        n = max(1, int(math.ceil(np.hypot(*(b - a)) / step)))
        for k in range(1, n + 1):
            pts.append(a + (b - a) * k / n)
    pts = np.array(pts)
    along = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(pts, axis=0).T))])
    return pts, along


def _nearest_road(roads, x, y):
    """The road (densified) passing nearest (x, y): (points, along, index), or None"""
    best = None
    for r in roads:
        if len(r) < 2:
            continue
        pts, along = _dense(r)
        d = np.hypot(pts[:, 0] - x, pts[:, 1] - y)
        k = int(d.argmin())
        if best is None or d[k] < best[0]:
            best = (float(d[k]), pts, along, k)
    if best is None or best[0] > ROAD_REACH:
        return None
    return best[1:]


def _window(grid, cell, x, y, r):
    rows, cols = grid.shape
    j, i = int(round(y / cell)), int(round(x / cell))
    n = int(math.ceil(r / cell))
    return grid[max(0, j - n):min(rows, j + n + 1), max(0, i - n):min(cols, i + n + 1)]


def _spot_ok(h, attrs, cell, x, y, standing):
    """Brumaire may stand at (x, y): dry, off the roads, level, nothing standing near"""
    rows, cols = attrs.shape
    if not (0 <= x < (cols - 1) * cell and 0 <= y < (rows - 1) * cell):
        return False
    if (_window(attrs, cell, x, y, DRY) & 0xF0).any():
        return False
    ground = _window(h, cell, x, y, FOOT)
    if float(ground.max() - ground.min()) > LEVEL:
        return False
    if len(standing) and (np.hypot(standing[:, 0] - x, standing[:, 1] - y) < CLEAR).any():
        return False
    return True


def place_npcs(props, prop_types, h, attrs, roads, cell, seed):
    """The props with Brumaire added (the small things under him taken away) and the
    talking characters' list (island.json's `npcs`)"""
    attrs = np.asarray(attrs)
    npcs = []
    found = _nearest_road(roads, *TARGET)
    spot = None
    if found is not None:
        pts, along, k0 = found
        standing = np.array([[p[1], p[2]] for p in props
                             if prop_types[p[0]] not in SMALL and
                             abs(p[1] - TARGET[0]) < ALONG + 200 and
                             abs(p[2] - TARGET[1]) < ALONG + 200], float).reshape(-1, 2)
        best = None
        for k in range(len(pts)):
            if abs(along[k] - along[k0]) > ALONG or (k - k0) % (STEP // 4):
                continue
            a, b = pts[max(0, k - 2)], pts[min(len(pts) - 1, k + 2)]
            ux, uy = (b - a) / max(1e-6, float(np.hypot(*(b - a))))
            for off in OFFSETS:
                for side in (-1, 1):
                    x, y = pts[k][0] - uy * off * side, pts[k][1] + ux * off * side
                    if not _spot_ok(h, attrs, cell, x, y, standing):
                        continue
                    d = math.hypot(x - TARGET[0], y - TARGET[1]) + off
                    if best is None or d < best[0]:
                        best = (d, x, y, k)
        spot = best
    if spot is None:
        print("npcs: WARNING no spot for Brumaire near (%d, %d)" % TARGET)
    else:
        _, x, y, k = spot
        rng = np.random.default_rng(seed)
        road = pts[k]
        rot = int(round(facing(road[0] - x, road[1] - y) + rng.uniform(-8, 8))) % 360
        x, y = int(round(x)), int(round(y))
        kept = [p for p in props
                if not (prop_types[p[0]] in SMALL and
                        math.hypot(p[1] - x, p[2] - y) < SMALL_CLEAR)]
        print("npcs: Brumaire at (%d, %d) by the street, turned %d°, %d small props "
              "taken away" % (x, y, rot, len(props) - len(kept)))
        props = kept + [[prop_types.index("villager"), x, y, SCALE, rot]]
        # (the kart's view point: up the street toward the crossroads)
        ends = [kk for kk in (k - int(VIEW_ALONG / 4), k + int(VIEW_ALONG / 4))
                if 0 <= kk < len(pts)]
        vk = min(ends, key=lambda kk: math.hypot(pts[kk][0] - VIEW_SIDE[0],
                                                pts[kk][1] - VIEW_SIDE[1]))
        npcs.append({**BRUMAIRE, "x": x, "y": y,
                     "head": round(VILLAGER_TOP * UNIT * SCALE / 100, 1),
                     "view": [int(round(pts[vk][0])), int(round(pts[vk][1]))]})
    # Boulon at his tunnel's mouth (lava_floor.py)
    fx, fy = FOREMAN_AT
    dx, dy = FOREMAN_FACES[0] - fx, FOREMAN_FACES[1] - fy
    n = math.hypot(dx, dy)
    npcs.append({**BOULON, "x": fx, "y": fy, "head": round(FOREMAN_TOP * UNIT * scaled("lavaprop", FOREMAN, 100) / 100, 1),
                 "view": [int(round(fx + dx / n * FOREMAN_VIEW)),
                          int(round(fy + dy / n * FOREMAN_VIEW))]})
    return props, npcs


def check(info, h, attrs, props):
    """An exported island's talking characters: (problems, report). Each with its
    name, a line, its prop at its foot; off the roads, the water and the lava; its
    view point on dry ground"""
    problems, report = [], {}
    types = info["propTypes"]
    cell = info["cell"]
    attrs = np.asarray(attrs)
    npcs = info.get("npcs", [])
    ids = [n.get("id") for n in npcs]
    for want in (BRUMAIRE["id"], BOULON["id"]):
        if want not in ids:
            problems.append("npcs: %s missing" % want)
    for n in npcs:
        x, y = n["x"], n["y"]
        if not n.get("name") or not n.get("lines") or not all(n["lines"]):
            problems.append("npcs: %s without a name or a line" % n["id"])
        if any(len(line) > 90 for line in n.get("lines", [])):
            problems.append("npcs: %s's line too long for its bubble" % n["id"])
        if not 3 <= n.get("head", 0) <= 60:
            problems.append("npcs: %s's head at %s px" % (n["id"], n.get("head")))
        kind = "villager" if n["id"] in VILLAGERS else "lavaprop"
        here = [p for p in props if types[p[0]] == kind and
                math.hypot(p[1] - x, p[2] - y) < 2]
        if not here:
            problems.append("npcs: no %s prop at %s's foot (%d, %d)" % (kind, n["id"], x, y))
        bits = int(_window(attrs, cell, x, y, 4).max()) if kind == "villager" else 0
        if bits & 0xF0:
            problems.append("npcs: %s on a road, the water or the lava (%d, %d)" % (
                n["id"], x, y))
        vx, vy = n["view"]
        if int(_window(attrs, cell, vx, vy, 4).max()) & 0x90:
            problems.append("npcs: %s's view point in the water or the lava" % n["id"])
    villagers = sum(1 for p in props if types[p[0]] == "villager")
    wanted = sum(1 for n in npcs if n["id"] in VILLAGERS)
    if villagers != wanted:
        problems.append("npcs: %d villagers laid (%d wanted)" % (villagers, wanted))
    report["npcs"] = ", ".join("%s (%d, %d)" % (n["id"], n["x"], n["y"]) for n in npcs)
    return problems, report
