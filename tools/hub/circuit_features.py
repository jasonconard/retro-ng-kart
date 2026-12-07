"""
The circuits' features on the island: the traps (src/app/engine/traps: lasers, crushers,
electric plates, Frost Peak's snowballs, Dédale Ninja's blades, trapdoors, shurikens and
lanterns) and the conveyor belts of every circuit laid into it (circuits.py), read from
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
- the rest (timings, heights over the floor, colours) as they are.

usage: .venv/bin/python tools/hub/circuit_features.py [island dir]   (features.json
alone, without the whole export; island1_map.py --export writes it too)
"""

import json
import math
import os
import sys

from circuits import ASSETS, CIRCUITS, map_size, start_px, to_island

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


def circuit_features(spec):
    """A laid circuit's traps and belts on the island, or None when it has none"""
    meta = json.load(open(os.path.join(ASSETS, "json", "maps", spec["id"] + ".json")))
    traps = meta.get("traps") or []
    belts = meta.get("conveyors") or []
    if not traps and not belts:
        return None
    size = map_size(spec)
    return {
        "id": spec["id"],
        "name": meta.get("name", spec["id"]),
        # (its square: the hub builds its group near it)
        "box": [spec["x0"], spec["y0"], spec["x0"] + size, spec["y0"] + size],
        "traps": [place_trap(spec, size, t) for t in traps],
        "conveyors": [place_belt(spec, size, b) for b in belts],
    }


def features(circuits=CIRCUITS):
    return [f for f in (circuit_features(spec) for spec in circuits) if f]


def write_features(out_dir, circuits=CIRCUITS):
    """features.json in the island's folder"""
    groups = features(circuits)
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


def check(base, water, cell):
    """check_island.py's: features.json there, each feature in its circuit's square and
    on dry ground. Returns (report, problems)"""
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
    return "%d (%d circuits)" % (count, len(data.get("circuits", []))), problems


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
