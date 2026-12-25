"""
« Le Golf des Géants », a crazy golf as big as the karts, in the bare meadow of the west
(x 6 700-9 300, y 8 600-10 400, no road within 1 500 px). Laid here:

- its ground: every fairway and green level at LEVEL, its three humps, its sunken bunkers, the
  funnel, the duck's pond (golf-ground.json, read by the game too: one set of numbers); low
  knolls between them;
- its three trails: west to Retro City's north road, east to the forest's road, south to the
  farms' lanes (the village's road): a way through the meadow instead of a dead end;
- the meadow round it, over 4 500 px: two small lone farms by the trail (a cottage, a barn,
  their yard, their paddock), four meres with their reeds, frogs and ducks, uneven woods, broken
  lines of hedges, haystacks left in the field, herds, drifts of flowers, a few boulders;
- the lamps' light at night (light()).

The golf itself (its fairways, curbs, mill, ramps, clubhouse, giant flag and ball) is the game's
own: src/app/engine/hub/golf/ (golf.spec.ts compares it with the exported ground). Its own
random numbers (SEED + 33000), after every other place and trail: nothing else moves.
"""

import json
import math
import os

import numpy as np
from scipy import ndimage

from brumevase import _ease, _off, dense

HERE = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(HERE, "..", "..", "src", "app", "engine", "hub", "golf",
                       "golf-ground.json"), encoding="utf-8") as _f:
    GROUND = json.load(_f)
LEVEL = GROUND["level"]
#: Level this far past a fairway's edge, back to the meadow's own over EASE px
FLAT, EASE = 26.0, 84.0
#: The banked turn's deck stands over this (its middle line), as wide
TURN = [(8186, 9345), (8290, 9345), (8350, 9370), (8375, 9430), (8350, 9490), (8290, 9515),
        (8186, 9515)]
#: Free of any plant: (x, y, r)
FREE = [(7850, 9590, 90), (7580, 9600, 60), (7955, 9585, 50), (7905, 9275, 80)]

#: The trails (px), from the network to the golf; their half width
WEST = [(4870, 9262), (4960, 9282), (5090, 9330), (5260, 9420), (5450, 9462), (5650, 9430),
        (5850, 9392), (6050, 9430), (6240, 9532), (6420, 9628), (6620, 9660), (6830, 9630),
        (7030, 9640), (7230, 9680), (7420, 9672), (7600, 9682), (7760, 9692), (7860, 9694)]
EAST = [(7860, 9694), (7990, 9690), (8120, 9660), (8260, 9652), (8420, 9640), (8560, 9590),
        (8700, 9500), (8860, 9430), (9050, 9402), (9240, 9340), (9430, 9290), (9630, 9252),
        (9820, 9170), (9990, 9060), (10150, 8980), (10320, 8926), (10480, 8870), (10620, 8790),
        (10716, 8706)]
SOUTH = [(7830, 9694), (7800, 9770), (7756, 9860), (7738, 9960), (7736, 10060), (7752, 10170),
         (7820, 10290), (7960, 10390), (8140, 10470), (8290, 10560), (8375, 10680), (8392, 10820),
         (8372, 10960), (8350, 11080), (8352, 11200), (8400, 11310), (8480, 11380), (8560, 11406)]
TRAILS = (WEST, EAST, SOUTH)
HALF = 12
SMOOTH, SMOOTH_EDGE = 16.0, 40.0
GATE = 30.0
#: The lone farms, by a trail: the cottage, the barn (x, y, what they face), the paddock (x, y,
#: half sides, turn deg), the short trails to their doors (from the main one)
FARMS = [
    {"home": (5880, 9180, 5900, 9400), "barn": (5745, 9196, 5800, 9400),
     "pen": (5800, 9062, 92, 56, 8), "ways": [[(5862, 9394), (5872, 9320), (5882, 9250), (5879, 9198)],
              [(5872, 9314), (5830, 9272), (5776, 9252), (5751, 9220)]]},
    {"home": (8900, 9640, 8860, 9440), "barn": (9030, 9606, 9000, 9410),
     "pen": (9020, 9738, 84, 60, -12), "ways": [[(8866, 9430), (8872, 9500), (8886, 9570), (8898, 9621)],
              [(8876, 9524), (8928, 9530), (8990, 9540), (9025, 9581)]]},
]
#: The meres: x, y, radii, turn (deg)
MERES = [(6500, 9330, 96, 62, 20), (9330, 9650, 104, 66, -25), (6930, 10180, 88, 60, 40),
         (8560, 10330, 92, 58, 10)]
MERE_NOISE = 14.0
WINDOW = (4720, 8420, 10960, 11500)
#: The meadow dressed (px)
MEADOW = (5560, 8560, 10080, 10560)
#: The knolls between the holes: x, y, radius, height
KNOLLS = [(7700, 9540, 62, 15), (8010, 9410, 58, 13), (8060, 9860, 88, 19), (7560, 9790, 62, 12),
          (7560, 10180, 84, 16), (7300, 9330, 90, 18), (7830, 9150, 74, 14), (8040, 10290, 90, 15)]
#: The lights: x, y, sRGB, strength, spread (cells)
WARM, BLUE = (255, 206, 128), (190, 220, 255)
LIGHTS = [(7820, 9632, WARM, 0.6, 3.4), (7885, 9632, WARM, 0.6, 3.4), (7955, 9600, WARM, 0.55, 4.2),
          (7580, 9606, BLUE, 0.5, 4.0), (7905, 9292, WARM, 0.5, 3.0)] + \
    [(h["cup"][0], h["cup"][1], WARM, 0.45, 3.2) for h in GROUND["holes"]]
LIGHT_PAD = 8

A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 0x10, 0x20, 0x40, 0x80


def _blob(x, y, cx, cy, rx, ry, turn):
    """How far past an ellipse's edge (px, about; < 0: in it)"""
    a = math.radians(turn)
    u = (x - cx) * math.cos(a) + (y - cy) * math.sin(a)
    v = (y - cy) * math.cos(a) - (x - cx) * math.sin(a)
    return (np.hypot(u / rx, v / ry) - 1) * min(rx, ry)


def past_golf(x, y):
    """How far past the golf's level ground (px, < 0: on it)"""
    best = np.full(np.shape(x), 1e9)
    for hole in GROUND["holes"]:
        for lane in hole["lanes"]:
            best = np.minimum(best, _off(dense(lane, 12.0), x, y) - hole["half"])
        if hole["green"]:
            best = np.minimum(best, _blob(x, y, *hole["green"]))
    f = GROUND["funnel"]
    best = np.minimum(best, np.hypot(x - f["x"], y - f["y"]) - f["r"])
    best = np.minimum(best, _off(dense(TURN, 12.0), x, y) - 40)
    best = np.minimum(best, _off([(7205, 9562), (7500, 9465)], x, y) - 42)
    for cx, cy, r in (GROUND["plaza"], GROUND["mound"]):
        best = np.minimum(best, np.hypot(x - cx, y - cy) - r)
    return best


def golf_ground(x, y):
    """The golf's own ground (px), the same as golf-layout.ts groundZ"""
    z = np.full(np.shape(x), float(LEVEL))
    f = GROUND["funnel"]
    r = np.hypot(x - f["x"], y - f["y"]) / f["r"]
    z = z - np.where(r < 1, f["depth"] * (0.5 + 0.5 * np.cos(np.pi * np.minimum(r, 1))), 0)
    m = GROUND["humps"]
    (ax, ay), (bx, by) = m["from"], m["to"]
    long = math.hypot(bx - ax, by - ay)
    ux, uy = (bx - ax) / long, (by - ay) / long
    t = ((x - ax) * ux + (y - ay) * uy) / long
    v = np.abs((y - ay) * ux - (x - ax) * uy)
    side = 1 - _ease((v - m["half"]) / m["fade"])
    z = z + np.where((t > 0) & (t < 1),
                     m["tall"] * 0.5 * (1 - np.cos(2 * np.pi * m["count"] * t)) * side, 0)
    for cx, cy, rx, ry, turn, depth in GROUND["bunkers"]:
        a = math.radians(turn)
        u = ((x - cx) * math.cos(a) + (y - cy) * math.sin(a)) / rx
        w = ((y - cy) * math.cos(a) - (x - cx) * math.sin(a)) / ry
        k = np.minimum(np.hypot(u, w), 1)
        z = z - depth * (0.5 + 0.5 * np.cos(np.pi * k))
    return z


def build(fin, hq, attrs, biomes, shore, props, prop_types, names, cell, unit, seed,
          shore_field, wade_bits):
    """The golf laid: {hq, attrs, biomes, shore, props, ways: [(points, half, style)]}"""
    rng = np.random.default_rng(seed)
    x0, y0, x1, y1 = WINDOW
    win = (slice(y0 // cell, y1 // cell + 1), slice(x0 // cell, x1 // cell + 1))
    jj, ii = np.mgrid[win]
    x, y = ii * cell + 0.0, jj * cell + 0.0
    hq, attrs, biomes, shore = hq.copy(), attrs.copy(), biomes.copy(), shore.copy()
    ground = hq[win] * unit
    flags = attrs[win]
    was_wet = (flags & A_WATER) != 0
    past = past_golf(x, y)
    if (flags[past < 60] & (A_ROAD | A_BRIDGE | A_LAVA | A_WATER)).any():
        print("giants golf: WARNING a road or water under the golf")
    knots = rng.uniform(-1, 1, (x.shape[0] // 5 + 4, x.shape[1] // 5 + 4))
    rough = ndimage.zoom(knots, 5, order=3)[:x.shape[0], :x.shape[1]]
    lines = [dense(t) for t in TRAILS]
    ways = [dense(w) for f in FARMS for w in f["ways"]]
    off = np.minimum.reduce([_off(line, x, y) for line in lines + ways])
    soft = ndimage.gaussian_filter(ground, 2.6)
    w = np.where(was_wet, 0, 1 - _ease((off - SMOOTH) / SMOOTH_EDGE))
    # (where they join the others' roads, those keep their own ground)
    for jx, jy in (WEST[0], EAST[-1], SOUTH[-1]):
        w = w * _ease((np.hypot(x - jx, y - jy) - 60) / 90)
    h = ground * (1 - w) + soft * w
    # The knolls, then the golf's own ground over them
    for cx, cy, r, tall in KNOLLS:
        t = np.hypot(x - cx, y - cy) / (r * (1 + 0.16 * rough))
        h = h + np.where(t < 1, tall * (0.5 + 0.5 * np.cos(np.pi * np.minimum(t, 1))), 0) * \
            _ease((off - 18) / 30)
    w = 1 - _ease((past - FLAT) / EASE)
    h = h * (1 - w) + golf_ground(x, y) * w
    # The farms' yards, level
    for farm in FARMS:
        hx, hy = farm["home"][:2]
        bx, by = farm["barn"][:2]
        px, py, pu, pv, _ = farm["pen"]
        near = np.minimum(_off([(hx, hy), (bx, by)], x, y) - 40,
                          np.hypot(x - px, y - py) - max(pu, pv) * 0.8)
        w = 1 - _ease(near / 90)
        yard = float(np.mean(ground[near < 0]))
        h = h * (1 - w) + (0.35 * h + 0.65 * yard) * w
        close = _off([(hx, hy), (bx, by)], x, y) - 46
        w = 1 - _ease(close / 60)
        h = h * (1 - w) + yard * w
    # The water: the duck's pond, the meres
    wet = np.zeros(x.shape, bool)
    p = GROUND["pond"]
    pond = _blob(x, y, p["x"], p["y"], p["along"], p["across"], p["turn"]) < 0
    wet |= pond
    h = np.where(pond, p["level"], h)
    mere_past = np.full(x.shape, 1e9)
    for cx, cy, rx, ry, turn in MERES:
        edge = _blob(x, y, cx, cy, rx, ry, turn) + MERE_NOISE * rough
        inside = (edge < 0) & (off > 40)
        level = float(np.min(ground[edge < 30])) - 1.5
        w = np.where(edge < 14, 1.0, 1 - _ease((edge - 14) / 70)) * _ease((off - 14) / 40)
        h = h * (1 - w) + (level + 2.6) * w
        h = np.where(inside, level, h)
        wet |= inside
        mere_past = np.minimum(mere_past, edge)
    # Into the island's grids
    own = (np.abs(h - ground) > unit / 2) & ((flags & (A_ROAD | A_BRIDGE)) == 0) & ~was_wet
    border = np.minimum.reduce([x - x0, y - y0, x1 - x, y1 - y])
    own &= border > 3 * cell
    hq[win] = np.where(own, np.round(h / unit), hq[win]).astype(hq.dtype)
    fin["h"][win] = np.where(own, h, fin["h"][win])
    fin["water"][win] = fin["water"][win] | wet
    # (shallow everywhere: a kart that misses its jump drives out)
    wade = np.zeros(x.shape, np.uint8)
    deep_in = ndimage.distance_transform_edt(wet) - 0.5
    for n, limit in enumerate((99.0, 2.0, 1.0)):
        wade[wet & (deep_in <= limit)] = n + 1
    for grid in (attrs, fin["attrs"]):
        new = np.where(wet, (grid[win] & ~np.uint8(0x0c)) | A_WATER | wade_bits(wade), grid[win])
        grid[win] = new.astype(grid.dtype)
    fin["wade"][win] = np.where(wet, wade, fin["wade"][win])
    local = {key: v[win] for key, v in fin.items()
             if key in ("water", "deck", "quay", "bridge", "frozen") and
             isinstance(v, np.ndarray) and v.shape[:2] == hq.shape}
    near = ndimage.binary_dilation(wet, iterations=4)
    shore[win] = np.where(near, shore_field(local), shore[win]).astype(shore.dtype)
    # The golf on the meadow's grass alone
    meadow = names.index("meadow")
    lawn = past < 70 + 26 * rough
    for grid in (biomes, fin["biome"]):
        grid[win] = np.where(lawn, meadow, grid[win]).astype(grid.dtype)

    def spot(px, py):
        return (min(x.shape[0] - 1, int(round(py / cell)) - y0 // cell),
                min(x.shape[1] - 1, int(round(px / cell)) - x0 // cell))

    def built(px, py, more):
        """Near a farm's houses or in its paddock"""
        for farm in FARMS:
            if _off([farm["home"][:2], farm["barn"][:2]], px, py) < 62 + more:
                return True
            cx, cy, pu, pv, turn = farm["pen"]
            if _blob(px, py, cx, cy, pu * 1.35, pv * 1.35, turn) < more:
                return True
        return False

    def stays(q):
        px, py = q[1], q[2]
        if not (x0 < px < x1 and y0 < py < y1):
            return True
        j, i = spot(px, py)
        if past[j, i] < 24 or wet[j, i] or mere_past[j, i] < 10 or built(px, py, 0):
            return False
        if any(math.hypot(px - fx, py - fy) < r for fx, fy, r in FREE):
            return False
        return off[j, i] > 44 or min(_off(line, px, py) for line in lines + ways) > GATE

    kept = [q for q in props if stays(q)]
    away = ndimage.distance_transform_edt((flags & (A_ROAD | A_WATER)) == 0) * cell
    out = _dress(prop_types, kept, rng, lines + ways, biomes, meadow, cell, {
        "past": lambda px, py: past[spot(px, py)], "wet": lambda px, py, n=0: wet[
            spot(px, py)[0] - n:spot(px, py)[0] + n + 1,
            spot(px, py)[1] - n:spot(px, py)[1] + n + 1],
        "mere": lambda px, py: mere_past[spot(px, py)], "away": lambda px, py: away[spot(px, py)],
        "built": built})
    print("giants golf: %d points level, %d of water, %d props removed, %d laid; its trails %s px" %
          ((past < 0).sum(), wet.sum(), len(props) - len(kept), len(out),
           ", ".join("%d" % np.hypot(*np.diff(line, axis=0).T).sum() for line in lines)))
    return {"hq": hq, "attrs": attrs, "biomes": biomes, "shore": shore, "props": kept + out,
            "ways": [([[int(a), int(b)] for a, b in line], HALF, "trail") for line in lines] +
                    [([[int(a), int(b)] for a, b in line], 8, "trail") for line in ways]}


#: Retro City's drift challenge crosses the meadow from gate to gate
#: (challenge-overrides.data.ts, "drift"): nothing stands on its way (px each side)
DRIFT = dense([(5266, 9205), (5531, 9416), (5866, 9366), (6130, 9577), (6465, 9526),
               (6729, 9738), (7064, 9687), (7328, 9898)])
DRIFT_CLEAR = 64


def _dress(prop_types, props, rng, lines, biomes, meadow, cell, land):
    """The meadow peopled, never evenly: farms, meres, woods, hedges, hay, herds, flowers"""
    from trails import facing
    t = prop_types.index
    out = []
    # (what already stands there keeps its room)
    x0, y0, x1, y1 = MEADOW
    solid = {t(k) for k in ("oak", "birch", "woodland", "pine", "rock", "boulder", "fence",
                            "hedge", "house", "house2", "cottage", "barn", "windmill", "potager",
                            "croprow", "haystack", "signpost", "roadlight", "sakura")}
    taken = [(q[1], q[2]) for q in props if q[0] in solid and
             x0 - 200 < q[1] < x1 + 200 and y0 - 200 < q[2] < y1 + 200]

    def put(kind, x, y, scale, turn=None, hue=None, apart=22.0, gate=GATE + 6, afloat=False,
            edge=False, golf=34.0, any_land=False, yard=False):
        x, y = int(round(x)), int(round(y))
        if not (x0 - 60 < x < x1 + 60 and y0 - 60 < y < y1 + 60):
            return False
        if edge and (land["wet"](x, y).any() or not land["wet"](x, y, 1).any()):
            return False
        if not edge and (afloat and not land["wet"](x, y).all() or
                         not afloat and land["wet"](x, y, 1).any()):
            return False
        if land["past"](x, y) < golf or land["away"](x, y) < 70:
            return False
        if not any_land and biomes[int(round(y / cell)), int(round(x / cell))] != meadow:
            return False
        if not yard and land["built"](x, y, 14):
            return False
        if any(math.hypot(x - fx, y - fy) < r for fx, fy, r in FREE):
            return False
        if kind != "flowers" and float(_off(DRIFT, x, y)) < DRIFT_CLEAR:
            return False
        if min(float(_off(line, x, y)) for line in lines) < gate:
            return False
        if apart and any(abs(a - x) < apart and math.hypot(a - x, b - y) < apart
                         for a, b in taken):
            return False
        row = [t(kind), x, y, int(round(scale)),
               int(rng.integers(360) if turn is None else round(turn)) % 360]
        if hue is not None:
            row.append(int(hue))
        out.append(row)
        if apart:
            taken.append((x, y))
        return True

    def free():
        return rng.uniform(x0, x1), rng.uniform(y0, y1)

    # The farms: the cottage and the barn, the paddock and its herd, the yard's hay
    for n, farm in enumerate(FARMS):
        for kind, scale in (("home", 132), ("barn", 134)):
            hx, hy, tx, ty = farm[kind]
            out.append([t("cottage" if kind == "home" else "barn"), hx, hy, scale,
                        int(round(facing(tx - hx, ty - hy))) % 360])
            taken.append((hx, hy))
        cx, cy, pu, pv, turn = farm["pen"]
        a = math.radians(turn)

        def at(u, v):
            return cx + u * math.cos(a) - v * math.sin(a), cy + u * math.sin(a) + v * math.cos(a)
        step = 17.0
        for side, half, long in ((-1, pv, pu), (1, pv, pu), (-2, pu, pv), (2, pu, pv)):
            count = int(round(2 * long / step))
            for k in range(count):
                s = -long + (k + 0.5) * 2 * long / count
                u, v = (s, math.copysign(half, side)) if abs(side) == 1 else \
                    (math.copysign(half, side), s)
                # (its gate, toward the barn: two sections left out)
                if side == (1 if n == 0 else -1) and abs(s) < 20:
                    continue
                px, py = at(u, v)
                # (a section runs along its own x)
                out.append([t("fence"), int(round(px)), int(round(py)), 72,
                            int(round((0 if abs(side) == 1 else 90) - turn)) % 360])
        for k in range(6 if n == 0 else 5):
            px, py = at(rng.uniform(-pu + 22, pu - 22), rng.uniform(-pv + 18, pv - 18))
            if all(math.hypot(px - q[1], py - q[2]) > 24 for q in out[-k:] if k):
                out.append([t("livestock"), int(px), int(py), int(rng.integers(35, 45)),
                            int(rng.integers(360)), (1, 3)[n] if rng.random() < 0.75 else 2])
        bx, by = farm["barn"][:2]
        for k, (u, v) in enumerate(((-54, 20), (-66, -4), (-50, -22))):
            out.append([t("haystack"), bx + (u if n == 0 else -u), by + v,
                        int(rng.integers(100, 122)), int(rng.integers(360))])
    # The meres: reeds by their banks, lilies and frogs, ducks, a willow's worth of birches
    for cx, cy, rx, ry, turn in MERES:
        for _ in range(46):
            b = rng.uniform(0, 2 * math.pi)
            r = rng.uniform(0.7, 1.35)
            mx, my = cx + math.cos(b) * rx * r, cy + math.sin(b) * ry * r
            for _ in range(int(rng.integers(2, 7))):
                put("reeds", mx + rng.normal(0, 12), my + rng.normal(0, 12),
                    rng.uniform(65, 110), hue=rng.integers(3), apart=0, edge=True, any_land=True)
        for _ in range(9):
            px, py = cx + rng.normal(0, rx * 0.45), cy + rng.normal(0, ry * 0.45)
            if put("lilypads", px, py, rng.uniform(78, 120), hue=rng.integers(3), apart=26,
                   afloat=True, any_land=True) and rng.random() < 0.4:
                put("frog", px, py, rng.uniform(90, 125), hue=rng.integers(2), apart=0,
                    afloat=True, any_land=True)
        if land["wet"](cx, cy, 2).all():
            out.append([t("duck"), int(cx), int(cy), 38, int(rng.integers(360)), 1])
        for _ in range(int(rng.integers(3, 7))):
            b, r = rng.uniform(0, 2 * math.pi), rng.uniform(1.35, 1.9)
            put(("birch", "oak", "bush")[int(rng.integers(3))], cx + math.cos(b) * rx * r,
                cy + math.sin(b) * ry * r, rng.uniform(85, 140), apart=26, any_land=True)
    # The woods: a few big ones, more small ones, each its own mix
    for size, count in ((17, 4), (9, 9), (4, 16)):
        for _ in range(count):
            for _ in range(20):
                cx, cy = free()
                if land["past"](cx, cy) > 90 and all(
                        math.hypot(cx - a, cy - b) > 40 for a, b in taken[-60:]):
                    break
            lead = "oak" if rng.random() < 0.6 else "birch"
            spread = 13.0 * math.sqrt(size) * rng.uniform(0.85, 1.4)
            stretch, a = rng.uniform(0.5, 1), rng.uniform(0, math.pi)
            for k in range(int(size * rng.uniform(0.8, 1.4))):
                u, v = rng.normal(0, spread), rng.normal(0, spread * stretch)
                px = cx + u * math.cos(a) - v * math.sin(a)
                py = cy + u * math.sin(a) + v * math.cos(a)
                roll = rng.random()
                if roll < 0.66:
                    put(lead, px, py, rng.uniform(80, 150), apart=25)
                elif roll < 0.8:
                    put("woodland", px, py, rng.uniform(80, 125), hue=(1, 2, 8)[
                        int(rng.integers(3))], apart=25)
                else:
                    put("bush", px, py, rng.uniform(75, 130), apart=16)
            for _ in range(size // 3):
                put("fern", cx + rng.normal(0, spread), cy + rng.normal(0, spread),
                    rng.uniform(80, 120), apart=12)
    # Old fields' hedges: broken lines, gaps wider than a kart
    for _ in range(17):
        px, py = free()
        a = rng.uniform(0, math.pi) if rng.random() < 0.4 else rng.normal(0.35, 0.16)
        for k in range(int(rng.integers(8, 24))):
            a += rng.normal(0, 0.05)
            px, py = px + math.cos(a) * 21, py + math.sin(a) * 21
            if k % 9 > 6 or rng.random() < 0.06:
                continue
            put("hedge", px, py, rng.uniform(84, 104), turn=-math.degrees(a), apart=17)
            if rng.random() < 0.09:
                put("oak", px, py + 14, rng.uniform(80, 120), apart=12)
    # Hay left in the field, by three to seven; herds, in the open
    for _ in range(9):
        cx, cy = free()
        a = rng.uniform(0, math.pi)
        for k in range(int(rng.integers(3, 8))):
            put("haystack", cx + math.cos(a) * 58 * k + rng.normal(0, 13),
                cy + math.sin(a) * 58 * k + rng.normal(0, 13), rng.uniform(92, 128), apart=34)
    for n in range(8):
        cx, cy = free()
        kind = (1, 3, 1, 2, 1, 3, 1, 1)[n]
        for _ in range(int(rng.integers(4, 9))):
            put("livestock", cx + rng.normal(0, 46), cy + rng.normal(0, 40), rng.uniform(34, 44),
                hue=kind, apart=24)
    # Drifts of flowers and their butterflies, boulders, logs, the birds
    for _ in range(34):
        cx, cy = free()
        a, long = rng.uniform(0, math.pi), rng.uniform(30, 90)
        for _ in range(int(rng.integers(6, 20))):
            u, v = rng.normal(0, long), rng.normal(0, 18)
            put("flowers", cx + u * math.cos(a) - v * math.sin(a),
                cy + u * math.sin(a) + v * math.cos(a), rng.uniform(70, 130), apart=11, golf=26)
        if rng.random() < 0.4:
            put("butterflies", cx, cy, rng.uniform(50, 64), hue=rng.integers(5), apart=0)
    for kind, count, (s0, s1), hue in (("boulder", 13, (50, 110), None), ("rock", 20, (45, 100), None),
                                       ("log", 9, (85, 110), 1), ("pebbles", 26, (60, 120), 2),
                                       ("bush", 44, (70, 130), None), ("oak", 26, (90, 160), None),
                                       ("birch", 12, (90, 140), None)):
        for _ in range(count):
            put(kind, *free(), rng.uniform(s0, s1), hue=hue, apart=26)
    for x, y in ((6400, 9020), (7120, 9180), (8760, 9760), (6200, 10080), (9560, 9900)):
        put("birds", x, y, rng.uniform(90, 112), hue=rng.integers(3), apart=0)
    for x, y in ((6080, 9760), (9160, 9940), (7000, 8820)):
        put("fox", x, y, 40, hue=0, apart=0)
    return out


def light(cell, exposure, strongest):
    """The golf's lamps on its lawns at night: (light, box), as island1_map.py's glow maps"""
    from neon_rooftop import splash_light
    return splash_light(LIGHTS, cell, exposure, strongest, LIGHT_PAD)


def check(info, h, attrs, props):
    """An exported island's golf: (problems, report): its ground as the game reads it, its pond,
    its trails dry, clear, gentle and joined to the network"""
    from boost_pads import height_at
    cell = info["cell"]
    problems = []
    x0, y0, x1, y1 = 7100, 9150, 8450, 10250
    jj, ii = np.mgrid[y0 // cell:y1 // cell, x0 // cell:x1 // cell]
    x, y = ii * cell + 0.0, jj * cell + 0.0
    a, z = np.asarray(attrs)[jj, ii], np.asarray(h)[jj, ii]
    # (the trails' own beds apart, a little hollow: road_surface.py)
    clear = np.minimum.reduce([_off(dense(t), x, y) for t in TRAILS]) > 70
    dry = (past_golf(x, y) < 10) & ((a & A_WATER) == 0) & clear
    apart = np.abs(z - golf_ground(x, y))[dry]
    if apart.max() > 0.3:
        problems.append("giants golf: its ground %.1f px off" % apart.max())
    p = GROUND["pond"]
    if not attrs[int(round(p["y"] / cell)), int(round(p["x"] / cell))] & A_WATER:
        problems.append("giants golf: no pond")
    types = info["propTypes"]
    solid = {types.index(k) for k in ("oak", "birch", "woodland", "bush", "rock", "boulder", "log",
                                      "hedge", "fence", "haystack", "cottage", "barn", "pine")}
    steepest = 0.0
    for name, trail in list(zip(("west", "east", "south"), TRAILS)) + \
            [("farm", w) for f in FARMS for w in f["ways"]]:
        line = dense(trail, 8.0)
        if any(attrs[int(round(b / cell)), int(round(c / cell))] & A_WATER for c, b in line):
            problems.append("giants golf: the %s trail in the water" % name)
        up = [float(height_at(h, cell, *q)) for q in line]
        for u, v, q, r in zip(up, up[3:], line, line[3:]):
            steepest = max(steepest, abs(v - u) / max(1, math.hypot(*(r - q))))
        near = [types[q[0]] for q in props if q[0] in solid and WINDOW[0] < q[1] < WINDOW[2] and
                WINDOW[1] < q[2] < WINDOW[3] and _off(line, q[1], q[2]) < 18]
        if near:
            problems.append("giants golf: on the %s trail: %s" % (name, near))
    if steepest > 0.4:
        problems.append("giants golf: a trail %.0f %% steep" % (steepest * 100))
    roads = [r for r, s in zip(info["roads"], info["roadStyles"])]
    for name, end in (("west", WEST[0]), ("east", EAST[-1]), ("south", SOUTH[-1])):
        others = [min(math.hypot(px - end[0], py - end[1]) for px, py in r) for r in roads]
        if sorted(others)[1] > 45:
            problems.append("giants golf: its %s trail joins nothing (%d px)" % (
                name, sorted(others)[1]))
    return problems, {"giants golf": "its ground %.2f px off at most, trails %.0f %% at most" % (
        apart.max(), steepest * 100)}
