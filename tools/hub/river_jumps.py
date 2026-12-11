"""
Tremplins: a few pairs of ramps to jump the deep rivers (the shallows are waded through
already, shallows.py; the deep water stops the kart: it falls in).

- `jumpramp`: the take-off ramp on one bank, a wooden deck on a metal frame rising
  RAMP_RISE px over RAMP_LEN px (its lip at the water's edge), yellow-black bands at
  its lip, arrows on its deck (hub-props.ts jumpRamp). Its anchor is its foot, its
  model's +x up the slope.
- `landramp`: the landing ramp facing it across the water, LAND_RISE px high at the
  river's side, down to the ground over LAND_LEN px (hub-props.ts landRamp). Its anchor
  is its foot (away from the river), its model's +x up toward the river.

Both are relief too: the ground's points under them raised to their deck (the karts
feel the heights, island.ts heightAt), the props are their look. The kart climbs the
take-off ramp (its slope slowing it: racer.service.ts getSlopeFactor), leaves its lip
with the vertical speed the slope gave it (updateHeight: MAX_RISE, GRAVITY) and flies
on at its full speed: at 100cc full speed (~1.4 px/tick) it lands on the far bank or
in its shallows; too slow, in the deep water (fished out as usual).

The places: river banks where deep water (no sea, lake, bridge, lava, ice) is between
MIN_DEEP and the jump's reach, the take-off's run-up on land, both ramps' ground clear
of roads, circuits and buildings (the plants under them taken away); each crossing
simulated (simulate(), the engine's rules) at V_FULL (it must pass, with V_MARGIN) and
V_SLOW (it must fall). The best (narrowest, near a road or trail) kept, SPACING px
apart, at most COUNT. `np.random.default_rng(SEED + 2710)` only turns the ties.

island1_map.py's export calls lay_river_jumps last of the relief (after the roads are
evened, before the heights are written): nothing else moves. check_island.py
re-simulates every pair from the exported heights.
"""

import math

import numpy as np
from scipy import ndimage

from shallows import wade_levels

#: The take-off ramp: its length, its rise (px), its half width
RAMP_LEN = 96.0
RAMP_RISE = 56.0
RAMP_HALF = 22.0
#: The landing ramp: its length, its rise at the river's side, its half width
LAND_LEN = 64.0
LAND_RISE = 12.0
LAND_HALF = 26.0
#: The run-up on land behind the take-off ramp (px)
RUNUP = 140.0
#: The deep water jumped over: at least this, the whole water at most this (px)
MIN_DEEP = 48.0
MAX_WATER = 140.0
#: The ground along a ramp within this of its foot's (px)
FLAT = 12.0
#: How many, how far apart (px)
COUNT = 8
SPACING = 1000.0
#: The kart's speeds (px/tick): 100cc's full speed (README "Scale"), the least that
#: must still pass, a slow one that must fall
V_FULL = 1.4
V_MARGIN = 1.3
V_SLOW = 0.9
#: The engine's physics (racer.ts, racer.service.ts)
GRAVITY = 0.022
TAKE_OFF_GAP = 0.05
MAX_RISE = 0.6
SLOPE_PROBE = 4.0
SLOPE_EFFECT = 0.8
SLOPE_MIN, SLOPE_MAX = 0.6, 1.4
#: The heights' unit as exported (island1_map.py HEIGHT_UNIT)
HEIGHT_UNIT = 0.1
#: Props scale: a model unit a map px (100 / HUB_PROP_SCALE)
SCALE = 67
#: The props the ramps may take the place of
NATURAL = {"pine", "snowpine", "oak", "birch", "palm", "jungletree", "sakura", "cactus",
           "deadtree", "bush", "rock", "reed", "mushroom", "grass", "flowers", "fern",
           "bamboo", "pebbles", "deadwood", "log", "bones", "birds", "butterflies",
           "crabs", "reeds", "woodland", "glowshroom", "glowcluster", "swamptree",
           "glowreed", "wisps", "boulder", "hedge"}


def height_at(h, cell, x, y):
    """The ground's height on the facets the mesh draws (island.ts heightAt)"""
    gx = min(max(x / cell, 0.0), h.shape[1] - 1.001)
    gy = min(max(y / cell, 0.0), h.shape[0] - 1.001)
    i, j = int(gx), int(gy)
    fx, fy = gx - i, gy - j
    if fx >= fy:
        return (1 - fx) * h[j, i] + (fx - fy) * h[j, i + 1] + fy * h[j + 1, i + 1]
    return (1 - fy) * h[j, i] + fx * h[j + 1, i + 1] + (fy - fx) * h[j + 1, i]


def _at(mask, cell, x, y):
    j = min(mask.shape[0] - 1, max(0, int(round(y / cell))))
    i = min(mask.shape[1] - 1, max(0, int(round(x / cell))))
    return bool(mask[j, i])


def simulate(h, deep, cell, start, d, end, v):
    """The kart driven straight from `start` along `d` at speed `v` (px/tick) to `end`
    px along it (the engine's rules: the slope's factor on the ground, its rise as the
    vertical speed, gravity in the air). Returns (passed, longest flight px)"""
    x, y = start
    hk = height_at(h, cell, x, y)
    vz = 0.0
    air = False
    flight = best = 0.0
    travelled = 0.0
    while travelled < end:
        if air:
            speed = v
        else:
            here = height_at(h, cell, x, y)
            ahead = height_at(h, cell, x + d[0] * SLOPE_PROBE, y + d[1] * SLOPE_PROBE)
            slope = (ahead - here) / SLOPE_PROBE
            speed = v * min(SLOPE_MAX, max(SLOPE_MIN, 1 - slope * SLOPE_EFFECT))
        x += d[0] * speed
        y += d[1] * speed
        travelled += speed
        ground = height_at(h, cell, x, y)
        if air:
            flight += speed
            vz -= GRAVITY
            hk += vz
            if hk <= ground:
                hk = ground
                air = False
                best = max(best, flight)
        else:
            follow = ground - hk
            free = min(vz, MAX_RISE) - GRAVITY
            if follow < free - TAKE_OFF_GAP and follow < -TAKE_OFF_GAP:
                air = True
                flight = 0.0
                vz = free
                hk += vz
            else:
                vz = min(follow, MAX_RISE)
                hk = ground
        if not air and _at(deep, cell, x, y):
            return False, best
    return True, best


def deep_water(fin, names, a_water, a_bridge, a_lava, h=None):
    """The water the kart falls in (not the shallows: their banks as in `h`, the
    heights as exported), the water a ramp must not cross"""
    h = fin["h"] if h is None else h
    wade = wade_levels(fin["attrs"], np.round(h / HEIGHT_UNIT) * HEIGHT_UNIT,
                       fin["biome"], names, fin.get("quay"), a_water, a_bridge, a_lava)
    water = (fin["attrs"] & a_water) != 0
    deep = water & (wade == 0) & ((fin["attrs"] & a_lava) == 0)
    if "frozen" in fin:
        deep &= ~fin["frozen"]
    bad = fin["sea"] | fin["lakes"] | ((fin["attrs"] & (a_bridge | a_lava)) != 0)
    if "frozen" in fin:
        bad |= fin["frozen"]
    return water, deep, bad


def _rect_points(shape, cell, foot, d, length, half):
    """The grid points under a ramp: (j, i, u along it, v across)"""
    n = (-d[1], d[0])
    corners = [(foot[0] + d[0] * u + n[0] * v, foot[1] + d[1] * u + n[1] * v)
               for u in (0, length) for v in (-half, half)]
    xs, ys = [c[0] for c in corners], [c[1] for c in corners]
    i0, i1 = max(0, int(min(xs) // cell)), min(shape[1] - 1, int(max(xs) // cell) + 1)
    j0, j1 = max(0, int(min(ys) // cell)), min(shape[0] - 1, int(max(ys) // cell) + 1)
    out = []
    for j in range(j0, j1 + 1):
        for i in range(i0, i1 + 1):
            px, py = i * cell - foot[0], j * cell - foot[1]
            u = px * d[0] + py * d[1]
            v = px * n[0] + py * n[1]
            if 0 <= u <= length and abs(v) <= half:
                out.append((j, i, u, v))
    return out


def raise_ramps(h, water, cell, pair):
    """The ground under a pair's ramps raised to their decks (in place)"""
    d = pair["d"]
    foot, h0 = pair["foot"], pair["h0"]
    for j, i, u, _ in _rect_points(h.shape, cell, foot, d, RAMP_LEN, RAMP_HALF + 4):
        if not water[j, i]:
            h[j, i] = max(h[j, i], h0 + RAMP_RISE * u / RAMP_LEN)
    back = (-d[0], -d[1])
    lfoot, hl = pair["lfoot"], pair["hl"]
    for j, i, u, _ in _rect_points(h.shape, cell, lfoot, back, LAND_LEN, LAND_HALF + 4):
        if not water[j, i]:
            h[j, i] = max(h[j, i], hl + LAND_RISE * u / LAND_LEN)


def _ray(cls, cell, x, y, d, step, limit):
    """The classes along a ray, `step` px apart"""
    return [cls[min(cls.shape[0] - 1, max(0, int(round((y + d[1] * s) / cell)))),
                min(cls.shape[1] - 1, max(0, int(round((x + d[0] * s) / cell))))]
            for s in np.arange(step, limit, step)]


def ground_share(biome, grounds, cell, foot):
    """The kart's speed share on a ramp's biome: its ground twice (the top speed and the
    speed itself, driver.service.ts getCarMaxSpeed, getCarCurrentSpeed)"""
    j = min(biome.shape[0] - 1, max(0, int(round(foot[1] / cell))))
    i = min(biome.shape[1] - 1, max(0, int(round(foot[0] / cell))))
    g = grounds[int(biome[j, i])] if int(biome[j, i]) < len(grounds) else 1.0
    return g * g


def lay_river_jumps(fin, names, grounds, props, prop_types, cell, a_water, a_bridge,
                    a_lava, seed):
    """The props with the ramps added (the plants under them taken away); the ground
    under them raised (fin["h"]). Returns (props, pairs)"""
    h = fin["h"]
    water, deep, bad = deep_water(fin, names, a_water, a_bridge, a_lava)
    road = (fin["attrs"] & 32) != 0
    blocked = road | fin["circuit"] | bad
    if "bridge" in fin:
        blocked |= fin["bridge"]
    # (0 land, 1 shallow, 2 deep, 3 not to jump: sea, lake, bridge, lava, ice; 4 land
    # not to build on)
    cls = np.where(water, 1, 0).astype(np.uint8)
    cls[deep] = 2
    cls[bad] = 3
    cls[(cls == 0) & blocked] = 4
    near_deep = ndimage.binary_dilation(deep & ~bad, iterations=4)
    lips = np.argwhere(~water & ~blocked & near_deep &
                       ndimage.binary_dilation(water, iterations=1))
    rng = np.random.default_rng(seed)
    road_near = ndimage.binary_dilation(road, iterations=6)
    step = 4.0
    dirs = [(math.cos(a), math.sin(a)) for a in np.arange(0, 2 * math.pi, math.pi / 12)]
    candidates = []
    for j, i in lips[::3]:
        lx, ly = i * cell, j * cell
        for d in dirs:
            ahead = _ray(cls, cell, lx, ly, d, step, MAX_WATER + LAND_LEN + 48)
            # (the lip's own cell first: the water within a cell)
            k0 = next((k for k, c in enumerate(ahead[:5]) if c != 0), None)
            if k0 is None or ahead[k0] not in (1, 2):
                continue
            n_water = k0
            while n_water < len(ahead) and ahead[n_water] in (1, 2):
                n_water += 1
            wet = ahead[k0:n_water]
            far = ahead[n_water:]
            if (far and far[0] == 3) or n_water * step > MAX_WATER or \
                    sum(1 for c in wet if c == 2) * step < MIN_DEEP:
                continue
            if len(far) * step < LAND_LEN + 40 or any(c != 0 for c in far):
                continue
            back = (-d[0], -d[1])
            behind = _ray(cls, cell, lx, ly, back, step, RAMP_LEN + RUNUP)
            if any(c == 3 or c == 1 or c == 2 for c in behind) or \
                    any(c != 0 for c in behind[:int(RAMP_LEN / step) + 1]):
                continue
            # (the ramp's sides on land too)
            n = (-d[1], d[0])
            if any(cls[min(cls.shape[0] - 1, int(round((ly + back[1] * u + n[1] * v) /
                                                     cell))),
                       min(cls.shape[1] - 1, int(round((lx + back[0] * u + n[0] * v) /
                                                     cell)))] != 0
                   for u in (0, RAMP_LEN / 2, RAMP_LEN) for v in (-RAMP_HALF, RAMP_HALF)):
                continue
            foot = (lx - d[0] * RAMP_LEN, ly - d[1] * RAMP_LEN)
            h0 = height_at(h, cell, *foot)
            along = [height_at(h, cell, foot[0] + d[0] * u, foot[1] + d[1] * u)
                     for u in np.arange(0, RAMP_LEN + 1, 8)]
            if max(abs(a - h0) for a in along) > FLAT:
                continue
            q = (lx + d[0] * step * (n_water + 1), ly + d[1] * step * (n_water + 1))
            lfoot = (q[0] + d[0] * LAND_LEN, q[1] + d[1] * LAND_LEN)
            hl = height_at(h, cell, *lfoot)
            # (the run-up's road or trail: a ramp at a road's end first)
            on_road = any(_at(road_near, cell, foot[0] - d[0] * u, foot[1] - d[1] * u)
                          for u in (40, 100, 160))
            score = n_water * step - (80 if on_road else 0) + rng.random()
            candidates.append((score, foot, h0, lfoot, hl, d, q, n_water * step,
                               on_road))
    candidates.sort(key=lambda c: c[0])
    tried = {"props": 0, "short": 0, "slow": 0}
    pairs = []
    removable = {prop_types.index(t) for t in NATURAL if t in prop_types}
    for score, foot, h0, lfoot, hl, d, q, gap, on_road in candidates:
        if len(pairs) >= COUNT:
            break
        if any(math.hypot(foot[0] - p["foot"][0], foot[1] - p["foot"][1]) < SPACING
               for p in pairs):
            continue
        pair = {"foot": foot, "h0": h0, "lfoot": lfoot, "hl": hl, "d": d, "gap": gap,
                "road": on_road}
        # (no building, no wall under them)
        boxes = [(foot, d, RAMP_LEN, RAMP_HALF + 8),
                 (lfoot, (-d[0], -d[1]), LAND_LEN, LAND_HALF + 8)]
        inside = [k for k, p in enumerate(props) if any(_in_box(p, *b) for b in boxes)]
        if any(props[k][0] not in removable for k in inside):
            tried["props"] += 1
            continue
        trial = h.copy()
        raise_ramps(trial, water, cell, pair)
        # (the banks raised: the shallows beside them deeper; the heights as exported)
        trial = np.round(trial / HEIGHT_UNIT) * HEIGHT_UNIT
        deep = deep_water(fin, names, a_water, a_bridge, a_lava, trial)[1]
        start = (foot[0] - d[0] * RUNUP, foot[1] - d[1] * RUNUP)
        end = RUNUP + RAMP_LEN + gap + LAND_LEN + 40
        g2 = ground_share(fin["biome"], grounds, cell, foot)
        ok = all(simulate(trial, deep, cell, lane, d, end, V_FULL * g2)[0] and
                 simulate(trial, deep, cell, lane, d, end, V_MARGIN * g2)[0]
                 for lane in _lanes(start, d))
        falls = not simulate(trial, deep, cell, start, d, end, V_SLOW * g2)[0]
        if not ok or not falls:
            tried["short" if not ok else "slow"] += 1
            continue
        fin["h"][:] = trial
        h = fin["h"]
        drop = set(inside)
        props = [p for k, p in enumerate(props) if k not in drop]
        pairs.append(pair)
    out = []
    for pair in pairs:
        d = pair["d"]
        # (the model's +x along the map's (cos r, -sin r): island.ts solidEntries)
        r_up = int(round(math.degrees(math.atan2(-d[1], d[0])))) % 360
        r_back = (r_up + 180) % 360
        out.append([prop_types.index("jumpramp"), int(round(pair["foot"][0])),
                    int(round(pair["foot"][1])), SCALE, r_up])
        out.append([prop_types.index("landramp"), int(round(pair["lfoot"][0])),
                    int(round(pair["lfoot"][1])), SCALE, r_back])
        print("river jump: take-off (%d, %d) toward %d deg, landing (%d, %d), %d px of "
              "water%s" % (pair["foot"][0], pair["foot"][1], r_up, pair["lfoot"][0],
                           pair["lfoot"][1], pair["gap"],
                           ", a road's run-up" if pair["road"] else ""))
    print("river jumps: %d pairs of ramps (%d places, %d under buildings, %d too long, "
          "%d passing slow)" % (len(pairs), len(candidates), tried["props"],
                               tried["short"], tried["slow"]))
    return props + out, pairs


def _lanes(start, d):
    """The kart on the ramp's middle and off it a little"""
    n = (-d[1], d[0])
    return [(start[0] + n[0] * v, start[1] + n[1] * v) for v in (0, -10, 10)]


def _in_box(p, foot, d, length, half):
    px, py = p[1] - foot[0], p[2] - foot[1]
    u = px * d[0] + py * d[1]
    v = -px * d[1] + py * d[0]
    return -8 <= u <= length + 8 and abs(v) <= half


def check_pairs(h, deep, biomes, grounds, props, types, cell):
    """The exported pairs (check_island.py): each take-off ramp with its landing ramp
    facing it in line, the jump passing at V_FULL and falling at V_SLOW. Returns
    (pairs found, problems)"""
    problems = []
    ups = [p for p in props if types[p[0]] == "jumpramp"]
    downs = [p for p in props if types[p[0]] == "landramp"]
    for p in ups:
        r = math.radians(p[4])
        d = (math.cos(r), -math.sin(r))
        best = None
        for q in downs:
            dx, dy = q[1] - p[1], q[2] - p[2]
            u = dx * d[0] + dy * d[1]
            v = -dx * d[1] + dy * d[0]
            turn = abs((q[4] - p[4] - 180 + 540) % 360 - 180)
            if 0 < u < RAMP_LEN + MAX_WATER + LAND_LEN + 40 and abs(v) < 12 and turn <= 3:
                best = (q, u)
        if best is None:
            problems.append("take-off ramp at (%d, %d): no landing ramp facing it in line"
                            % (p[1], p[2]))
            continue
        start = (p[1] - d[0] * RUNUP, p[2] - d[1] * RUNUP)
        end = RUNUP + best[1] + 40
        g2 = ground_share(biomes, grounds, cell, (p[1], p[2]))
        passed, flight = simulate(h, deep, cell, start, d, end, V_FULL * g2)
        falls = not simulate(h, deep, cell, start, d, end, V_SLOW * g2)[0]
        if not passed:
            problems.append("river jump at (%d, %d): falls in at full speed (%d px "
                            "flown)" % (p[1], p[2], flight))
        elif not falls:
            problems.append("river jump at (%d, %d): passes even slow" % (p[1], p[2]))
    if len(downs) != len(ups):
        problems.append("%d take-off ramps, %d landing ramps" % (len(ups), len(downs)))
    return len(ups), problems
