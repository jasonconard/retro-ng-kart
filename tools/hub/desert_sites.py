"""
Places to stop in the desert, away from its ruins, roads and race sites:

- oases: a shallow pond in a hollow (real water: the ground lowered around it, the
  water flag and its surface written into the island's points, the banks shaped by
  place_props afterwards), green ground around it (the meadow's biome: its grass grows
  there), a ring of palms, bushes and tufts of grass, and a caravanserai beside it (a
  square mud-brick inn around a courtyard, arcades, a great gate facing the pond);
- giant statues on the high ground (a dune's crest, a mesa), turned toward the nearest
  road so they are seen from it: seated guardians with a horned beast's head, buried
  giants (a head and a hand coming out of the sand);
- nomad camps: tents around a fire (the circuits' torch) ringed with stones.

island1_map.py's place_props calls place_desert_sites after place_ruins: its own random
numbers (the other props stay where they were), the cells it takes marked in `taken`
(the plants and the small things keep out), the ground flattened under its buildings
and statues (fin["h"] changed), the ponds written into fin (water, h, attrs, biome).
"""

import math

import numpy as np
from scipy import ndimage

#: The oases: how many, the pond's radius (cells), the basin lowered around it (times
#: the radius), the green ground beyond the water (cells)
OASES = 3
POND_RADIUS = (6.0, 8.5)
BASIN = 2.6
GREEN = 6.0
#: The statues: how many, every other one a buried giant (the others seated guardians)
STATUES = 5
#: The nomad camps
CAMPS = 2
#: px: between two of these places; from a road's centreline (at least; at most for
#: the statues, seen from it, and the camps); from a race site, a ruined site, the
#: desert's edge
APART = 2200
ROAD_CLEAR = {"oasis": 650, "statue": 420, "camp": 380}
ROAD_MAX = {"statue": 1900, "camp": 1500}
SITE_CLEAR = 900
RUIN_CLEAR = 650
EDGE_CLEAR = 420
#: The models' half extents (model units, as SOLID_PROPS in island.ts)
FOOTPRINTS = {"caravanserai": (35, 35), "colossus": (16, 20),
              "colossushead": (28, 18), "tent": (11, 7)}
#: The ground's height range (px) allowed under a building or a statue
MAX_SLOPE = 60
#: The torches flanking a caravanserai's gate (its passage between x -6 and 6 on its
#: front, island.ts CARAVANSERAI_WALLS): out from its front wall, aside from the gate's
#: middle (model units), their scale %
GATE_TORCH = (3, 10, 130)


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def facing(dx, dy):
    """As island1_map.facing: the rotation turning a model's front toward (dx, dy)"""
    return math.degrees(math.atan2(-dx, -dy)) % 360


def place_desert_sites(fin, names, taken, prop_types, cell, sites, footprint, scale_k,
                       a_water, seed):
    """[type, x, y, scale, rot] for the oases, the statues and the camps (`sites`: the
    race sites, px; `footprint(x, y, rot, hx, hy, margin)`: the cells under a footprint;
    `scale_k`: the props drawn this much bigger; `a_water`: the water's attribute bit)"""
    rng = np.random.default_rng(seed)
    biome = fin["biome"]
    h = fin["h"]
    H, W = biome.shape
    meadow = names.index("meadow")
    desert = biome == names.index("desert")
    yy, xx = np.mgrid[0:H, 0:W]
    hard = fin["water"] | fin["lava"] | fin["road"] | fin["bridge"] | fin["circuit"]
    d_hard = ndimage.distance_transform_edt(~hard) * cell
    d_road = fin["road_dist"] * cell
    d_circuit = ndimage.distance_transform_edt(~fin["circuit"]) * cell
    d_edge = ndimage.distance_transform_edt(desert) * cell
    d_taken = ndimage.distance_transform_edt(~taken) * cell
    # (a ruined site: many taken cells together; the lone pieces are a few cells each)
    ruin_sites = ndimage.uniform_filter(taken.astype(float), size=50) > 0.012
    d_ruins = ndimage.distance_transform_edt(~ruin_sites) * cell
    d_site = np.full((H, W), np.inf)
    for sx, sy in np.asarray(sites, float):
        d_site = np.minimum(d_site, np.hypot(xx * cell - sx, yy * cell - sy))
    base = desert & (d_edge > EDGE_CLEAR) & (d_site > SITE_CLEAR) & \
        (d_ruins > RUIN_CLEAR) & (d_circuit > 600) & (d_hard > 300)
    # The high ground (> 0) and the hollows (< 0); the ground's range around a cell
    relief = ndimage.gaussian_filter(h, 3) - ndimage.gaussian_filter(h, 40)
    rough = ndimage.maximum_filter(h, size=13) - ndimage.minimum_filter(h, size=13)
    placed = []  # (x, y) px of every place
    out = []

    def pick(score, ok, count, spread=3.0):
        """Up to `count` cells: the best scores (a little shuffled), APART from each
        other and from the places before"""
        js, is_ = np.nonzero(ok)
        s = score[js, is_] + rng.uniform(0, spread, len(js))
        found = []
        for k in np.argsort(-s):
            x, y = is_[k] * cell + 8.0, js[k] * cell + 8.0
            if all(math.hypot(x - px, y - py) >= APART for px, py in placed):
                placed.append((x, y))
                found.append((x, y))
                if len(found) >= count:
                    break
        return found

    def put(kind, x, y, rot, scale, flatten=False, mark=True):
        """A prop. A building or a statue: its cells free and fairly flat, the ground
        flattened under it (a ring around blending in), its cells taken"""
        scale = int(scale)
        if kind in FOOTPRINTS:
            hx, hy = (v * scale_k * scale / 100 for v in FOOTPRINTS[kind])
            jj, ii = footprint(x, y, rot, hx, hy, cell)
            if len(jj) == 0 or hard[jj, ii].any() or taken[jj, ii].any():
                return False
            core = h[jj, ii]
            if core.max() - core.min() > MAX_SLOPE:
                return False
            if flatten:
                target = float(np.median(core))
                rj, ri = footprint(x, y, rot, hx, hy, cell * 3)
                free = ~hard[rj, ri] & ~taken[rj, ri]
                h[rj[free], ri[free]] = h[rj[free], ri[free]] * 0.5 + target * 0.5
                h[jj, ii] = target
            taken[jj, ii] = True
        else:
            i, j = int(round(x / cell)), int(round(y / cell))
            if not (0 <= i < W and 0 <= j < H) or hard[j, i] or taken[j, i]:
                return False
            if mark:
                taken[j, i] = True
        out.append([prop_types.index(kind), int(x), int(y), scale, int(rot) % 360])
        return True

    def toward_road(x, y):
        i, j = min(W - 1, int(x / cell)), min(H - 1, int(y / cell))
        return facing(fin["road_x"][j, i] * cell - x, fin["road_y"][j, i] * cell - y)

    def oasis(x, y, radius):
        """The pond (its shore wavy), its basin, the green ground, palms, bushes, grass,
        the caravanserai"""
        ci, cj = x / cell, y / cell
        reach = int(radius * BASIN + GREEN + 8)
        j0, j1 = max(0, int(cj) - reach), min(H, int(cj) + reach + 1)
        i0, i1 = max(0, int(ci) - reach), min(W, int(ci) + reach + 1)
        sl = (slice(j0, j1), slice(i0, i1))
        dx, dy = xx[sl] - ci, yy[sl] - cj
        angle = np.arctan2(dy, dx)
        waves = [(k, rng.uniform(0.04, 0.11), rng.uniform(0, 2 * math.pi))
                 for k in (2, 3, 5)]

        def wavy(a):
            return 1 + sum(amp * np.cos(k * a + ph) for k, amp, ph in waves)

        rr = np.hypot(dx, dy) / wavy(angle)  # cells, the shore at `radius`
        pond = rr < radius
        ring = (rr >= radius) & (rr < radius * 1.6)
        level = float(np.percentile(h[sl][ring], 20)) - 6
        hs = h[sl]
        shaped = level + 3 + (hs - level - 3) * smoothstep(radius, radius * BASIN, rr)
        basin = (rr < radius * BASIN) & ~pond & ~hard[sl]
        hs[basin] = np.maximum(np.minimum(hs, shaped), level + 3)[basin]
        hs[pond] = level
        fin["water"][sl] |= pond
        hard[sl] |= pond
        attrs = fin["attrs"][sl]
        attrs[pond] |= a_water
        green = ~pond & ~hard[sl] & (rr < radius + GREEN * (0.8 + 0.4 * wavy(angle * 2)))
        biome[sl][green] = meadow
        # Palms: a ring on the shore, a few further out
        shore = radius * cell
        n = int(2 * math.pi * shore / 62)
        for k in range(n):
            a = 2 * math.pi * (k + rng.uniform(-0.3, 0.3)) / n
            d = (shore + rng.uniform(28, 90)) * float(wavy(a))
            put("palm", x + math.cos(a) * d, y + math.sin(a) * d, rng.uniform(0, 360),
                rng.uniform(90, 140))
        for _ in range(int(rng.integers(4, 8))):
            a = rng.uniform(0, 2 * math.pi)
            d = (shore + rng.uniform(140, 260)) * float(wavy(a))
            put("palm", x + math.cos(a) * d, y + math.sin(a) * d, rng.uniform(0, 360),
                rng.uniform(85, 125))
        for _ in range(int(rng.integers(7, 11))):
            a = rng.uniform(0, 2 * math.pi)
            d = (shore + rng.uniform(20, 170)) * float(wavy(a))
            put("bush", x + math.cos(a) * d, y + math.sin(a) * d, rng.uniform(0, 360),
                rng.uniform(70, 125))
        for _ in range(40):
            a = rng.uniform(0, 2 * math.pi)
            d = (shore + rng.uniform(10, GREEN * cell)) * float(wavy(a))
            put("grass", x + math.cos(a) * d, y + math.sin(a) * d, rng.uniform(0, 360),
                rng.uniform(60, 100), mark=False)
        # (the plants and the small things keep off the green ground; its first rings
        # by the water left to place_props' banks)
        taken[sl] |= green & (rr > radius + 2)
        # The caravanserai: beyond the basin, its gate facing the pond
        half = FOOTPRINTS["caravanserai"][0] * scale_k * 1.42
        start = rng.uniform(0, 2 * math.pi)
        scale = rng.uniform(140, 155)
        for extra in (40, 120, 220):
            d = radius * BASIN * cell + half * scale / 100 + extra
            for k in range(12):
                a = start + 2 * math.pi * k / 12
                cx, cy = x + math.cos(a) * d, y + math.sin(a) * d
                rot = facing(x - cx, y - cy)
                if put("caravanserai", cx, cy, rot, scale, True):
                    gate_torches(cx, cy, rot, scale)
                    return

    def gate_torches(cx, cy, rot, scale):
        """Two torches (lit at night) flanking the caravanserai's gate, on the ground
        just outside its wall (no random numbers: the rest stays as it was)"""
        r = math.radians(rot)
        # (the model's front, +y, on the map: (-sin, -cos); its +x: (cos, -sin))
        fwd = np.array([-math.sin(r), -math.cos(r)])
        right = np.array([math.cos(r), -math.sin(r)])
        k = scale_k * scale / 100
        for s in (-1, 1):
            tx, ty = np.array([cx, cy]) + fwd * (FOOTPRINTS["caravanserai"][1] +
                                                 GATE_TORCH[0]) * k + \
                right * s * GATE_TORCH[1] * k
            i, j = int(round(tx / cell)), int(round(ty / cell))
            if 0 <= i < W and 0 <= j < H and not hard[j, i]:
                out.append([prop_types.index("torch"), int(tx), int(ty), GATE_TORCH[2],
                            int(rot) % 360])

    def camp(x, y):
        """Tents around a fire, its ring of stones, a few bushes"""
        put("torch", x, y, 0, 130, mark=False)
        for k in range(7):
            a = 2 * math.pi * k / 7
            put("rock", x + math.cos(a) * 15, y + math.sin(a) * 15, rng.uniform(0, 360),
                rng.uniform(22, 30), mark=False)
        n = int(rng.integers(3, 6))
        start = rng.uniform(0, 2 * math.pi)
        for k in range(n):
            a = start + 2 * math.pi * (k + rng.uniform(-0.15, 0.15)) / n
            d = rng.uniform(85, 120)
            tx, ty = x + math.cos(a) * d, y + math.sin(a) * d
            put("tent", tx, ty, facing(x - tx, y - ty), rng.uniform(110, 130), True)
        for _ in range(int(rng.integers(2, 5))):
            a = rng.uniform(0, 2 * math.pi)
            d = rng.uniform(190, 280)
            put(["bush", "deadtree", "bush"][rng.integers(3)], x + math.cos(a) * d,
                y + math.sin(a) * d, rng.uniform(0, 360), rng.uniform(70, 110))

    report = {"oasis": [], "statue": [], "camp": []}
    # --- Oases: in the hollows, nothing taken in their basin
    ok = base & (d_road > ROAD_CLEAR["oasis"]) & \
        (d_taken > POND_RADIUS[1] * BASIN * cell + 120) & (rough < 70)
    for x, y in pick(-relief, ok, OASES):
        oasis(x, y, rng.uniform(*POND_RADIUS))
        report["oasis"].append((int(x), int(y)))
    # --- Statues: on the high ground, seen from a road
    ok = base & (d_road > ROAD_CLEAR["statue"]) & (d_road < ROAD_MAX["statue"]) & \
        (d_taken > 260) & (rough < 90)
    for k, (x, y) in enumerate(pick(relief, ok, STATUES)):
        kind = "colossushead" if k % 2 else "colossus"
        scale = rng.uniform(115, 135) if kind == "colossus" else rng.uniform(105, 120)
        if put(kind, x, y, toward_road(x, y) + rng.uniform(-15, 15), scale, True):
            report["statue"].append((kind, int(x), int(y)))
    # --- Camps: on flat sand, not far from a road
    ok = base & (d_road > ROAD_CLEAR["camp"]) & (d_road < ROAD_MAX["camp"]) & \
        (d_taken > 360) & (rough < 30)
    for x, y in pick(-rough / 4, ok, CAMPS):
        camp(x, y)
        report["camp"].append((int(x), int(y)))

    counts = {}
    for p in out:
        counts[prop_types[p[0]]] = counts.get(prop_types[p[0]], 0) + 1
    print("desert sites: oases %s, statues %s, camps %s (%s)" % (
        report["oasis"], report["statue"], report["camp"],
        ", ".join("%s %d" % kv for kv in sorted(counts.items()))))
    return out
