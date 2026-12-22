"""
The circuits' features on the island: the traps (src/app/engine/traps: lasers, crushers,
electric plates, Frost Peak's snowballs, Dédale Ninja's blades, trapdoors, shurikens and
lanterns), the conveyor belts and the anti-gravity sections (Circuit Tina's curled walls,
src/app/engine/world/antigravity.ts) of every circuit laid into it (circuits.py), read from
its race map (src/assets/json/maps/<id>.json) and put on the island with the pose's own
transformation (circuits.py to_island: turned `turns` quarter turns, its corner at x0,
y0; one map px an island px; their heights the island's relief as laid, read by the
engine at run time). Written to features.json beside island.json (its own file: the
other files' format unchanged); the hub builds a circuit's group only while the kart is
near its square (hub-features.ts).

- points (a trap's middle, a laser's emitters, a lantern's jet, a trapdoor's exit):
  to_island;
- ways (a snowball's dx, dy; a belt's push): turned with it, (dx, dy) -> (-dy, dx) a
  quarter turn clockwise (the map's y down);
- a blade's swing (`angle`, map degrees: 0 +x, 90 +y): + 90 a quarter turn;
- rectangles along the map's axes (a belt's x, y, width, height; a crusher's or a
  trapdoor's width and depth about its middle): their corner pixels turned, the box
  round them (width and depth swapped on an odd number of quarter turns);
- an anti-gravity section's centreline (`antiGravity`, its `points`): each point
  to_island; its half, curbs, rising side, angle, flat share and ramp as they are (a
  quarter turn keeps the driving direction's right on its right);
- the rest (timings, heights over the floor, colours) as they are.

A circuit may have a section of the island's own (its spec's `anti_gravity`,
circuits.py island_zones: Forêt Potage's dell corner, rounded and banked; its race's
map has none): placed as the others, painted on its decal (circuits.py _paint_zones),
its ground level (forest_relief.py).

A race's folds (`kind: "fold"`: Toit Néon's « La Façade » folds its void) are not
placed; Toit Néon's tower has the island's own climbing lanes instead (facade_climb.py:
folds with a `shift`, from the island's heights, added by write_features).

An anti-gravity section is drawn by the hub as in the race (its wall a mesh of its own,
the kart laid on it, the camera rolling): the island's ground under it must be flat at
the circuit's height (no relief through the wall) and no prop may stand on its road or
its wall (check: `check`).

usage: .venv/bin/python tools/hub/circuit_features.py [island dir]   (features.json
alone, without the whole export; island1_map.py --export writes it too)
"""

import json
import math
import os
import sys

from circuits import (ASSETS, CIRCUITS, island_zones, map_size, start_px, to_island,
                      zone_frame, zone_wall_foot)
from facade_climb import check as check_climbs, climbing, folds as climb_folds

FORMAT = 1
#: Digits kept: map pixels, ways and angles
DIGITS = 1
WAY_DIGITS = 3


def _round(v, digits=DIGITS):
    return round(float(v), digits)


def turn_way(dx, dy, turns):
    """A way (a vector, map px) turned as the map: (dx, dy) -> (-dy, dx) a quarter turn"""
    for _ in range(turns % 4):
        dx, dy = -dy, dx
    return dx, dy


def place_point(spec, size, p):
    x, y = to_island(spec, p[0], p[1], size)
    return [_round(x), _round(y)]


def place_rect(spec, size, x, y, w, h):
    """A rectangle of the map's pixels [x, x + w) x [y, y + h): the island's (x, y, w, h)"""
    corners = [to_island(spec, cx, cy, size)
               for cx in (x, x + w - 1) for cy in (y, y + h - 1)]
    xs = [c[0] for c in corners]
    ys = [c[1] for c in corners]
    return min(xs), min(ys), max(xs) - min(xs) + 1, max(ys) - min(ys) + 1


def place_trap(spec, size, trap):
    """A race trap on the island (a copy: its points, ways and swing turned)"""
    turns = spec["turns"] % 4
    out = dict(trap)
    for key in ("a", "b", "to", "exit"):
        if key in trap:
            out[key] = place_point(spec, size, trap[key])
    if "x" in trap and "y" in trap:
        out["x"], out["y"] = place_point(spec, size, (trap["x"], trap["y"]))
    if "dx" in trap or "dy" in trap:
        dx, dy = turn_way(trap.get("dx", 0), trap.get("dy", 0), turns)
        out["dx"], out["dy"] = _round(dx, WAY_DIGITS), _round(dy, WAY_DIGITS)
    if "angle" in trap:
        angle = (trap["angle"] + 90 * turns + 180) % 360 - 180
        out["angle"] = _round(angle, WAY_DIGITS)
    if "width" in trap and "depth" in trap and turns % 2:
        out["width"], out["depth"] = trap["depth"], trap["width"]
    return out


def place_belt(spec, size, belt):
    """A conveyor belt on the island: its rectangle and its push turned"""
    out = dict(belt)
    out["x"], out["y"], out["width"], out["height"] = place_rect(
        spec, size, belt["x"], belt["y"], belt["width"], belt["height"])
    dx, dy = turn_way(belt["dx"], belt["dy"], spec["turns"])
    out["dx"], out["dy"] = _round(dx, WAY_DIGITS), _round(dy, WAY_DIGITS)
    return out


def place_zone(spec, size, zone):
    """An anti-gravity section on the island: its centreline's points placed"""
    out = dict(zone)
    out["points"] = [place_point(spec, size, p) for p in zone["points"]]
    return out


def circuit_features(spec):
    """A laid circuit's traps, belts and anti-gravity sections on the island, or None
    when it has none"""
    meta = json.load(open(os.path.join(ASSETS, "json", "maps", spec["id"] + ".json")))
    traps = meta.get("traps") or []
    belts = meta.get("conveyors") or []
    # (banked sections only: a race's "fold" over a map edge, « La Façade » down Toit
    # Néon's tower, folds its void, the island's ground in front of the tower: the
    # island lays its own instead, its climbing lanes up the tower from the ground,
    # facade_climb.py, added by write_features from the island's heights)
    zones = [z for z in meta.get("antiGravity") or [] if "points" in z]
    # (and the island's own: a corner of a circuit banked here only, its race's map as
    # it is, circuits.py island_zones: Forêt Potage's)
    zones += island_zones(spec)
    if not traps and not belts and not zones:
        return None
    size = map_size(spec)
    out = {
        "id": spec["id"],
        "name": meta.get("name", spec["id"]),
        # (its square: the hub builds its group near it)
        "box": [spec["x0"], spec["y0"], spec["x0"] + size, spec["y0"] + size],
        "traps": [place_trap(spec, size, t) for t in traps],
        "conveyors": [place_belt(spec, size, b) for b in belts],
    }
    if zones:
        out["antiGravity"] = [place_zone(spec, size, z) for z in zones]
    return out


#: A section's wall: its lip past the curbs (px, antigravity-view.ts's LIP), the room
#: kept round it (px): the ground flat and no prop there
ZONE_LIP = 3
ZONE_ROOM = 4
#: The ground under a section: as flat as this (px, its highest less its lowest)
ZONE_FLAT = 1.0


def zone_reach(zone):
    """How far from a section's centreline its road, curbs and wall reach (px)"""
    return zone["half"] + zone.get("curb", 0) + ZONE_LIP + ZONE_ROOM


def zone_distance(zone, x, y):
    """Distance from (x, y) (arrays) to a section's centreline (px): the nearest of
    its segments"""
    import numpy as np
    pts = np.asarray(zone["points"], float)
    x = np.asarray(x, float)[..., None]
    y = np.asarray(y, float)[..., None]
    ax, ay = pts[:-1, 0], pts[:-1, 1]
    dx, dy = pts[1:, 0] - ax, pts[1:, 1] - ay
    len2 = np.maximum(dx * dx + dy * dy, 1e-9)
    t = np.clip(((x - ax) * dx + (y - ay) * dy) / len2, 0, 1)
    return np.hypot(ax + dx * t - x, ay + dy * t - y).min(axis=-1)


def zone_cells(zone, cell, shape):
    """The island's points (j, i arrays) under a section's road and wall; a section on
    a rock wall (`wall`): those under its road's level part only (the rock rises
    under its curled half: circuits.py zone_wall_foot)"""
    import numpy as np
    pts = np.asarray(zone["points"], float)
    reach = zone_reach(zone) + cell
    i0 = max(0, int((pts[:, 0].min() - reach) // cell))
    i1 = min(shape[1] - 1, int((pts[:, 0].max() + reach) // cell) + 1)
    j0 = max(0, int((pts[:, 1].min() - reach) // cell))
    j1 = min(shape[0] - 1, int((pts[:, 1].max() + reach) // cell) + 1)
    jj, ii = np.mgrid[j0:j1 + 1, i0:i1 + 1]
    near = zone_distance(zone, ii * cell, jj * cell) <= reach
    if zone.get("wall"):
        _, s, u = zone_frame(zone, ii * cell, jj * cell)
        near &= u < zone_wall_foot(zone, s) - 0.5
    return jj[near], ii[near]


def flatten_zones(h, cell, circuits=CIRCUITS):
    """The export's: the ground under each laid circuit's anti-gravity sections set to
    its median there (a flat circuit's is already: nothing changes; the wall's mesh
    stands on it, no relief through it). Returns the points changed"""
    import numpy as np
    changed = 0
    for spec in circuits:
        group = circuit_features(spec)
        for zone in (group or {}).get("antiGravity", []):
            jj, ii = zone_cells(zone, cell, h.shape)
            if not len(jj):
                continue
            level = float(np.median(h[jj, ii]))
            off = np.abs(h[jj, ii] - level) > 1e-6
            changed += int(off.sum())
            h[jj, ii] = level
    return changed


def features(circuits=CIRCUITS):
    return [f for f in (circuit_features(spec) for spec in circuits) if f]


def _empty_group(spec):
    """A circuit's group with no feature of its race's"""
    size = map_size(spec)
    meta = json.load(open(os.path.join(ASSETS, "json", "maps", spec["id"] + ".json")))
    return {"id": spec["id"], "name": meta.get("name", spec["id"]),
            "box": [spec["x0"], spec["y0"], spec["x0"] + size, spec["y0"] + size],
            "traps": [], "conveyors": []}


def write_features(out_dir, circuits=CIRCUITS, heights=None, cell=None, roads=(),
                   more=()):
    """features.json in the island's folder; with the island's heights as laid (its
    points, `cell` px apart) and its own roads ([(points px, half px)]), Frost Peak's
    fenced walls (`walls`: frost_run.py run_walls; no slope masks: the physics'
    slopes are hard to climb, a wall over 70°, racer.service.ts); `more`: groups that are no circuit's (Gorge rouage's cliffs,
    gorge.py), added as they are"""
    groups = features(circuits)
    levels, level_cell = heights, cell
    if levels is None and any(climbing(spec) for spec in circuits):
        # (the island's heights as exported: the climbing lanes' levels, only)
        try:
            from check_island import load
            info, levels, _, _, _ = load(out_dir)
            level_cell = info["cell"]
        except (OSError, ValueError, KeyError):
            levels = None
    for spec in circuits:
        lanes = climb_folds(spec, levels, level_cell) if levels is not None else []
        if not lanes:
            continue
        group = next((g for g in groups if g["id"] == spec["id"]), None)
        if group is None:
            group = _empty_group(spec)
            groups.append(group)
        group["antiGravity"] = group.get("antiGravity", []) + lanes
    if heights is not None:
        from frost_run import encode_walls, run_walls
        for spec in circuits:
            group = next((g for g in groups if g["id"] == spec["id"]), None)
            if spec.get("run") and group is not None:
                # (its banks are the physics' slopes now: hard to climb, a wall
                # over 70°, racer.service.ts; only its fenced walls here)
                walls, _slopes = run_walls(spec, heights, cell, roads)
                group["walls"] = encode_walls(spec, walls)
            if "crater" in spec:
                # (Valhalla's crater: its cliffs are the physics' slopes now)
                if group is None:
                    group = _empty_group(spec)
                    groups.append(group)
                # (its gulf: a kart fallen off its lap is put back on it)
                from valhalla_crater import PIT_CELL, crater_pit
                pit = crater_pit(spec, heights, cell)
                if pit is not None:
                    group["pit"] = {**encode_walls(spec, pit[0]), "x": pit[1][0],
                                    "y": pit[1][1], "cell": PIT_CELL}
                    print("features: %s's gulf, %d cells" % (spec["id"],
                                                             int(pit[0].sum())))
    groups += [g for g in more if g]
    with open(os.path.join(out_dir, "features.json"), "w", encoding="utf-8") as f:
        json.dump({"format": FORMAT, "circuits": groups}, f, ensure_ascii=False,
                  separators=(",", ":"))
    print("features: %s" % ", ".join("%s %d traps, %d belts" % (
        g["id"], len(g["traps"]), len(g["conveyors"])) for g in groups))
    return groups


def _points(trap):
    """Where a feature stands (island px), to check it"""
    pts = [trap[k] for k in ("a", "b", "to", "exit") if k in trap]
    if "x" in trap and "y" in trap:
        pts.append([trap["x"], trap["y"]])
    return pts


def check(base, water, cell, heights=None, props=None, prop_types=None):
    """check_island.py's: features.json there, each feature in its circuit's square and
    on dry ground; each anti-gravity section in its square, on dry and flat ground
    (`heights`), no prop on its road or wall (`props`). Returns (report, problems)"""
    path = os.path.join(base, "features.json")
    if not os.path.exists(path):
        return "none", ["missing features.json (island1_map.py --export)"]
    data = json.load(open(path))
    problems = []
    if data.get("format") != FORMAT:
        problems.append("features.json: format %s (read: %d)" % (data.get("format"),
                                                                 FORMAT))
    rows, cols = water.shape
    count = 0
    if heights is None and any(g.get("antiGravity") for g in data.get("circuits", [])):
        # (the island's heights and props read here: check_island.py passes its water)
        from check_island import load
        info, heights, _, _, props = load(base)
        prop_types = info.get("propTypes")
    for group in data.get("circuits", []):
        x0, y0, x1, y1 = group["box"]
        items = group["traps"] + [
            {"x": b["x"] + b["width"] / 2, "y": b["y"] + b["height"] / 2}
            for b in group["conveyors"]]
        for item in items:
            count += 1
            for x, y in _points(item):
                where = "%s %s at (%.0f, %.0f)" % (group["id"], item.get("type", "belt"),
                                                   x, y)
                if not (x0 <= x <= x1 and y0 <= y <= y1):
                    problems.append("feature %s: out of its square" % where)
                    continue
                i = min(cols - 1, max(0, round(x / cell)))
                j = min(rows - 1, max(0, round(y / cell)))
                if water[j, i]:
                    problems.append("feature %s: in the water" % where)
        # (a ribbon, la Station orbitale's loops and twisted roads, lies on its deck in
        # the air: checked with its track, orbital_station.py)
        zones = [z for z in group.get("antiGravity", []) if "points" in z and
                 z.get("kind") != "ribbon"]
        # (Toit Néon's climbing lanes; Gorge rouage's wall and Lava Works' tower's,
        # folds with a `lane`, are checked with their tracks: gorge_wall.py,
        # lava_tower.py)
        lanes = [z for z in group.get("antiGravity", [])
                 if z.get("kind") == "fold" and "lane" not in z]
        for zone in zones:
            count += 1
            problems += _check_zone(group, zone, water, cell, heights, props,
                                    prop_types)
        if lanes:
            count += len(lanes)
            problems += check_climbs(group, lanes, water, heights, props, prop_types,
                                     cell)
        for key in ("walls", "slopes"):
            if key in group:
                problems += _check_walls(group, items, key)
    return "%d (%d circuits)" % (count, len(data.get("circuits", []))), problems


def walls_mask(walls):
    """features.json's walls unpacked (bool rows x cols; hub-features.ts unpackWalls)"""
    import numpy as np
    out = np.zeros((len(walls["rows"]), walls["cols"]), bool)
    for j, runs in enumerate(walls["rows"]):
        at = 0
        for k, run in enumerate(runs):
            if k % 2:
                out[j, at:at + run] = True
            at += run
    return out


def _check_walls(group, items, key="walls"):
    """A circuit's walls' (or its banks too steep to climb, `slopes`) problems: their
    mask in its square, its start, traps and belts clear of them"""
    walls = group[key]
    x0, y0, x1, y1 = group["box"]
    mask = walls_mask(walls)
    high, wide = (walls["cell"] * n for n in mask.shape)
    problems = []
    # (a crater's slopes: round its square too, valhalla_crater.py OUT)
    out = 480 if key == "slopes" and walls["cell"] == 8 else 0
    x0, y0, x1, y1 = x0 - out, y0 - out, x1 + out, y1 + out
    if walls["x"] < x0 or walls["y"] < y0 or walls["x"] + wide > x1 or \
            walls["y"] + high > y1:
        problems.append("%s %s: out of its square" % (group["id"], key))
    if any(sum(r) > walls["cols"] for r in walls["rows"]):
        problems.append("%s %s: a row longer than its columns" % (group["id"], key))
    spec = next((c for c in CIRCUITS if c["id"] == group["id"]), None)
    pts = [p for item in items for p in _points(item)]
    if spec:
        pts.append(start_px(spec))
    for x, y in pts:
        i = int((x - walls["x"]) // walls["cell"])
        j = int((y - walls["y"]) // walls["cell"])
        if 0 <= j < mask.shape[0] and 0 <= i < mask.shape[1] and mask[j, i]:
            problems.append("%s %s: on its start or a feature at (%.0f, %.0f)" % (
                group["id"], key, x, y))
    print("features: %s %s %d cells of %d px" % (group["id"], key, mask.sum(),
                                                  walls["cell"]))
    return problems


def _check_zone(group, zone, water, cell, heights, props, prop_types):
    """An anti-gravity section's problems (see check)"""
    import numpy as np
    problems = []
    x0, y0, x1, y1 = group["box"]
    pts = np.asarray(zone["points"], float)
    mid = pts[len(pts) // 2]
    where = "%s anti-gravity section at (%.0f, %.0f)" % (group["id"], mid[0], mid[1])
    if len(pts) < 2:
        return ["%s: fewer than 2 points" % where]
    if not ((x0 <= pts[:, 0]) & (pts[:, 0] <= x1) & (y0 <= pts[:, 1]) &
            (pts[:, 1] <= y1)).all():
        problems.append("%s: out of its square" % where)
    jj, ii = zone_cells(zone, cell, water.shape)
    if water[jj, ii].any():
        problems.append("%s: %d points in the water" % (where, int(water[jj, ii].sum())))
    low = -(zone["half"] + zone.get("curb", 0) + ZONE_ROOM)
    if heights is not None and len(jj):
        h = heights[jj, ii]
        if zone.get("wall"):
            # (on a rock wall: the karts' ground all across it its centreline's,
            # hub-antigravity.ts, so level across it, not along it (Lava Works' right
            # lane slopes a little, lava_tower.py); its road only, a cell in from its
            # low edge (the ground beyond may be another road's, lower: Lava Works'
            # low lane 12 px past it; the road's mesh drawn over it there)
            from boost_pads import height_at
            _, s, u = zone_frame(zone, ii * cell, jj * cell)
            arc = np.r_[0, np.cumsum(np.hypot(*np.diff(pts, axis=0).T))]
            line = np.array([height_at(heights, cell, x, y) for x, y in pts])
            road = zone["half"] + zone.get("curb", 0)
            h = (h - np.interp(s, arc, line))[(u >= cell - road) & (u <= road + ZONE_ROOM)]
        if len(h) and h.max() - h.min() > ZONE_FLAT:
            problems.append("%s: its ground not flat (%.0f..%.0f px)" % (
                where, h.min(), h.max()))
    if props:
        # (a prop's x, y its 2nd and 3rd numbers)
        xy = np.array([[p[1], p[2]] for p in props], float)
        box = ((xy[:, 0] > pts[:, 0].min() - 100) & (xy[:, 0] < pts[:, 0].max() + 100) &
               (xy[:, 1] > pts[:, 1].min() - 100) & (xy[:, 1] < pts[:, 1].max() + 100))
        for k in np.flatnonzero(box):
            if zone.get("wall") and zone_frame(zone, xy[k, 0], xy[k, 1])[2] < low:
                # (beyond its low side's room: Lava Works' low wall between its lanes)
                continue
            if zone_distance(zone, xy[k, 0], xy[k, 1]) <= zone_reach(zone):
                kind = props[k][0]
                name = prop_types[kind] if prop_types and isinstance(kind, int) else kind
                problems.append("%s: a prop (%s) at (%.0f, %.0f) on its road or wall" % (
                    where, name, xy[k, 0], xy[k, 1]))
    return problems


def selftest():
    """The transformation's checks (--test): a point, a way, a swing and a rectangle
    turned by each number of quarter turns stay together as the map turns"""
    size = 100
    for turns in range(4):
        spec = {"id": "test", "x0": 1000, "y0": 2000, "turns": turns}
        # (a point and a way from it: the way's end turned is the point's turned way)
        p, way = (10.0, 20.0), (3.0, 4.0)
        a = to_island(spec, *p, size)
        b = to_island(spec, p[0] + way[0], p[1] + way[1], size)
        w = turn_way(*way, turns)
        assert abs(b[0] - a[0] - w[0]) < 1e-9 and abs(b[1] - a[1] - w[1]) < 1e-9, turns
        # (a swing's angle turned with its way)
        trap = place_trap(spec, size, {"type": "pendulum", "x": 10, "y": 20,
                                       "angle": 30.0})
        r = math.radians(trap["angle"])
        u = turn_way(math.cos(math.radians(30)), math.sin(math.radians(30)), turns)
        assert abs(math.cos(r) - u[0]) < 1e-3 and abs(math.sin(r) - u[1]) < 1e-3
        # (a rectangle: the same pixels, its size swapped on odd turns, in the square)
        x, y, w_, h_ = place_rect(spec, size, 10, 20, 30, 5)
        assert (w_, h_) == ((5, 30) if turns % 2 else (30, 5)), turns
        assert 1000 <= x and x + w_ <= 1000 + size and 2000 <= y and y + h_ <= 2000 + size
        corner = to_island(spec, 10, 20, size)
        assert x <= corner[0] < x + w_ and y <= corner[1] < y + h_
    # (an anti-gravity section: its points placed, the ground under it flattened, a
    # prop on its road found, one beyond its wall not)
    import numpy as np
    spec = {"id": "test", "x0": 1000, "y0": 2000, "turns": 2}
    zone = place_zone(spec, size, {"points": [[10, 50], [90, 50]], "half": 20,
                                   "curb": 2, "side": 1, "angle": 80, "flat": 0.3,
                                   "ramp": 10})
    assert zone["points"] == [[1089.0, 2049.0], [1009.0, 2049.0]], zone["points"]
    assert abs(zone_distance(zone, 1050, 2059) - 10) < 1e-9
    h = np.zeros((200, 100))
    h[128, 66] = 5.0
    jj, ii = zone_cells(zone, 16, h.shape)
    assert (128, 66) in set(zip(jj.tolist(), ii.tolist()))
    water = np.zeros_like(h, bool)
    group = {"id": "test", "box": [1000, 2000, 1100, 2100]}
    near, far = [0, 1050, 2070], [0, 1050, 2090]
    found = _check_zone(group, zone, water, 16, None, [near, far], None)
    assert len(found) == 1 and "1050, 2070" in found[0], found
    # (each laid circuit's start: the pose's own, start_px)
    for spec in CIRCUITS:
        meta = json.load(open(os.path.join(ASSETS, "json", "maps", spec["id"] + ".json")))
        start = meta["startPosition"]
        assert tuple(place_point(spec, map_size(spec), (start["x"], start["y"]))) == \
            tuple(float(v) for v in start_px(spec)), spec["id"]
    print("circuit_features: transformation OK")


if __name__ == "__main__":
    if "--test" in sys.argv:
        selftest()
        sys.exit(0)
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    write_features(args[0] if args else os.path.join(ASSETS, "hub", "island1"))
