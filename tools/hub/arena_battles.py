"""
The arena battles played on the island itself (src/app/engine/hub/race/hub-battle.ts): a
laid arena whose spec has `island_battle` (circuits.py CIRCUITS: Cratère today) has its
Bataille played where it lies, under a dome, instead of on its map apart. Everything the
battle needs is written here, in the island's frame, to arenas.json beside island.json
(its own file, as races.json: the other files' format unchanged); nothing is computed at
run time.

For each such arena, from its map (src/assets/json/maps/<id>.json, its grounds and
heights images) and its pose (circuits.py to_island: turned `turns` quarter turns, its
corner at x0, y0; one map px an island px):

- `arena`: its floor's middle and the radius where the karts drive (its map's `arena`);
- `spawns`: its starts, [x, y, direction] (the karts' heading there, degrees: a quarter
  turn clockwise takes 90 off, circuit_races.py turn_direction);
- `itemSpots`: its item boxes' places, [x, y];
- `bases`: its two bases far apart (capture the flag, later), [x, y];
- `line`: a ring of points round its floor's middle, LINE_STEP px apart, at RING_SHARE
  of its radius, all on open ground: where a kart taken out of the dome or the water
  is put back (the races' respawns, hub-race.ts); `clearance` each point's (a constant);
- `dome`: the wall raised round it while it is played (hub-dome.ts), on its borders'
  top: a regular polygon of DOME_SIDES sides `dome_radius` px from its middle (a
  bowl's rim's crest: Cratère's, Patinoire Glacier's), or a square of `dome_square`
  px half side round its square's middle (a walled yard: Dojo Sakura's; a raised
  deck's parapet: Toit Néon's), the spur road's gate shut; its bounding box `box`;
- `nav`: the battle AIs' path-finding grid (racing-line.ts NavGrid, its 5 px cells):
  its corner (x0, y0), its size (cols, rows), each cell's ground as a digit 0..9 (its
  ground x 9: 0 a wall), column by column; the cliffs (ground steeper than
  CLIFF_SLOPE somewhere in the cell or round it: game.service.ts cliffCells, ported)
  and everything out of the dome walls or within DOME_MARGIN of them;
- `music`, `musicVolume`: its battle's music (its map's);
- `grip`: its floor's grip when its map's weather makes it slippery (Patinoire
  Glacier's ice: 0.4), applied within its dome while its battle is played.

usage: .venv/bin/python tools/hub/arena_battles.py [island dir]   (arenas.json alone,
without the whole export; island1_map.py --export writes it too)
       .venv/bin/python tools/hub/arena_battles.py --test
"""

import json
import math
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

from circuits import ASSETS, CIRCUITS, map_size, to_island, unturn
from circuit_races import inside, turn_direction

FORMAT = 1
#: The respawn ring: at this share of the floor's radius, its points this far apart
RING_SHARE = 0.65
LINE_STEP = 5.0
RING_CLEARANCE = 40.0
#: The dome: this many sides, this far from the middle by default (px; a spec's
#: `island_battle` may give its own `dome_radius`)
DOME_SIDES = 32
DOME_RADIUS = 318.0
#: The AIs kept this far off the dome's wall (px): its nav grid's cells there walls
#: (a dome over open ground, Toit Néon's deck: else they wedge against it chasing a box
#: near it)
DOME_MARGIN = 12.0
#: The nav grid's cells this near a rink's board are walls (px; the boards' own solid,
#: island.ts `rinkboard`, and a margin)
RAIL_MARGIN = 8.0
#: The nav grid's cells (racing-line.ts CELL), its cliffs (game.service.ts cliffCells:
#: AI_CLIFF_SLOPE, AI_CLIFF_MARGIN, samples a cell)
NAV_CELL = 5
CLIFF_SLOPE = 1.0
CLIFF_MARGIN = 3
CLIFF_SAMPLES = 4
#: The heightmaps' grey for 0, the levels for `heightScale` (terrain.ts)
ZERO_LEVEL = 128
WALL = 0.05


def battled(circuits=CIRCUITS):
    """The arenas whose battle is played on the island (their spec's `island_battle`)"""
    return [spec for spec in circuits if spec.get("arena") and spec.get("island_battle")]


def _meta(spec):
    return json.load(open(os.path.join(ASSETS, "json", "maps", spec["id"] + ".json")))


def _image(spec, suffix):
    path = os.path.join(ASSETS, "img", "maps", spec["id"] + suffix + ".png")
    return np.array(Image.open(path).convert("RGB")).astype(float)


def heights(spec, meta):
    """The arena's heights (map px, [y, x]) as terrain.ts reads them"""
    rgb = _image(spec, "-heights")
    level = rgb[..., 0] + (rgb[..., 1] / 256 if meta.get("heightPrecise") else 0)
    return (level - ZERO_LEVEL) / 127 * float(meta.get("heightScale", 100))


def cliffs(h):
    """Each map px: is the 5 px cell starting there a cliff (game.service.ts cliffCells:
    two samples a step apart, across the cell and CLIFF_MARGIN round it, differing by
    more than the step x CLIFF_SLOPE)"""
    step = (NAV_CELL + 2 * CLIFF_MARGIN) / CLIFF_SAMPLES
    size = h.shape[0]

    def at(xs, ys):
        return ndimage.map_coordinates(h, [np.clip(ys, 0, size - 1),
                                           np.clip(xs, 0, size - 1)], order=1)

    def blocked(x0, y0):
        fx, fy = x0 - CLIFF_MARGIN, y0 - CLIFF_MARGIN
        for i in range(CLIFF_SAMPLES + 1):
            for j in range(CLIFF_SAMPLES + 1):
                x, y = fx + i * step, fy + j * step
                v = at(np.array([x, x + step, x]), np.array([y, y, y + step]))
                if (i < CLIFF_SAMPLES and abs(v[1] - v[0]) > step * CLIFF_SLOPE) or \
                        (j < CLIFF_SAMPLES and abs(v[2] - v[0]) > step * CLIFF_SLOPE):
                    return True
        return False
    return blocked


def dome(spec, centre):
    """The dome's outline (island px), closed: a regular polygon of DOME_SIDES sides
    `dome_radius` px from the floor's middle (`centre`; DOME_RADIUS by default), or,
    with `dome_square`, a square of that half side round the arena's square's middle
    (a walled yard, a raised deck: along its walls)"""
    options = spec["island_battle"] if isinstance(spec["island_battle"], dict) else {}
    if "dome_square" in options:
        half = float(options["dome_square"])
        size = map_size(spec)
        cx, cy = spec["x0"] + size / 2, spec["y0"] + size / 2
        return [[round(cx + sx * half, 1), round(cy + sy * half, 1)]
                for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    radius = float(options.get("dome_radius", DOME_RADIUS))
    return [[round(centre[0] + radius * math.cos(2 * math.pi * k / DOME_SIDES), 1),
             round(centre[1] + radius * math.sin(2 * math.pi * k / DOME_SIDES), 1)]
            for k in range(DOME_SIDES)]


def edge_distance(outline, x, y):
    """The distance from (x, y) to the closed outline's nearest side (px)"""
    best = math.inf
    for (ax, ay), (bx, by) in zip(outline, outline[1:] + outline[:1]):
        dx, dy = bx - ax, by - ay
        t = max(0.0, min(1.0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)))
        best = min(best, math.hypot(ax + t * dx - x, ay + t * dy - y))
    return best


def ring(centre, radius, open_at):
    """The respawn ring's points (island px), the closed ones left out"""
    count = int(round(2 * math.pi * radius / LINE_STEP))
    points = []
    for k in range(count):
        a = 2 * math.pi * k / count
        x, y = centre[0] + radius * math.cos(a), centre[1] + radius * math.sin(a)
        if open_at(x, y):
            points.append([round(x, 1), round(y, 1)])
    return points


def _segment_distance(p, a, b):
    """The distance from a point to a segment (px)"""
    dx, dy = b[0] - a[0], b[1] - a[1]
    t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / max(dx * dx + dy * dy, 1e-9)
    t = min(1.0, max(0.0, t))
    return math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t)


def ring_share(arena):
    """An arena's respawn ring: its share of the floor's radius (RING_SHARE, or its own:
    circuits.py `island_battle` `ring`)"""
    spec = next((s for s in CIRCUITS if s["id"] == arena), None)
    if spec is None:
        return 214 / 284
    return spec["island_battle"].get("ring", RING_SHARE)


def arena_data(spec):
    """An arena's battle on the island (arenas.json's entry, island px)"""
    meta = _meta(spec)
    size = map_size(spec)
    g = _image(spec, "-grounds")[..., 0] / 255
    blocked = cliffs(heights(spec, meta))

    def place(x, y):
        x, y = to_island(spec, float(x), float(y), size)
        return [round(x, 1), round(y, 1)]

    def ground_at(x, y):
        """The arena's ground under an island point (0 off its map)"""
        mx, my = unturn(x - spec["x0"], y - spec["y0"], size, spec["turns"])
        i, j = int(math.floor(mx)), int(math.floor(my))
        return float(g[j, i]) if 0 <= i < size and 0 <= j < size else 0.0

    floor = meta["arena"]
    centre = place(floor["x"], floor["y"])
    outline = dome(spec, centre)
    xs, ys = [p[0] for p in outline], [p[1] for p in outline]
    box = [math.floor(min(xs)), math.floor(min(ys)), math.ceil(max(xs)), math.ceil(max(ys))]
    # The nav grid over the dome's box: the arena's ground at each cell's middle, its
    # cliffs and what is out of the dome walls
    # (its corner on the island's multiples of NAV_CELL: the same cells whatever the
    # dome's size)
    x0, y0 = box[0] // NAV_CELL * NAV_CELL, box[1] // NAV_CELL * NAV_CELL
    cols = (box[2] - x0) // NAV_CELL + 1
    rows = (box[3] - y0) // NAV_CELL + 1
    # (the rink's boards: walls for its paths, a kart's body off them)
    rails = [(place(*a), place(*b)) for m in meta.get("models", [])
             if m["type"] == "ice-boards"
             for a, b in zip(m.get("points", []), m.get("points", [])[1:])]
    digits = []
    for c in range(cols):
        for r in range(rows):
            cx, cy = x0 + c * NAV_CELL, y0 + r * NAV_CELL
            mid = (cx + NAV_CELL / 2, cy + NAV_CELL / 2)
            value = ground_at(*mid) if inside(outline, *mid) and \
                edge_distance(outline, *mid) > DOME_MARGIN else 0.0
            if value > WALL:
                # (the cell's corner on the map: its cliffs read there; a quarter
                # turn moves the corner, the cell's middle stays)
                mx, my = unturn(mid[0] - spec["x0"], mid[1] - spec["y0"], size,
                                spec["turns"])
                if blocked(mx - NAV_CELL / 2, my - NAV_CELL / 2) or \
                        any(_segment_distance(mid, a, b) < RAIL_MARGIN
                            for a, b in rails):
                    value = 0.0
            digits.append(str(int(round(min(1.0, max(0.0, value)) * 9))))
    nav = "".join(digits)

    def open_at(x, y):
        c, r = int((x - x0) // NAV_CELL), int((y - y0) // NAV_CELL)
        return 0 <= c < cols and 0 <= r < rows and nav[c * rows + r] == "9"

    line = ring(centre, floor["radius"] * ring_share(spec["id"]), open_at)
    grip = float((meta.get("weather") or {}).get("grip", 1.0))
    return {
        "id": spec["id"],
        "name": meta.get("name", spec["id"]),
        "arena": {"x": centre[0], "y": centre[1], "radius": floor["radius"]},
        "spawns": [place(s["x"], s["y"]) + [round(turn_direction(
            s.get("direction", 0), spec["turns"]), 1)] for s in meta.get("spawns", [])],
        "itemSpots": [place(s["x"], s["y"]) for s in meta.get("itemSpots", [])],
        "bases": [place(b["x"], b["y"]) for b in meta.get("bases", [])[:2]],
        "line": [v for p in line for v in p],
        "clearance": RING_CLEARANCE,
        "dome": [v for p in outline for v in p],
        "box": box,
        "nav": {"x0": x0, "y0": y0, "cols": cols, "rows": rows, "cell": NAV_CELL,
                "ground": nav},
        "music": meta.get("music"),
        "musicVolume": meta.get("musicVolume", 0.5),
        **({"grip": round(grip, 3)} if grip < 1 else {}),
    }


def arenas(circuits=CIRCUITS):
    return [arena_data(spec) for spec in battled(circuits)]


def write_arenas(out_dir, circuits=CIRCUITS):
    """arenas.json in the island's folder"""
    groups = arenas(circuits)
    with open(os.path.join(out_dir, "arenas.json"), "w", encoding="utf-8") as f:
        json.dump({"format": FORMAT, "arenas": groups}, f, ensure_ascii=False,
                  separators=(",", ":"))
    print("arenas: %s" % (", ".join(
        "%s %d starts, %d item spots, a ring of %d points, a nav grid of %d x %d" % (
            g["id"], len(g["spawns"]), len(g["itemSpots"]), len(g["line"]) // 2,
            g["nav"]["cols"], g["nav"]["rows"])
        for g in groups) or "none"))
    return groups


def check_arena(group):
    """An arena's battle holds together: its starts, its item spots and its ring
    inside its dome and on open ground of its nav grid, its ring nearly whole"""
    problems = []
    outline = list(zip(group["dome"][::2], group["dome"][1::2]))
    nav = group["nav"]

    def open_at(x, y):
        c, r = int((x - nav["x0"]) // nav["cell"]), int((y - nav["y0"]) // nav["cell"])
        return 0 <= c < nav["cols"] and 0 <= r < nav["rows"] and \
            nav["ground"][c * nav["rows"] + r] != "0"
    if len(nav["ground"]) != nav["cols"] * nav["rows"]:
        problems.append("its nav grid's size")
    for what, points in (("start", [s[:2] for s in group["spawns"]]),
                         ("item spot", group["itemSpots"]),
                         ("base", group["bases"])):
        for x, y in points:
            if not inside(outline, x, y):
                problems.append("a %s out of its dome at (%d, %d)" % (what, x, y))
            elif not open_at(x, y):
                problems.append("a %s on a wall at (%d, %d)" % (what, x, y))
    if len(group["spawns"]) < 8:
        problems.append("%d starts (8 karts)" % len(group["spawns"]))
    ring_points = len(group["line"]) // 2
    whole = 2 * math.pi * group["arena"]["radius"] * ring_share(group["id"]) / LINE_STEP
    if ring_points < 0.8 * whole:
        problems.append("its respawn ring cut (%d points of %d)" % (ring_points, whole))
    return problems


def check(base, circuits=CIRCUITS):
    """check_island.py's: arenas.json is there for every arena battled on the island,
    as this module writes it today, each holding together. Returns (the report's
    line, problems)"""
    wanted = battled(circuits)
    path = os.path.join(base, "arenas.json")
    if not os.path.exists(path):
        return "none written", (["missing arenas.json (run tools/hub/arena_battles.py)"]
                                if wanted else [])
    data = json.load(open(path))
    problems = []
    if data.get("format") != FORMAT:
        problems.append("arenas.json: format %s (written: %s)" % (data.get("format"),
                                                                   FORMAT))
    groups = {g["id"]: g for g in data.get("arenas", [])}
    for spec in wanted:
        group = groups.get(spec["id"])
        if group is None:
            problems.append("%s: battled on the island, not in arenas.json" % spec["id"])
            continue
        if group != json.loads(json.dumps(arena_data(spec))):
            problems.append("%s: arenas.json out of date (run tools/hub/"
                            "arena_battles.py)" % spec["id"])
        problems += ["%s: %s" % (spec["id"], p) for p in check_arena(group)]
    # (le Stade de la Casse : le sien, stadium.py)
    if "stadium-arena" in groups:
        import stadium
        if groups["stadium-arena"] != json.loads(json.dumps(stadium.arena())):
            problems.append("stadium-arena: arenas.json out of date (run tools/hub/stadium.py)")
        problems += ["stadium-arena: %s" % p for p in check_arena(groups["stadium-arena"])]
    extra = sorted(set(groups) - {spec["id"] for spec in wanted} - {"stadium-arena"})
    if extra:
        problems.append("arenas.json: %s not battled on the island" % ", ".join(extra))
    return "%d (%s)" % (len(groups), ", ".join(
        "%s: %d starts, %d item spots" % (g["id"], len(g["spawns"]), len(g["itemSpots"]))
        for g in groups.values())), problems


def selftest():
    """--test: the dome round its middle, the ring's points on it, and each battled
    arena's data whole"""
    outline = dome({"island_battle": True}, (100.0, 200.0))
    assert len(outline) == DOME_SIDES and inside(outline, 100, 200)
    assert not inside(outline, 100 + DOME_RADIUS + 1, 200)
    square = dome({"island_battle": {"dome_square": 50}, "id": "dojo-arena",
                   "x0": 0, "y0": 0}, (0.0, 0.0))
    assert len(square) == 4 and abs(edge_distance(square, 384, 384) - 50) < 1e-6
    points = ring((0.0, 0.0), 100.0, lambda x, y: x > 0)
    assert points and all(p[0] > 0 for p in points)
    assert all(abs(math.hypot(*p) - 100) < 0.2 for p in points)
    for spec in battled():
        group = arena_data(spec)
        assert not check_arena(group), (spec["id"], check_arena(group))
    print("arena_battles: OK (%s)" % (", ".join(s["id"] for s in battled()) or "none"))


if __name__ == "__main__":
    if "--test" in sys.argv:
        selftest()
        sys.exit(0)
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    write_arenas(args[0] if args else os.path.join(ASSETS, "hub", "island1"))
