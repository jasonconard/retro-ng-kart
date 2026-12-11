"""
Forêt Potage's circuit on the island (circuits.py: its track laid in the forest, its
relief forest_relief.py's) grown into a forest of giant vegetables, the great soup pot
in the middle of its loop:

- the great soup pot (`soupprop` 1, a landmark seen from afar; soup_forest.py's, moved
  here from the forest's crossroads) on the level top of the knoll in the loop's middle
  (the spec's `hills` `plateaus`), its ladle toward the circuit's start; heaps of
  chopped vegetables (`soupprop` 8) round it, a ring of red toadstools (`mushroom`) at
  the top's edge; no tree within POT_CLEAR px of it, no giant within POT_GIANT_CLEAR
  (the pot seen over the trees);
- giant carrots (`soupprop` 2) and broccoli trees (`soupprop` 4) all over the
  circuit's square, inside its loop and out, and OUT px round it in the forest: three
  sizes (TIERS: a few giants, big ones, many medium ones; their scale per prop, no new
  type nor model), the giants first, each where it has room (SPACING between two, by
  their crowns); the circuit's own carrots and broccoli (its map's sprites, small)
  grown to the medium size where they stand;
- never on the track (the road's half, TRACK_KEEP px and the piece's foot from its
  centerline; near it, NEAR_TRACK px, nothing over NEAR_SCALE: the giants stand back),
  nor on its anti-gravity section (its road, its wall and ZONE_KEEP px), nor within
  SITE_KEEP px of its start (its arch, its starting grid on the track), ROAD_KEEP px of
  the island's roads (its spur road) and TRAIL_KEEP px of a trail, nor in the water,
  another circuit's square or another biome beyond its square; round the props kept
  (made things, the other sites' pieces).

The plants and small things under the pieces are removed (as soup_forest.py), and
every plant on the anti-gravity section.

island1_map.py's export calls dress_potage_forest after dress_soup_forest (before the
hearth's light, which finds the pot where it is): every other site, road, trail and
prop stays where it was; its own random numbers (SEED + 2730).
"""

import math

import numpy as np
from scipy.spatial import cKDTree

from circuit_features import zone_distance, zone_reach
from circuits import map_size, start_px, to_island
from soup_forest import BROCCOLI, CARROT, CLEARED, HEAP, POT, POT_SCALE, RADIUS, facing

#: The forest grown this far round the circuit's square (px), in the forest's biome;
#: a candidate out of the square kept this often (thinner than inside)
OUT = 260
OUT_KEEP = 0.6
#: The sizes: (name, how many at most, the broccoli trees' scale range %, the carrots')
TIERS = [("giant", 46, (250, 330), (240, 310)),
         ("big", 170, (160, 230), (165, 225)),
         ("medium", 400, (95, 155), (100, 160))]
#: The broccoli trees' share (the rest carrots)
BROCCOLI_SHARE = 0.55
#: Candidates drawn per tier at most, for each piece wanted
TRIES = 40
#: Two pieces apart: this share of their crowns' radii and this many px
SPACING = (0.62, 14)
#: px from the track's edge (and the piece's foot); within NEAR_TRACK px of its edge
#: nothing over NEAR_SCALE %
TRACK_KEEP = 20
NEAR_TRACK = 60
NEAR_SCALE = 170
#: px from an anti-gravity section's wall (and the foot, half the crown)
ZONE_KEEP = 10
#: px from the circuit's start (its arch), the island's roads' centre, a trail
SITE_KEEP = 150
ROAD_KEEP = 64
TRAIL_KEEP = 36
#: No tree this near the pot (px), no giant this near
POT_CLEAR = 200
POT_GIANT_CLEAR = 330
#: The heaps round the pot (count, ring px, scale range), the toadstools' ring (count,
#: ring px, scale range)
HEAPS = (4, 96, (130, 160))
TOADSTOOLS = (11, 138, (36, 58))
#: The models' foot (model units: island.ts SOLID_VARIANTS)
FOOT = {"carrot": 5, "broccoli": 4}
#: The props kept: their radius (model units), the made things' at least (px)
KEPT_RADIUS = 10
KEPT_MIN = 28
#: The circuit's own carrots and broccoli grown to this scale range %
GROWN = (100, 150)


def dress_potage_forest(fin, names, props, prop_types, cell, spec, track, zones,
                        trails, scale_k, seed):
    """Forêt Potage's circuit grown into a forest, its great pot in its middle (see
    above). `track`: its centerline (island px); `zones`: its anti-gravity sections
    (island px, circuit_features.py); `trails`: px polylines; `scale_k`: the props
    drawn this much bigger. Returns the props (the plants under the pieces removed,
    its own added)"""
    rng = np.random.default_rng(seed)
    rows, cols = fin["h"].shape
    size = map_size(spec)
    x0, y0 = spec["x0"], spec["y0"]
    x1, y1 = x0 + size, y0 + size
    soupprop = prop_types.index("soupprop")
    mushroom = prop_types.index("mushroom")
    forest = names.index(spec["biome"])
    site = np.array(start_px(spec), float)
    px, py, _, top, _ = spec["hills"]["plateaus"][0]
    pot = np.array(to_island(spec, px, py, size), float)
    track_tree = cKDTree(track)
    half = spec["road_half"]
    hard = fin["water"] | fin["lava"] | fin["bridge"] | fin["sea"]
    trail_pts = [np.asarray(t, float) for t in trails]
    trail_pts = [t for t in trail_pts if len(t) and
                 (np.abs(t[:, 0] - (x0 + x1) / 2) < size / 2 + OUT + 100).any() and
                 (np.abs(t[:, 1] - (y0 + y1) / 2) < size / 2 + OUT + 100).any()]
    trail_tree = None
    if trail_pts:
        dense = []
        for t in trail_pts:
            for a, b in zip(t[:-1], t[1:]):
                n = max(1, int(np.hypot(*(b - a)) / 8))
                dense += [a + (b - a) * k / n for k in range(n + 1)]
        trail_tree = cKDTree(np.array(dense))

    def inside(x, y, pad=0):
        return x0 - pad <= x <= x1 + pad and y0 - pad <= y <= y1 + pad

    # --- The props there: the circuit's own vegetables, the plants (removed under the
    # pieces), the others (kept: the pieces find room round them)
    cleared = {prop_types.index(t) for t in CLEARED if t in prop_types}
    own, kept = [], []
    before = {CARROT: 0, BROCCOLI: 0}
    for p in props:
        if not inside(p[1], p[2], OUT + 120):
            continue
        if p[0] == soupprop and len(p) > 5 and p[5] in (CARROT, BROCCOLI):
            before[p[5]] += 1
            if inside(p[1], p[2]):
                own.append(p)
                continue
        if p[0] not in cleared:
            r = KEPT_RADIUS * scale_k * p[3] / 100
            kept.append((p[1], p[2], r if p[0] in (soupprop, mushroom) else
                         max(r, KEPT_MIN)))
    kept = np.array(kept, float).reshape(-1, 3)

    discs = []        # (x, y, crown radius): the pieces placed

    def free(kind, x, y, scale, spaced=True):
        """A carrot or a broccoli tree of this scale may stand at (x, y)"""
        crown = RADIUS[kind] * scale_k * scale / 100
        foot = FOOT[kind] * scale_k * scale / 100
        i, j = int(round(x / cell)), int(round(y / cell))
        if not (0 <= i < cols and 0 <= j < rows) or hard[j, i]:
            return False
        if not inside(x, y) and (fin["biome"][j, i] != forest or fin["circuit"][j, i]):
            return False
        d_track = track_tree.query([x, y])[0] - half
        if d_track < TRACK_KEEP + foot or (d_track < NEAR_TRACK and scale > NEAR_SCALE):
            return False
        if fin["road_dist"][j, i] * cell < ROAD_KEEP + foot:
            return False
        if math.hypot(x - site[0], y - site[1]) < SITE_KEEP + crown:
            return False
        d_pot = math.hypot(x - pot[0], y - pot[1])
        if d_pot < POT_CLEAR + crown * 0.5 or \
                (scale >= TIERS[0][2][0] - 20 and d_pot < POT_GIANT_CLEAR):
            return False
        for zone in zones:
            if zone_distance(zone, x, y) < zone_reach(zone) + ZONE_KEEP + foot + \
                    crown * 0.5:
                return False
        if trail_tree is not None and trail_tree.query([x, y])[0] < TRAIL_KEEP + foot:
            return False
        if len(kept) and (np.hypot(kept[:, 0] - x, kept[:, 1] - y) <
                          kept[:, 2] + foot + 4).any():
            return False
        if spaced and discs:
            d = np.array(discs)
            if (np.hypot(d[:, 0] - x, d[:, 1] - y) <
                    SPACING[0] * (d[:, 2] + crown) + SPACING[1]).any():
                return False
        return True

    out = []
    counts = {}

    def put(kind, x, y, scale, rot):
        crown = RADIUS[kind] * scale_k * scale / 100
        discs.append((x, y, crown))
        out.append([soupprop, int(round(x)), int(round(y)), int(scale),
                    int(round(rot)) % 360, CARROT if kind == "carrot" else BROCCOLI])

    # --- The circuit's own carrots and broccoli (its map's sprites): grown where they
    # stand, those on the anti-gravity section or by the pot taken away
    own_ids = {id(p) for p in own}
    for p in own:
        kind = "carrot" if p[5] == CARROT else "broccoli"
        scale = int(rng.uniform(*GROWN))
        if free(kind, p[1], p[2], scale, spaced=False):
            put(kind, p[1], p[2], scale, p[4])
            counts["grown"] = counts.get("grown", 0) + 1
        elif free(kind, p[1], p[2], p[3], spaced=False):
            put(kind, p[1], p[2], p[3], p[4])
            counts["as they were"] = counts.get("as they were", 0) + 1
        else:
            counts["taken away"] = counts.get("taken away", 0) + 1

    # --- The forest: the giants first, then the big ones, then the medium ones
    for name, wanted, broccoli_scale, carrot_scale in TIERS:
        placed = 0
        for _ in range(wanted * TRIES):
            if placed >= wanted:
                break
            x = rng.uniform(x0 - OUT, x1 + OUT)
            y = rng.uniform(y0 - OUT, y1 + OUT)
            kind = "broccoli" if rng.uniform() < BROCCOLI_SHARE else "carrot"
            scale = int(rng.uniform(*(broccoli_scale if kind == "broccoli"
                                      else carrot_scale)))
            rot = rng.uniform(0, 360)
            keep = rng.uniform()
            if not inside(x, y) and keep > OUT_KEEP:
                continue
            if free(kind, x, y, scale):
                put(kind, x, y, scale, rot)
                placed += 1
                counts[name] = counts.get(name, 0) + 1

    # --- The great pot on the knoll's level top, its ladle toward the start; the
    # heaps round it, the toadstools' ring at the top's edge
    out.append([soupprop, int(round(pot[0])), int(round(pot[1])), POT_SCALE,
                int(round(facing(*(site - pot)))) % 360, POT])
    discs.append((pot[0], pot[1], RADIUS["pot"] * scale_k * POT_SCALE / 100))
    n, ring, scales = HEAPS
    a0 = rng.uniform(0, 2 * math.pi)
    for k in range(n):
        a = a0 + k / n * 2 * math.pi
        scale = int(rng.uniform(*scales))
        x, y = pot + np.array([math.cos(a), math.sin(a)]) * ring
        out.append([soupprop, int(round(x)), int(round(y)), scale,
                    int(rng.uniform(0, 360)), HEAP])
        discs.append((x, y, RADIUS["heap"] * scale_k * scale / 100))
    n, ring, scales = TOADSTOOLS
    a0 = rng.uniform(0, 2 * math.pi)
    for k in range(n):
        a = a0 + (k + rng.uniform(-0.2, 0.2)) / n * 2 * math.pi
        scale = int(rng.uniform(*scales))
        x, y = pot + np.array([math.cos(a), math.sin(a)]) * ring * rng.uniform(0.94, 1.08)
        out.append([mushroom, int(round(x)), int(round(y)), scale,
                    int(rng.uniform(0, 360))])
        discs.append((x, y, RADIUS["toadstool"] * scale_k * scale / 100))

    # --- The plants and small things under the pieces removed, every one on the
    # anti-gravity section (and the pot's level top)
    d = np.array(discs)
    disc_tree = cKDTree(d[:, :2])
    reach = float(d[:, 2].max()) + 8

    def under(x, y):
        near = disc_tree.query_ball_point([x, y], reach)
        return any(math.hypot(x - d[k, 0], y - d[k, 1]) < d[k, 2] + 8 for k in near)

    def on_zone(x, y):
        return any(zone_distance(zone, x, y) < zone_reach(zone) + ZONE_KEEP
                   for zone in zones)

    total = len(props)
    rest = []
    for p in props:
        if id(p) in own_ids:
            continue
        if inside(p[1], p[2], OUT + 120):
            if on_zone(p[1], p[2]) or math.hypot(p[1] - pot[0], p[2] - pot[1]) < top:
                continue
            if p[0] in cleared and under(p[1], p[2]):
                continue
        rest.append(p)
    removed = total - len(rest) - len(own)
    after = {CARROT: before[CARROT] - sum(p[5] == CARROT for p in own),
             BROCCOLI: before[BROCCOLI] - sum(p[5] == BROCCOLI for p in own)}
    for p in out:
        if len(p) > 5 and p[5] in after:
            after[p[5]] += 1
    print("potage forest: the pot at (%d, %d); carrots %d -> %d, broccoli trees %d -> "
          "%d within %d px of the square (%s); %d plants removed" % (
              pot[0], pot[1], before[CARROT], after[CARROT], before[BROCCOLI],
              after[BROCCOLI], OUT + 120,
              ", ".join("%s %d" % kv for kv in counts.items()), removed))
    return rest + out
