"""
The Plaine de Tharsis between its places (mars_ground.py's red ground, mars_base.py's
outpost and sights): found still rather empty on the ground between them, given a
Martian relief and its dust devils. No new place, no new site.

- mesas and buttes: red flat-topped hills standing alone on the plain, their noisy
  outline, a steep cliff round their top (the red canyon's colour bands by height and
  its strata on the steep facets, hub-ground.ts: striped flanks, nothing new in the
  ground's shader), a talus apron easing out at their foot (raised in the heights:
  the ground's own, no prop); the mesas wide, the buttes narrower and taller;
- at their foot the scree fallen off their cliffs (`rock`, `boulder`, `pebbles` in the
  dusty rust, hue 5: mars_base.py MARS) in one or two fans down the talus, and fairy
  chimneys (`hoodoo`, their caprocks overhanging their necks: the mushroom rocks) in
  a cluster;
- small fresh impact craters (mars_base.py's dig: a bowl, its rim raised), their
  ejecta's rocks and pebbles thrown round the rim;
- dust devils (`dustdevil`, the only new type: hub-props.ts dustDevilMaterial): red
  twisting columns of dust, translucent, turning, swaying and wandering slowly round
  a loop of their own (an ellipse round their prop, fixed here: DEVIL_LOOP, the same
  in the engine), now and then falling away and rising again; no obstacle. Each
  loop is checked here whole: on the red ground, off the water, the roads, the
  pieces, the mesas, the ground along it even with its centre's (their foot neither
  floating nor buried).

All off the roads, the trail to the lookout (mars_base.py TRAIL), the water and the
sea, the places' pieces and the other craters, on the red ground only; the natural
props in their way taken away (the mesas raised over them), never anything built.

Its random numbers: `np.random.default_rng(SEED + 6600 + n)` (n: 0 the mesas, 1 the
craters, 2 their scree, chimneys and ejecta, 3 the dust devils).

island1_map.py's place_props calls `place_mars_relief` right after mars_base.py's
`place_mars_base` (last: nothing else moved); check_island.py calls `check`.
"""

import math

import numpy as np
from scipy import ndimage

from mars_base import (CRATER, DRAWN, MARS, NATURAL, PLACES, _dig, _trail_distance,
                       pieces)
from mars_ground import red_ground

DEVIL = "dustdevil"
#: The mesas and buttes: kind -> (how many, top radius px (from, to), height px (from,
#: to), the outline's elongation (from, to)); their top's outline wobbles by this
#: share of its radius (a few lobes)
HILLS = {"mesa": (2, (95, 140), (34, 46), (1.2, 1.6)),
         "butte": (4, (46, 70), (42, 58), (1.0, 1.25))}
WOBBLE = 0.2
#: Their flank: the cliff's width (px) from the top's edge down to its talus, its
#: foot's height (a share of the hill's), the talus' width (a share of the height)
CLIFF = 22.0
CLIFF_FOOT = 0.32
TALUS = 2.4
#: Their ground kept as raised (never rounded off: soft_steps.py) down to this share
#: of their talus
KEEP_TALUS = 0.6
#: Kept this far (px beyond their reach) off the roads, the trail, the water, the sea,
#: anything built, the places' sites, the craters, each other
HILL_CLEAR = {"road": 90.0, "trail": 80.0, "water": 60.0, "sea": 140.0, "built": 60.0,
              "site": 200.0, "crater": 50.0, "hill": 140.0}
#: The ground under one (its reach): this uneven at most (px, its 90 % range)
HILL_UNEVEN = 30.0
#: The small fresh craters: how many, their radius (px), depth (a share of the
#: radius); kept this far off (px beyond their rim)
CRATERS = (5, (36, 62), (0.16, 0.22))
CRATER_CLEAR = {"road": 70.0, "trail": 60.0, "water": 60.0, "sea": 160.0,
                "built": 60.0, "site": 220.0, "crater": 70.0, "hill": 60.0}
#: The scree at a hill's foot: per hill (rocks, boulders, pebbles) in 1..2 fans this
#: wide (degrees), their scales (%)
SCREE = {"rock": ((6, 10), (50, 110)), "boulder": ((1, 3), (55, 85)),
         "pebbles": ((2, 4), (60, 100))}
SCREE_FAN = 70.0
#: The fairy chimneys at a hill's foot: per hill, 2..4 within this many px, scales,
#: hues (hub-props.ts PROP_TINTS' hoodoo)
CHIMNEYS = ((2, 5), 46.0, (70, 125), (0, 1, 2))
#: The ejecta round a crater's rim: rocks and pebbles, how many, scales
EJECTA = {"rock": ((2, 4), (40, 75)), "pebbles": ((2, 3), (50, 85))}
#: Px between two decor props
DECOR_APART = 18.0

#: The dust devils: how many, their scales (%), apart (px); their loop's half axes
#: (model units at scale 100, the engine's DUST_DEVIL.loop: KEEP IN STEP), the points
#: it is checked at; the ground along it within this of its centre's (px: below,
#: above; the column's foot reaches DUST_DEVIL.foot below its prop); kept this far off
#: the roads, the water, the sea, anything built, a hill's reach (px)
DEVILS = (6, (85, 120), 700.0)
DEVIL_LOOP = (60.0, 34.0)
DEVIL_POINTS = 32
DEVIL_GROUND = (-6.0, 8.0)
DEVIL_CLEAR = {"road": 24.0, "water": 50.0, "sea": 90.0, "built": 50.0, "hill": 30.0}

#: The island's flags (island1_map.py A_*)
A_WATER, A_ROAD, A_BRIDGE = 0x10, 0x20, 0x40


def _frame(turn):
    a = math.radians(turn)
    return (math.cos(a), -math.sin(a)), (-math.sin(a), -math.cos(a))


def devil_loop(x, y, turn, scale, n=DEVIL_POINTS):
    """A dust devil's loop on the map: its n points (px), the ellipse its column's
    foot goes round (the engine's: model x = A cos, model y = B sin, at its scale)"""
    side, front = _frame(turn)
    k = DRAWN * scale / 100.0
    a, b = DEVIL_LOOP
    out = []
    for t in np.linspace(0, 2 * math.pi, n, endpoint=False):
        u, v = a * math.cos(t) * k, b * math.sin(t) * k
        out.append((x + side[0] * u + front[0] * v, y + side[1] * u + front[1] * v))
    return out


def _hill_reach(hill):
    """px from a hill's centre to its talus' foot, at most"""
    return hill["r"] * hill["e"] * (1 + WOBBLE) + CLIFF + TALUS * hill["h"]


def _hill_lift(hill, xs, ys):
    """A hill's height over its level (px) at the points (arrays), and the share of
    its talus' reach they stand at (0 on its top's edge, 1 at its foot)"""
    cx, cy, r, e, a = hill["x"], hill["y"], hill["r"], hill["e"], hill["a"]
    dx, dy = xs - cx, ys - cy
    ca, sa = math.cos(a), math.sin(a)
    u, v = dx * ca + dy * sa, -dx * sa + dy * ca
    theta = np.arctan2(v, u)
    # (its outline: an ellipse, a few lobes wobbling it)
    edge = r * (1 + WOBBLE * sum(w * np.cos(k * theta + p)
                                 for k, w, p in hill["lobes"]))
    edge = edge * e / np.sqrt((e * np.sin(theta)) ** 2 + np.cos(theta) ** 2)
    dist = np.hypot(u, v)
    out = dist - edge
    height = hill["h"]
    talus = TALUS * height
    top = height + 0.6 * np.cos(dist * 0.05 + hill["lobes"][0][2])
    # (the cliff: steep, its top's shoulder rounded a little; the talus concave)
    c = np.clip(out / CLIFF, 0, 1)
    cliff = height - (height * (1 - CLIFF_FOOT)) * (c * c * (3 - 2 * c) * 0.25 + c * 0.75)
    s = np.clip((out - CLIFF) / talus, 0, 1)
    apron = height * CLIFF_FOOT * (1 - s) ** 2
    lift = np.where(out <= 0, top, np.where(out <= CLIFF, cliff, apron))
    return lift, np.clip((out - CLIFF) / talus, 0, 1), out


def _clearances(fin, cell):
    """px off the roads, the water, the sea (maps)"""
    water = fin["water"] | fin["lava"]
    return {"road": fin["road_dist"] * cell,
            "water": ndimage.distance_transform_edt(~water) * cell,
            "sea": ndimage.distance_transform_edt(~fin["sea"]) * cell}


def place_mars_relief(fin, names, props, prop_types, cell, seed):
    """The props with the hills' scree and chimneys, the craters' ejecta and the dust
    devils added (the natural props in the hills' and the craters' way taken away);
    the hills raised and the craters dug (fin["h"] changed)"""
    if DEVIL not in prop_types or "redcanyon" not in names:
        return props
    h = fin["h"]
    rows, cols = h.shape
    red = red_ground(fin["biome"], names, cell)
    hard = fin["water"] | fin["lava"] | fin["road"] | fin["bridge"] | fin["circuit"]
    clear = _clearances(fin, cell)
    natural = {prop_types.index(t) for t in NATURAL + ("hoodoo",) if t in prop_types}
    zone = [p for p in props if 2000 <= p[1] <= 9400 and 14600 <= p[2] <= 19400]
    built = np.array([(p[1], p[2]) for p in zone if p[0] not in natural] +
                     [(q[1], q[2]) for q in pieces(prop_types)], float)
    sites = np.array([place["at"] for place in PLACES], float)
    craters = list(fin.get("mars_craters", [CRATER[:3]]))
    red_far = ndimage.distance_transform_edt(red) * cell

    def at(x, y):
        return (min(rows - 1, max(0, int(round(y / cell)))),
                min(cols - 1, max(0, int(round(x / cell)))))

    def clear_of(x, y, reach, rule, hills):
        """(x, y) and its reach clear by the rule's px"""
        j, i = at(x, y)
        if not red[j, i] or red_far[j, i] < reach + 40:
            return False
        for key in ("road", "water", "sea"):
            if clear[key][j, i] < reach + rule[key]:
                return False
        if "trail" in rule and _trail_distance(x, y) < reach + rule["trail"]:
            return False
        if len(built) and np.min(np.hypot(built[:, 0] - x, built[:, 1] - y)) < \
                reach + rule["built"]:
            return False
        if "site" in rule and np.min(np.hypot(sites[:, 0] - x, sites[:, 1] - y)) < \
                reach + rule["site"]:
            return False
        if "crater" in rule and any(math.hypot(x - a, y - b) < reach + c + rule["crater"]
                                    for a, b, c in craters):
            return False
        return not any(math.hypot(x - q["x"], y - q["y"]) < reach + _hill_reach(q) +
                       rule["hill"] for q in hills)

    # --- The mesas and buttes, then raised (each on its own level: the ground round
    # its foot's median)
    rng = np.random.default_rng(seed)
    js, is_ = np.nonzero(red[::4, ::4])
    hills = []
    for kind, (n, radii, heights, stretch) in HILLS.items():
        done = 0
        for k in rng.permutation(len(js)):
            if done >= n:
                break
            hill = {"kind": kind, "x": float(is_[k] * 4 * cell + rng.uniform(-30, 30)),
                    "y": float(js[k] * 4 * cell + rng.uniform(-30, 30)),
                    "r": float(rng.uniform(*radii)), "h": float(rng.uniform(*heights)),
                    "e": float(rng.uniform(*stretch)), "a": float(rng.uniform(0, math.pi)),
                    "lobes": [(m, float(rng.uniform(0.3, 1.0)) / 2,
                               float(rng.uniform(0, 2 * math.pi))) for m in (2, 3, 5)]}
            reach = _hill_reach(hill)
            if not clear_of(hill["x"], hill["y"], reach, HILL_CLEAR, hills):
                continue
            box = _box(hill["x"], hill["y"], reach, rows, cols, cell)
            jj, ii = np.mgrid[box]
            disk = np.hypot(ii * cell - hill["x"], jj * cell - hill["y"]) <= reach
            if hard[box][disk].any() or not red[box][disk].all():
                continue
            ground = h[box][disk]
            lo, hi = np.percentile(ground, [5, 95])
            if hi - lo > HILL_UNEVEN:
                continue
            hills.append(hill)
            done += 1
    for hill in hills:
        reach = _hill_reach(hill)
        box = _box(hill["x"], hill["y"], reach, rows, cols, cell)
        jj, ii = np.mgrid[box]
        lift, share, out = _hill_lift(hill, ii * cell + 0.0, jj * cell + 0.0)
        ring = (out > CLIFF + TALUS * hill["h"] * 0.9) & (out < CLIFF + TALUS * hill["h"] * 1.3)
        level = float(np.median(h[box][ring])) if ring.any() else float(np.median(h[box]))
        hill["level"] = level
        # (its top and cliff over its level; its talus eased from its level at the
        # cliff's foot to the ground's own at its foot: no step anywhere)
        patch = h[box]
        raised = np.where(out <= CLIFF, level + lift,
                          level + (patch - level) * share + lift)
        h[box] = np.where(hard[box], patch, np.maximum(patch, raised))
        # (its cliffs kept as raised: the steps' rounding, soft_steps.py, would melt
        # them into a hump; fin["keep"], as the tunnels' cuts)
        kept_ground = np.zeros((rows, cols), bool)
        kept_ground[box] = (out < CLIFF + TALUS * hill["h"] * KEEP_TALUS) & ~hard[box]
        fin["keep"] = fin["keep"] | kept_ground if "keep" in fin else kept_ground
    # --- The small fresh craters (their own random numbers)
    rng = np.random.default_rng(seed + 1)
    count, radii, depths = CRATERS
    fresh = []
    for k in rng.permutation(len(js)):
        if len(fresh) >= count:
            break
        x = float(is_[k] * 4 * cell + rng.uniform(-30, 30))
        y = float(js[k] * 4 * cell + rng.uniform(-30, 30))
        r = float(rng.uniform(*radii))
        d = float(rng.uniform(*depths))
        if not clear_of(x, y, r * 1.6, CRATER_CLEAR, hills):
            continue
        box = _box(x, y, r * 1.6, rows, cols, cell)
        jj, ii = np.mgrid[box]
        disk = np.hypot(ii * cell - x, jj * cell - y) <= r * 1.6
        lo, hi = np.percentile(h[box][disk], [5, 95])
        if hi - lo > 14:
            continue
        _dig(h, cell, x, y, r, r * d, hard)
        craters.append((x, y, r))
        fresh.append((x, y, r))
    # --- The natural props in their way taken away (on a hill's cliff or top, in a
    # fresh crater's bowl and on its rim)
    def in_way(p):
        if p[0] not in natural:
            return False
        for hill in hills:
            if abs(p[1] - hill["x"]) + abs(p[2] - hill["y"]) > 2 * _hill_reach(hill):
                continue
            _, share, out = _hill_lift(hill, np.array([p[1]], float),
                                       np.array([p[2]], float))
            if out[0] < CLIFF + 10:
                return True
        return any(math.hypot(p[1] - x, p[2] - y) < r * 1.25 for x, y, r in fresh)

    gone = {id(p) for p in zone if in_way(p)}
    kept = [p for p in props if id(p) not in gone]
    # --- The scree, the chimneys, the ejecta (their own random numbers)
    rng = np.random.default_rng(seed + 2)
    decor = []
    spots = [(p[1], p[2]) for p in kept if 2000 <= p[1] <= 9400 and 14600 <= p[2] <= 19400]

    def add(kind, x, y, scale, hue):
        j, i = at(x, y)
        if not red[j, i] or hard[j, i] or clear["road"][j, i] < 60 or \
                clear["water"][j, i] < 30 or _trail_distance(x, y) < 50:
            return False
        if spots and np.min(np.hypot(*(np.asarray(spots) - (x, y)).T)) < DECOR_APART:
            return False
        if len(built) and np.min(np.hypot(built[:, 0] - x, built[:, 1] - y)) < 50:
            return False
        spots.append((x, y))
        decor.append([prop_types.index(kind), int(round(x)), int(round(y)), int(scale),
                      int(rng.integers(0, 360)), int(hue)])
        return True

    for hill in hills:
        # (the fans: down the talus from the cliff's foot, one or two directions)
        fans = rng.uniform(0, 2 * math.pi, int(rng.integers(1, 3)))
        for kind, (many, scales) in SCREE.items():
            for _ in range(int(rng.integers(many[0], many[1] + 1))):
                for _try in range(12):
                    t = rng.choice(fans) + math.radians(rng.uniform(-1, 1) * SCREE_FAN / 2)
                    x, y = _foot_point(hill, t, rng.uniform(0.05, 0.75 if kind != "boulder"
                                                            else 0.5))
                    if add(kind, x, y, rng.uniform(*scales), MARS):
                        break
        many, near, scales, hues = CHIMNEYS
        t0 = rng.choice(fans) + math.pi * rng.uniform(0.5, 1.5)
        cx, cy = _foot_point(hill, t0, 0.9)
        for _ in range(int(rng.integers(many[0], many[1] + 1))):
            for _try in range(12):
                x, y = cx + rng.uniform(-1, 1) * near, cy + rng.uniform(-1, 1) * near
                _, share, out = _hill_lift(hill, np.array([x]), np.array([y]))
                if out[0] < CLIFF + TALUS * hill["h"] * 0.5:
                    continue
                if add("hoodoo", x, y, rng.uniform(*scales), rng.choice(hues)):
                    break
    for x, y, r in fresh:
        for kind, (many, scales) in EJECTA.items():
            for _ in range(int(rng.integers(many[0], many[1] + 1))):
                for _try in range(12):
                    t = rng.uniform(0, 2 * math.pi)
                    d = r * rng.uniform(1.0, 1.6)
                    if add(kind, x + math.cos(t) * d, y + math.sin(t) * d,
                           rng.uniform(*scales), MARS):
                        break
    # --- The dust devils (their own random numbers): their loops checked whole
    rng = np.random.default_rng(seed + 3)
    devils = []
    many, scales, apart = DEVILS
    order = rng.permutation(len(js))
    for k in order:
        if len(devils) >= many:
            break
        x = float(is_[k] * 4 * cell + rng.uniform(-30, 30))
        y = float(js[k] * 4 * cell + rng.uniform(-30, 30))
        scale = int(rng.uniform(*scales))
        turn = int(rng.integers(0, 360))
        if any(math.hypot(x - a, y - b) < apart for a, b, *_ in devils):
            continue
        if _devil_ok(x, y, turn, scale, h, red, hard, clear, built, hills, cell):
            devils.append((x, y, turn, scale))
    for x, y, turn, scale in devils:
        decor.append([prop_types.index(DEVIL), int(round(x)), int(round(y)), scale,
                      turn, 0])
    fin["mars_hills"] = hills
    print("mars relief: %d mesas and buttes (%s), %d fresh craters, %d scree and "
          "chimney props, %d dust devils, %d props taken away" % (
              len(hills), ", ".join("%s (%d, %d) %d px high" % (
                  q["kind"], q["x"], q["y"], q["h"]) for q in hills), len(fresh),
              len(decor) - len(devils), len(devils), len(gone)))
    return kept + decor


def _box(x, y, reach, rows, cols, cell):
    return (slice(max(0, int((y - reach) // cell)), min(rows, int((y + reach) // cell) + 2)),
            slice(max(0, int((x - reach) // cell)), min(cols, int((x + reach) // cell) + 2)))


def _foot_point(hill, t, share):
    """A point at the angle t round a hill, `share` of the way down its talus (from the
    cliff's foot): found along the ray (its outline is noisy)"""
    for d in np.arange(0, _hill_reach(hill) + 20, 4.0):
        x, y = hill["x"] + math.cos(t) * d, hill["y"] + math.sin(t) * d
        _, s, out = _hill_lift(hill, np.array([x]), np.array([y]))
        if out[0] >= CLIFF + TALUS * hill["h"] * share:
            return x, y
    return hill["x"] + math.cos(t) * _hill_reach(hill), \
        hill["y"] + math.sin(t) * _hill_reach(hill)


def _devil_ok(x, y, turn, scale, h, red, hard, clear, built, hills, cell):
    """A dust devil's whole loop on the red ground, off the water, the roads, the
    pieces, the hills, the ground along it even with its centre's"""
    rows, cols = h.shape

    def ground(px, py):
        j = min(rows - 1, max(0, int(round(py / cell))))
        i = min(cols - 1, max(0, int(round(px / cell))))
        return j, i

    j, i = ground(x, y)
    base = float(h[j, i])
    for px, py in [(x, y)] + devil_loop(x, y, turn, scale):
        j, i = ground(px, py)
        if not red[j, i] or hard[j, i]:
            return False
        for key in ("road", "water", "sea"):
            if clear[key][j, i] < DEVIL_CLEAR[key]:
                return False
        dh = float(h[j, i]) - base
        if not DEVIL_GROUND[0] <= dh <= DEVIL_GROUND[1]:
            return False
        if len(built) and np.min(np.hypot(built[:, 0] - px, built[:, 1] - py)) < \
                DEVIL_CLEAR["built"]:
            return False
        if any(math.hypot(px - q["x"], py - q["y"]) < _hill_reach(q) + DEVIL_CLEAR["hill"]
               for q in hills):
            return False
    return True


def check(info, h, attrs, biomes, props):
    """An exported island's Tharsis relief: (problems, report). The dust devils there,
    each loop whole on the red ground, off the water and the roads"""
    cell = info["cell"]
    types = info["propTypes"]
    names = [b["id"] for b in info["biomes"]]
    problems, report = [], {}
    if DEVIL not in types:
        return ["Tharsis: no %s among the island's prop types" % DEVIL], report
    attrs = np.asarray(attrs)
    biomes = np.asarray(biomes)
    rows, cols = attrs.shape
    red = names.index("redcanyon") if "redcanyon" in names else -1
    devils = [p for p in props if p[0] == types.index(DEVIL)]
    for p in devils:
        for px, py in devil_loop(p[1], p[2], p[4], p[3]):
            j = min(rows - 1, max(0, int(round(py / cell))))
            i = min(cols - 1, max(0, int(round(px / cell))))
            if int(attrs[j, i]) & (A_WATER | A_ROAD | A_BRIDGE):
                problems.append("dust devil at (%d, %d): its loop on a road or the "
                                "water at (%d, %d)" % (p[1], p[2], px, py))
                break
            if int(biomes[j, i]) != red:
                problems.append("dust devil at (%d, %d): its loop off the red ground "
                                "at (%d, %d)" % (p[1], p[2], px, py))
                break
    if not 4 <= len(devils) <= 8:
        problems.append("Tharsis: %d dust devils (4 to 8 wanted)" % len(devils))
    report["tharsis"] = "Tharsis: %d dust devils (%s)" % (
        len(devils), ", ".join("(%d, %d)" % (p[1], p[2]) for p in devils))
    return problems, report
