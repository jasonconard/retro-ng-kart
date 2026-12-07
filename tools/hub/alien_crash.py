"""
The alien ship's crash site, in the desert's impact crater (ALIEN_CRATER in
island1_map.py). The race `alien-ship` is an interior: it is not laid into the island
(as the Jungle Volcanique is), it is entered by a teleport pad.

- the crater: its bowl and rim (island1_map.generate), the dunes and the mesas faded
  out of it (`crater_calm`: a smooth bowl, the dunes back beyond the rim), the furrow
  the ship ploughed coming in from the east-north-east (`carve_furrow`: a groove
  deepening toward the ship, its banks of sand pushed up on each side, the rim broken
  where it crosses it);
- the ship (`alienship`, hub-props.ts) on the bowl's floor, nose down in the sand
  toward where it slid, its back raised; pieces of its hull (`aliendebris`, tinted per
  variant) strewn along the furrow, around it and before the crater (what fell off on
  the way in); rocks and pebbles thrown up on the furrow's banks;
- the teleport pad on the rim (the race's site: island.json's site `entry: "pad"`,
  hub-markers.ts draws the pad instead of an arch, the race starts when the kart
  drives onto it), a small plateau under it, a spur road down to the desert road,
  which skirts the crater to the south (`crash_layout`: the pad and the junction).

island1_map.py's place_props calls place_crash first (before the ruins): its own random
numbers, the crater and the furrow marked in `taken` (the ruins, the desert's sites,
the plants and the small things keep out).
"""

import math

import numpy as np

#: The teleport pad on the crater's rim: its direction from the centre (map degrees:
#: 0 east, 90 south), its distance (crater radii)
PAD_ANGLE = 92
PAD_RR = 1.02
#: The pad's plateau (cells): flat within the first, blended out to the second
PAD_FLAT = (6, 15)
#: px around the pad without debris
PAD_CLEAR = 200
#: The desert road's junction south of the crater (crater radii from its centre): the
#: road skirts the rim there, the pad's spur road meets it
JUNCTION_ANGLE = 95
JUNCTION_RR = 1.5
#: The ship came in from this direction (map degrees), its furrow from this far
#: (crater radii) down to its end under the ship
FURROW_ANGLE = -22
FURROW_FROM = 2.8
FURROW_TO = 0.3
#: The furrow's depth (height units, 900 px each) at its start and at the ship, its
#: half width (cells) there; its banks this high (share of the depth)
FURROW_DEPTH = (0.008, 0.03)
FURROW_HALF = (2.5, 7.0)
FURROW_BANK = 0.4
#: The ship's hull radius (model units, as SOLID_PROPS in island.ts)
SHIP_RADIUS = 74
#: Debris: along the furrow, around the ship, fallen before the crater; their tints
DEBRIS = {"furrow": 16, "ship": 14, "before": 6}
DEBRIS_TINTS = 4
#: Rocks and pebbles on the furrow's banks, boulders before the ship's nose
BANK_ROCKS = 18
BANK_PEBBLES = 12
NOSE_BOULDERS = 4
#: The pebbles' tints (hub-props.ts DETAIL_TINTS: sand-coloured, pale)
PEBBLE_TINTS = (1, 4)
#: The crater's cells kept free of the other props (crater radii)
CRATER_TAKEN = 1.45


def facing(dx, dy):
    """As island1_map.facing: the rotation turning a model's front toward (dx, dy)"""
    return math.degrees(math.atan2(-dx, -dy)) % 360


def crash_layout(crater, w, h):
    """The pad and the road's junction (fractions of the box), from the crater (its
    centre: fractions; its radius: a fraction of the width), the grid's w x h"""
    cx, cy = crater["center"]
    r = crater["radius"] * w  # cells

    def at(angle, rr):
        a = math.radians(angle)
        return (cx + rr * r * math.cos(a) / w, cy + rr * r * math.sin(a) / h)

    return at(PAD_ANGLE, PAD_RR), at(JUNCTION_ANGLE, JUNCTION_RR)


def crater_calm(rr, floor=0.0):
    """The dunes' and the mesas' share left at rr crater radii: none in the bowl (at
    least `floor`), back beyond the rim"""
    t = np.clip((rr - 1.05) / 0.65, 0, 1)
    return floor + (1 - floor) * t * t * (3 - 2 * t)


def _furrow_frame(x, y, centre, radius):
    """Along the furrow (from its end under the ship, toward where the ship came from)
    and across it, from (x, y) (the centre's units), its length"""
    a = math.radians(FURROW_ANGLE)
    ux, uy = math.cos(a), math.sin(a)
    ex, ey = centre[0] + ux * FURROW_TO * radius, centre[1] + uy * FURROW_TO * radius
    vx, vy = x - ex, y - ey
    return vx * ux + vy * uy, -vx * uy + vy * ux, (FURROW_FROM - FURROW_TO) * radius


def carve_furrow(height, xx, yy, centre, radius):
    """The furrow carved into the heights (height units, cells: `centre`, `radius`)"""
    along, across, length = _furrow_frame(xx, yy, centre, radius)
    t = np.clip(along / length, 0, 1)  # 0 at the ship, 1 at the start
    half = FURROW_HALF[1] + (FURROW_HALF[0] - FURROW_HALF[1]) * t
    depth = FURROW_DEPTH[1] + (FURROW_DEPTH[0] - FURROW_DEPTH[1]) * t
    # (faded in at its start, rounded off under the ship)
    fade = np.clip((length * 1.06 - along) / (length * 0.12), 0, 1) * \
        np.clip((along + half) / half, 0, 1)
    d = np.abs(across) / half
    groove = np.clip(1 - d * d, 0, None) ** 1.5
    # (the banks lumpy: heaps of sand pushed aside)
    lumps = 0.75 + 0.25 * np.sin(along * 0.45) * np.cos(along * 0.17 + np.sign(across))
    bank = np.exp(-((d - 1.35) / 0.45) ** 2) * FURROW_BANK * lumps
    return height + depth * fade * (bank - groove)


def place_crash(fin, taken, prop_types, cell, centre, radius, pad, scale_k, seed):
    """[type, x, y, scale, rot(, tint)] for the ship, its debris and the rocks thrown
    up (`centre`, `pad`: px; `radius`: the crater's, px; `scale_k`: the props drawn
    this much bigger); the crater and the furrow marked in `taken`"""
    rng = np.random.default_rng(seed)
    h = fin["h"]
    H, W = h.shape
    hard = fin["water"] | fin["lava"] | fin["road"] | fin["bridge"] | fin["circuit"]
    cx, cy = centre
    a = math.radians(FURROW_ANGLE)
    ux, uy = math.cos(a), math.sin(a)  # toward where the ship came from
    nx, ny = -uy, ux
    ship_r = SHIP_RADIUS * scale_k
    out = []

    def free(x, y):
        j = min(H - 1, max(0, int(round(y / cell))))
        i = min(W - 1, max(0, int(round(x / cell))))
        return not hard[j, i] and math.hypot(x - cx, y - cy) > ship_r + 24 and \
            math.hypot(x - pad[0], y - pad[1]) > PAD_CLEAR

    def put(kind, x, y, scale, rot, tint=None):
        if not free(x, y):
            return False
        prop = [prop_types.index(kind), int(x), int(y), int(scale), int(rot) % 360]
        out.append(prop + ([int(tint)] if tint is not None else []))
        return True

    # The ship, its nose toward where it slid (away from the furrow)
    out.append([prop_types.index("alienship"), int(cx), int(cy), 100,
                int(facing(-ux, -uy))])

    def on_furrow(t, offset):
        """A point of the furrow: t from the ship (0) to its start (1), offset across
        (its half widths there)"""
        d = (FURROW_TO + (FURROW_FROM - FURROW_TO) * t) * radius
        half = (FURROW_HALF[1] + (FURROW_HALF[0] - FURROW_HALF[1]) * t) * cell
        return cx + ux * d + nx * offset * half, cy + uy * d + ny * offset * half

    def scatter(count, where, kind, scales, tints=None):
        """`count` props of a kind (fewer where there is no room), their tint drawn
        from `tints`"""
        for _ in range(count * 4):
            if count <= 0:
                break
            x, y = where()
            tint = rng.choice(tints) if tints else None
            if put(kind, x, y, rng.uniform(*scales), rng.uniform(0, 360), tint):
                count -= 1

    # Debris: in and along the furrow (more near the ship), around the ship in the
    # bowl, fallen before the crater on the way in
    scatter(DEBRIS["furrow"], lambda: on_furrow(rng.uniform(0, 1) ** 1.6,
                                                rng.uniform(-1.2, 1.2)),
            "aliendebris", (55, 110), range(DEBRIS_TINTS))

    def around():
        ang = rng.uniform(0, 2 * math.pi)
        d = rng.uniform(ship_r + 40, radius * 0.8)
        return cx + math.cos(ang) * d, cy + math.sin(ang) * d

    scatter(DEBRIS["ship"], around, "aliendebris", (50, 105), range(DEBRIS_TINTS))
    scatter(DEBRIS["before"], lambda: (lambda d, o: (cx + ux * d + nx * o,
                                                     cy + uy * d + ny * o))(
        rng.uniform(FURROW_FROM, FURROW_FROM * 1.45) * radius,
        rng.uniform(-160, 160)), "aliendebris", (50, 95), range(DEBRIS_TINTS))
    # Rocks and pebbles thrown up on the banks; boulders heaped before the nose
    scatter(BANK_ROCKS, lambda: on_furrow(rng.uniform(0, 0.9),
                                          rng.choice([-1, 1]) * rng.uniform(1.2, 1.6)),
            "rock", (50, 105))
    scatter(BANK_PEBBLES, lambda: on_furrow(rng.uniform(0, 1),
                                            rng.uniform(-1.5, 1.5)),
            "pebbles", (80, 130), PEBBLE_TINTS)

    def nose():
        ang = math.atan2(-uy, -ux) + rng.uniform(-0.7, 0.7)
        d = ship_r + rng.uniform(30, 90)
        return cx + math.cos(ang) * d, cy + math.sin(ang) * d

    scatter(NOSE_BOULDERS, nose, "boulder", (60, 95))

    # The crater and the furrow: no other prop there
    yy, xx = np.mgrid[0:H, 0:W]
    px, py = xx * cell + 0.0, yy * cell + 0.0
    taken |= np.hypot(px - cx, py - cy) < CRATER_TAKEN * radius
    along, across, length = _furrow_frame(px, py, centre, radius)
    taken |= (along > -radius * 0.2) & (along < length * 1.1) & \
        (np.abs(across) < FURROW_HALF[1] * cell * 2.2)
    taken |= np.hypot(px - pad[0], py - pad[1]) < PAD_CLEAR
    counts = {}
    for p in out:
        counts[prop_types[p[0]]] = counts.get(prop_types[p[0]], 0) + 1
    print("alien crash: ship (%d, %d), pad (%d, %d) (%s)" % (
        cx, cy, pad[0], pad[1], ", ".join("%s %d" % kv for kv in sorted(counts.items()))))
    return out
