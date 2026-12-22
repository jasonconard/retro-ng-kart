"""
The races held indoors, made buildings on the island: at each of their sites a large
low-poly building of its own, its door facing the road, the race's arch (hub-markers.ts)
standing over the road in front of it:

- robot-factory (Usine de robots): a factory hall, sawtooth sheds, chimneys, a giant
  industrial robot arm on its roof (its circuit runs through halls of girders and
  pillars);
- toxic-lab (Labo Toxique): a concrete lab, glowing green tanks, danger signs, pipes
  (its circuit: dark green corridors under the lab's lamps, poison pools);
- orbital-station (Station orbitale): the launch base the station is reached from, a
  domed control building, a dish antenna, a rocket on its pad by its gantry (the
  circuit itself is in orbit);
- gala (Soirée de Gala): a grand hotel, a portico of columns, a red carpet out to the
  road, searchlights sweeping the sky at night (its circuit: the palace's party).

The races out of doors have no building here: ninja-maze (pagodas among the cherry
trees) keeps its arch only (illusions, a mountain road under the moon, is no longer on
the island: a race of the menu's alone); lava-works
has its valley of forges dressed round its arch (forge_valley.py); the arenas laid so
far are stamped from their own maps (circuits.py).

island1_map.py's place_props calls place_race_buildings right after the city's and the
village's buildings: no random numbers (each building where its site and roads put
it), the cells it takes marked in `taken` (the other props keep out), the ground
flattened under each building (fin["h"] changed).
"""

import math

import numpy as np

#: The races held indoors: their building's prop type, its scale (%)
BUILDINGS = {
    # (l'ancien bâtiment de l'usine : toujours posé ici, son sol aplani et ses
    # cellules prises comme avant (les décors de la base Tharsis tirés au hasard en
    # dépendent : rien ne bouge ailleurs), puis retiré par robot_factory.py, qui
    # bâtit la grande halle au nord-est)
    "robot-factory": ("factory", 160),
    "toxic-lab": ("toxiclab", 165),
    "orbital-station": ("launchbase", 155),
    "gala": ("galapalace", 160),
}
#: The models' half extents (model units, as SOLID_PROPS in island.ts; the launch base:
#: two boxes, centred at plus and minus the third number along x, the total here)
FOOTPRINTS = {"factory": (48, 30), "toxiclab": (46, 26), "launchbase": (46, 20),
              "galapalace": (50, 26)}
#: px from the site (the arch over the road) to the building's front
FRONT = 74
#: px kept free of water, roads and lava around a footprint
MARGIN = 24
#: px along each road from the site: the way it leaves (the building away from them)
ROAD_LOOK = 180
#: The directions tried (degrees from the best), nearest first
TURNS = [0, 15, -15, 30, -30, 45, -45, 60, -60, 90, -90, 120, -120, 180]


def facing(dx, dy):
    """As island1_map.facing: the rotation turning a model's front toward (dx, dy)"""
    return math.degrees(math.atan2(-dx, -dy)) % 360


def away_from_roads(site, roads):
    """The map direction (unit) away from the roads leaving a site: behind a road's
    end, beside a road going through (on the site's side of it)"""
    sx, sy = site
    out = np.zeros(2)
    through = None
    for road in roads:
        pts = np.asarray(road, float)
        d = np.hypot(pts[:, 0] - sx, pts[:, 1] - sy)
        k = int(np.argmin(d))
        if d[k] > 120:
            continue
        for step in (-1, 1):
            # (the first point ROAD_LOOK px along the road that way)
            j = k
            while 0 <= j + step < len(pts) and d[j] < ROAD_LOOK:
                j += step
            if j != k:
                v = pts[j] - (sx, sy)
                out += v / (np.hypot(*v) or 1)
        if 0 < k < len(pts) - 1:
            through = (pts[max(0, k - 1)], pts[min(len(pts) - 1, k + 1)])
    norm = np.hypot(*out)
    if norm > 0.6 or through is None:
        return -out / (norm or 1)
    # A road going through: across it, on the site's side (else either)
    a, b = through
    t = (b - a) / (np.hypot(*(b - a)) or 1)
    n = np.array([-t[1], t[0]])
    side = np.dot(np.array([sx, sy]) - a, n)
    return n if side >= 0 else -n


def place_race_buildings(fin, taken, prop_types, cell, sites, roads, footprint, scale_k):
    """[type, x, y, scale, rot] per indoor race's building (`sites`: id -> (x, y) px;
    `roads`: the island's roads, px polylines; `footprint(x, y, rot, hx, hy, margin)`:
    the cells under a footprint; `scale_k`: the props drawn this much bigger). Returns
    the props and, per site, its building's (x, y) px"""
    h = fin["h"]
    hard = fin["water"] | fin["lava"] | fin["road"] | fin["bridge"] | fin["circuit"]
    out = []
    placed = {}
    for sid, (kind, scale) in BUILDINGS.items():
        if sid not in sites:
            continue
        sx, sy = sites[sid]
        hx, hy = (v * scale_k * scale / 100 for v in FOOTPRINTS[kind])
        away = away_from_roads((sx, sy), roads)
        base = math.atan2(away[1], away[0])
        for turn in TURNS:
            a = base + math.radians(turn)
            ux, uy = math.cos(a), math.sin(a)
            x, y = sx + ux * (FRONT + hy), sy + uy * (FRONT + hy)
            # (its front, +y, toward the site)
            rot = facing(-ux, -uy)
            jj, ii = footprint(x, y, rot, hx, hy, MARGIN)
            if len(jj) == 0 or hard[jj, ii].any() or taken[jj, ii].any():
                continue
            jj, ii = footprint(x, y, rot, hx, hy, cell)
            target = float(np.median(h[jj, ii]))
            # The ground flattened under it, a ring blending in (not the roads, the
            # water)
            for ring, keep in ((cell * 4, 0.35), (cell * 2.5, 0.6)):
                rj, ri = footprint(x, y, rot, hx, hy, ring)
                free = ~hard[rj, ri]
                h[rj[free], ri[free]] = h[rj[free], ri[free]] * (1 - keep) + target * keep
            h[jj, ii] = target
            taken[jj, ii] = True
            out.append([prop_types.index(kind), int(round(x)), int(round(y)), int(scale),
                        int(round(rot)) % 360])
            placed[sid] = (int(round(x)), int(round(y)))
            break
        else:
            print("race building: no room at %s" % sid)
    return out, placed
