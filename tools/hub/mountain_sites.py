"""
The inhabited mountain, in the mountain biomes (rock, snow, taiga), away from its roads,
race sites and circuits:

- hamlets of 3 to 6 wooden chalets (a very steep gabled roof, a balcony, a chimney:
  `chalet`, its roof snowed under up high) around a well on the flats of middle
  height, near a road when there is one, pines and rocks around;
- one or two high mountain refuges on the passes (saddles of the relief): a stone
  chalet (the same type, its stone variant) alone among the boulders;
- a cable car: a valley station near a road and a summit station (`cablestation`)
  at both ends of a straight line climbing toward a summit or a lookout, its pylons
  (`cablepylon`) carrying the cables at their tops. The line's slope and length are
  the valley station's model's (its cables and its two cabins, moved in the vertex
  shader, hub-props.ts: CABLE): the summit station's ground is set at the height the
  cables reach, each pylon's scale at the height the cables pass over its foot.

The variants (a prop's 6th number, bits): a chalet's snowed roof (1), its stone
walls (2); the summit station (1: no cables nor cabins of its own).

island1_map.py's place_props calls place_mountain_sites with the other *_sites: its
own random numbers, drawn by position (local_random.py: the candidates' order and
noise a hash of their cell, each hamlet's, refuge's and station's pieces a generator
keyed by its place: a cell taken somewhere else changes none of them; the other
props stay where they were), the cells it takes marked
in `taken` (the plants and the small things keep out), the ground flattened under its
buildings (fin["h"] changed).
"""

import math

import numpy as np
from scipy import ndimage

from local_random import local_rng, local_uniform

#: The mountain biomes
MOUNTAIN = ("rock", "snow", "taiga")
#: The hamlets: how many, their chalets (at least, at most), the flats' heights (px),
#: px from a road's centreline (at least, at most: near it), the chalets' ring (px)
HAMLETS = 3
CHALETS = (3, 6)
HAMLET_HEIGHT = (140, 600)
HAMLET_ROAD = (150, 1400)
HAMLET_RING = (60, 120)
#: The refuges: how many, the passes' heights (px)
REFUGES = 2
REFUGE_HEIGHT = (480, 1150)
#: px: between two of these places; from a race site; from a circuit; from water,
#: lava, a road (the buildings' centres)
APART = 1800
SITE_CLEAR = 1500
CIRCUIT_CLEAR = 700
HARD_CLEAR = 130
#: Cells round a circuit laid after these places where none is put (its ground eased
#: into the island's, circuits.py BLEND, and the ground's range's reach)
LATE_REACH = 26
#: A chalet's roof snowed under from this height (px) or in the snow
SNOW_ROOF = 420
#: The cable car (model units, as hub-props.ts' CABLE): the cables leave the valley
#: station `front` ahead of its centre, `anchor` high, climb `slope` per unit along,
#: over `span` (the summit station's anchor); a pylon carries them `pylon` high
CABLE_FRONT = 16
CABLE_ANCHOR = 24
CABLE_SLOPE = 0.25
CABLE_SPAN = 800
CABLE_PYLON = 40
#: The pylons' scales (%, their arms reaching the cables), the longest span between
#: two supports (px), the cabins' clearance over the ground (px)
PYLON_SCALE = (75, 240)
MAX_SPAN = 430
CLEARANCE = 34
#: The valley station: its heights (px), px from a road's centreline
CABLE_LOW = (60, 520)
CABLE_ROAD = (120, 650)
#: The models' half extents (model units, as SOLID_PROPS in island.ts)
FOOTPRINTS = {"chalet": (11, 9), "cablestation": (14, 16)}
#: The ground's height range (px) allowed under a building (the summit station: the
#: natural ground this far at most from the height the cables reach)
MAX_SLOPE = 70
SUMMIT_FIT = 60


def facing(dx, dy):
    """As island1_map.facing: the rotation turning a model's front toward (dx, dy)"""
    return math.degrees(math.atan2(-dx, -dy)) % 360


def place_mountain_sites(fin, names, taken, prop_types, cell, sites, footprint, scale_k,
                         seed, late=None):
    """[type, x, y, scale, rot(, variant)] for the hamlets, the refuges and the cable
    car (`sites`: the race sites, px; `footprint(x, y, rot, hx, hy, margin)`: the cells
    under a footprint; `scale_k`: the props drawn this much bigger; `late`: the cells
    of the circuits laid into the island after these places, no CIRCUIT_CLEAR kept
    from them: the places stay where they were, off their squares all the same)"""
    biome = fin["biome"]
    h = fin["h"]
    H, W = biome.shape
    mountain = np.isin(biome, [names.index(n) for n in MOUNTAIN])
    snow = biome == names.index("snow")
    yy, xx = np.mgrid[0:H, 0:W]
    hard = fin["water"] | fin["lava"] | fin["road"] | fin["bridge"] | fin["circuit"]
    d_hard = ndimage.distance_transform_edt(~hard) * cell
    d_road = fin["road_dist"] * cell
    early = fin["circuit"] if late is None else fin["circuit"] & ~late
    d_circuit = ndimage.distance_transform_edt(~early) * cell
    d_taken = ndimage.distance_transform_edt(~taken) * cell
    d_edge = ndimage.distance_transform_edt(mountain) * cell
    d_site = np.full((H, W), np.inf)
    for sx, sy in np.asarray(sites, float):
        d_site = np.minimum(d_site, np.hypot(xx * cell - sx, yy * cell - sy))
    base = mountain & (d_edge > 200) & (d_site > SITE_CLEAR) & \
        (d_circuit > CIRCUIT_CLEAR) & (d_hard > HARD_CLEAR) & (d_taken > 260)
    if late is not None:
        # (nor on the ground the late circuits eased round their squares: a better
        # place there would take a hamlet from elsewhere)
        base &= ~ndimage.binary_dilation(late, iterations=LATE_REACH)
    # The ground's range around a cell (~200 px), the high ground (> 0)
    rough = ndimage.maximum_filter(h, size=13) - ndimage.minimum_filter(h, size=13)
    relief = ndimage.gaussian_filter(h, 3) - ndimage.gaussian_filter(h, 40)
    placed = []  # (x, y) px of every place
    out = []

    def ground(x, y):
        """The ground's height (px) at (x, y) px, bilinear"""
        fx = np.clip(np.asarray(x, float) / cell, 0, W - 1.001)
        fy = np.clip(np.asarray(y, float) / cell, 0, H - 1.001)
        i, j = fx.astype(int), fy.astype(int)
        tx, ty = fx - i, fy - j
        return (h[j, i] * (1 - tx) * (1 - ty) + h[j, i + 1] * tx * (1 - ty) +
                h[j + 1, i] * (1 - tx) * ty + h[j + 1, i + 1] * tx * ty)

    def pick(score, ok, count, spread=2.0):
        """Up to `count` cells: the best scores (a little shuffled), APART from each
        other and from the places before"""
        js, is_ = np.nonzero(ok)
        s = score[js, is_] + spread * local_uniform(seed + 2, js, is_)[:, 0]
        found = []
        for k in np.argsort(-s):
            x, y = is_[k] * cell + 8.0, js[k] * cell + 8.0
            if all(math.hypot(x - px, y - py) >= APART for px, py in placed):
                placed.append((x, y))
                found.append((x, y))
                if len(found) >= count:
                    break
        return found

    def flatten(x, y, rot, hx, hy, target=None):
        """The ground under a footprint set level (at `target`, else its median), a
        ring around blending in; None if it is not free or too steep"""
        jj, ii = footprint(x, y, rot, hx, hy, cell)
        if len(jj) == 0 or hard[jj, ii].any() or taken[jj, ii].any():
            return None
        core = h[jj, ii]
        if target is None:
            if core.max() - core.min() > MAX_SLOPE:
                return None
            target = float(np.median(core))
        for margin, keep in ((cell * 6, 0.7), (cell * 3, 0.4)):
            rj, ri = footprint(x, y, rot, hx, hy, margin)
            free = ~hard[rj, ri] & ~taken[rj, ri]
            h[rj[free], ri[free]] = h[rj[free], ri[free]] * keep + target * (1 - keep)
        h[jj, ii] = target
        taken[jj, ii] = True
        return target

    def put(kind, x, y, rot, scale, variant=None, mark=True, target=None):
        """A prop. A building: its cells free and fairly flat, the ground flattened
        under it, its cells taken. Its ground's height (px), None if not placed"""
        scale = int(round(scale))
        if kind in FOOTPRINTS:
            hx, hy = (v * scale_k * scale / 100 for v in FOOTPRINTS[kind])
            at = flatten(x, y, rot, hx, hy, target)
            if at is None:
                return None
        else:
            i, j = int(round(x / cell)), int(round(y / cell))
            if not (0 <= i < W and 0 <= j < H) or hard[j, i] or taken[j, i]:
                return None
            if mark:
                taken[j, i] = True
            at = float(h[j, i])
        p = [prop_types.index(kind), int(round(x)), int(round(y)), scale, int(rot) % 360]
        if variant:
            p.append(int(variant))
        out.append(p)
        return at

    def toward_road(x, y):
        i, j = min(W - 1, int(x / cell)), min(H - 1, int(y / cell))
        return facing(fin["road_x"][j, i] * cell - x, fin["road_y"][j, i] * cell - y)

    def trees(rng, x, y, n, r0, r1, rocks=0):
        """Pines (snowed under in the snow) and rocks scattered around (x, y)"""
        for _ in range(n):
            a, d = rng.uniform(0, 2 * math.pi), rng.uniform(r0, r1)
            tx, ty = x + math.cos(a) * d, y + math.sin(a) * d
            j, i = min(H - 1, int(ty / cell)), min(W - 1, int(tx / cell))
            put("snowpine" if snow[j, i] else "pine", tx, ty, rng.uniform(0, 360),
                rng.uniform(85, 135))
        for _ in range(rocks):
            a, d = rng.uniform(0, 2 * math.pi), rng.uniform(r0 * 0.6, r1)
            put(["rock", "rock", "boulder"][rng.integers(3)], x + math.cos(a) * d,
                y + math.sin(a) * d, rng.uniform(0, 360), rng.uniform(60, 120))

    def chalet_variant(x, y, stone=False):
        j, i = min(H - 1, int(y / cell)), min(W - 1, int(x / cell))
        return (1 if snow[j, i] or h[j, i] > SNOW_ROOF else 0) | (2 if stone else 0)

    def hamlet(x, y):
        """3 to 6 chalets in a loose ring around a well, facing it or the road"""
        rng = local_rng(seed, 1, x, y)
        n = int(rng.integers(CHALETS[0], CHALETS[1] + 1))
        put("well", x, y, rng.uniform(0, 360), 100)
        start = rng.uniform(0, 2 * math.pi)
        road = toward_road(x, y)
        done = 0
        for k in range(n):
            for attempt in range(6):
                a = start + 2 * math.pi * (k + rng.uniform(-0.2, 0.2)) / n + attempt * 0.35
                d = rng.uniform(*HAMLET_RING) + attempt * 25
                cx, cy = x + math.cos(a) * d, y + math.sin(a) * d
                rot = facing(x - cx, y - cy) if rng.uniform() < 0.6 else \
                    road + rng.uniform(-20, 20)
                if put("chalet", cx, cy, rot, rng.uniform(95, 120),
                       chalet_variant(cx, cy)) is not None:
                    done += 1
                    break
        # A woodpile here and there, the forest around
        for _ in range(int(rng.integers(1, 4))):
            a, d = rng.uniform(0, 2 * math.pi), rng.uniform(40, 150)
            put("log", x + math.cos(a) * d, y + math.sin(a) * d, rng.uniform(0, 360),
                rng.uniform(70, 100))
        trees(rng, x, y, int(rng.integers(8, 14)), 170, 320,
              rocks=int(rng.integers(2, 5)))
        return done

    def refuge(x, y):
        """A stone chalet alone, facing down the pass, boulders around"""
        rng = local_rng(seed, 2, x, y)
        j, i = int(y / cell), int(x / cell)
        down = facing(-gx[j, i], -gy[j, i])
        for attempt in range(8):
            rot = down + attempt * 45
            if put("chalet", x, y, rot, rng.uniform(115, 130),
                   chalet_variant(x, y, stone=True)) is not None:
                trees(rng, x, y, int(rng.integers(0, 3)), 120, 260,
                      rocks=int(rng.integers(4, 8)))
                return True
        return False

    report = {"hamlet": [], "refuge": [], "cable": None}

    # --- The cable car first (it needs the most room)
    span_px = CABLE_SPAN * scale_k
    front_px = CABLE_FRONT * scale_k
    anchor_px = CABLE_ANCHOR * scale_k
    rise = CABLE_SLOPE * span_px
    hx_s, hy_s = (v * scale_k for v in FOOTPRINTS["cablestation"])
    s = np.arange(0, span_px + 1, cell)  # along the cables, from the valley's anchor
    ok_low = base & (h > CABLE_LOW[0]) & (h < CABLE_LOW[1]) & (rough < 60) & \
        (d_road > CABLE_ROAD[0]) & (d_road < CABLE_ROAD[1])
    js, is_ = np.nonzero(ok_low)
    # (tried in an order drawn by their cells: one gone elsewhere moves no other)
    order = np.argsort(local_uniform(seed, js, is_)[:, 0], kind="stable")[:6000]
    best = None
    for k in order:
        bx, by = is_[k] * cell + 8.0, js[k] * cell + 8.0
        noise = local_uniform(seed + 1, js[k], is_[k], n=32)
        hb = float(np.median(h[max(0, js[k] - 1):js[k] + 2, max(0, is_[k] - 1):is_[k] + 2]))
        for ka, a in enumerate(np.linspace(0, 2 * math.pi, 32, endpoint=False)):
            ux, uy = math.cos(a), math.sin(a)
            tx = bx + ux * (span_px + 2 * front_px)
            ty = by + uy * (span_px + 2 * front_px)
            ti, tj = int(tx / cell), int(ty / cell)
            if not (0 <= ti < W and 0 <= tj < H) or not base[tj, ti] or \
                    rough[tj, ti] > 90 or abs(h[tj, ti] - hb - rise) > SUMMIT_FIT:
                continue
            px = bx + ux * (front_px + s)
            py = by + uy * (front_px + s)
            gap = hb + anchor_px + CABLE_SLOPE * s - ground(px, py)
            if gap[3:-3].min() < CLEARANCE:
                continue
            pi = np.clip((px / cell).astype(int), 0, W - 1)
            pj = np.clip((py / cell).astype(int), 0, H - 1)
            if (d_circuit[pj, pi] < 300).any() or (d_site[pj, pi] < 500).any():
                continue
            # (the supports: where a pylon of a fair size stands on free ground)
            can = (gap > CABLE_PYLON * scale_k * PYLON_SCALE[0] / 100 + 4) & \
                (gap < CABLE_PYLON * scale_k * PYLON_SCALE[1] / 100 - 4) & \
                (d_hard[pj, pi] > 40) & ~taken[pj, pi] & (s > 120) & (s < span_px - 120)
            last, supports = 0.0, []
            while span_px - last > MAX_SPAN:
                reach = np.nonzero(can & (s > last + 150) & (s <= last + MAX_SPAN))[0]
                if len(reach) == 0:
                    break
                last = float(s[reach[-1]])
                supports.append(last)
            if span_px - last > MAX_SPAN:
                continue
            score = relief[tj, ti] / 40 + h[tj, ti] / 300 - d_road[js[k], is_[k]] / 500 \
                - len(supports) * 0.2 + 0.5 * noise[ka]
            if best is None or score > best[0]:
                best = (score, bx, by, a, hb)
    if best is not None:
        _, bx, by, a, _ = best
        ux, uy = math.cos(a), math.sin(a)
        rot = facing(ux, uy)
        hb = put("cablestation", bx, by, rot, 100)
        tx, ty = bx + ux * (span_px + 2 * front_px), by + uy * (span_px + 2 * front_px)
        top = None
        if hb is not None:
            top = put("cablestation", tx, ty, rot + 180, 100, variant=1,
                      target=hb + rise)
        if top is None:
            if hb is not None:
                out.pop()
        else:
            placed += [(bx, by), (tx, ty)]
            # The pylons: on the ground as flattened, each one's scale reaching the
            # cables, every MAX_SPAN px at most
            px = bx + ux * (front_px + s)
            py = by + uy * (front_px + s)
            gap = hb + anchor_px + CABLE_SLOPE * s - ground(px, py)
            pi = np.clip((px / cell).astype(int), 0, W - 1)
            pj = np.clip((py / cell).astype(int), 0, H - 1)
            lo, hi = (CABLE_PYLON * scale_k * v / 100 for v in PYLON_SCALE)
            can = (gap > lo) & (gap < hi) & ~hard[pj, pi] & ~taken[pj, pi] & \
                (s > 120) & (s < span_px - 120)
            last, pylons = 0.0, []
            while span_px - last > MAX_SPAN:
                reach = np.nonzero(can & (s > last + 150) & (s <= last + MAX_SPAN))[0]
                if len(reach) == 0:
                    break
                k = reach[-1]
                last = float(s[k])
                scale = 100 * gap[k] / (CABLE_PYLON * scale_k)
                out.append([prop_types.index("cablepylon"), int(round(px[k])),
                            int(round(py[k])), int(round(scale)), int(rot) % 360])
                taken[pj[k], pi[k]] = True
                pylons.append((int(px[k]), int(py[k]), int(round(scale))))
            # (a few pines at the stations)
            rng = local_rng(seed, 3, bx, by)
            trees(rng, bx, by, int(rng.integers(4, 8)), 90, 220, rocks=2)
            trees(rng, tx, ty, int(rng.integers(0, 3)), 90, 200,
                  rocks=int(rng.integers(3, 6)))
            report["cable"] = ((int(bx), int(by)), (int(tx), int(ty)), pylons,
                               "clearance %d px" % gap[3:-3].min())

    # --- Hamlets: on the flats of middle height, near a road
    ok = base & (h > HAMLET_HEIGHT[0]) & (h < HAMLET_HEIGHT[1]) & (rough < 60) & \
        (d_road > HAMLET_ROAD[0]) & (d_road < HAMLET_ROAD[1])
    for x, y in pick(-rough / 15 - d_road / 400, ok, HAMLETS):
        report["hamlet"].append((int(x), int(y), hamlet(x, y)))

    # --- Refuges: on the passes (the relief's saddles), up high
    hs = ndimage.gaussian_filter(h, 6)
    gy, gx = np.gradient(hs)
    gyy, gyx = np.gradient(gy)
    gxy, gxx = np.gradient(gx)
    saddle = -(gxx * gyy - gxy * gyx)
    ok = base & (h > REFUGE_HEIGHT[0]) & (h < REFUGE_HEIGHT[1]) & (saddle > 0) & \
        (np.hypot(gx, gy) < 4) & (rough < 90)
    for x, y in pick(saddle / max(1e-6, float(saddle[ok].std()) if ok.any() else 1),
                     ok, REFUGES, spread=0.5):
        if refuge(x, y):
            report["refuge"].append((int(x), int(y)))

    counts = {}
    for p in out:
        counts[prop_types[p[0]]] = counts.get(prop_types[p[0]], 0) + 1
    print("mountain sites: hamlets %s (x, y, chalets), refuges %s, cable car %s (%s)" % (
        report["hamlet"], report["refuge"], report["cable"],
        ", ".join("%s %d" % kv for kv in sorted(counts.items()))))
    return out
