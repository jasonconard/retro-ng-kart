"""
A player's idea: « Taïga : un village viking. » Skjaldvik, a Viking village in a
clearing of the taiga on the north shore of the forest's lake (around 13 300, 5 340:
the lake south-east of it, the mountain behind; Valhalla, its own circuit, 2 km to the
west). Its trail leaves the road west of it (trails.py, its gate's place) and ends
at its gate.

Two prop types, drawn in variants (hub-props.ts vikingVillageParts, vikingPropParts:
the prop's 6th number, a bit each):

- `vikingvillage`: a longhouse (1: log walls, dark thatch, crossed gables carved in
  dragon heads, its door at its front gable), the great hall (2: bigger, dark
  shingles, its doors open on the fire, painted shields under its eaves), the drakkar
  (4: Valhalla's longship afloat, moored beside the pier), the pier (8), the
  palisade's gate (16: two great posts carved in dragon heads, a lintel);
- `vikingprop`: a palisade's section (1: sharpened stakes, 36 model units along its
  x), a rack of painted round shields (2), barrels (4), the campfire (8, glowing), a
  brazier (16, glowing), a hide stretched on its frame (32), a woodpile (64), a
  runestone painted red (128).

The layout, in the village's own frame (u: from its centre toward the road the trail
leaves, TOWARD; v across it): the palisade on an ellipse (RADII px along u and v), in
sections of SECTION px (scale PALISADE_SCALE), open at the gate (u, its posts across)
and at a gap toward the lake (LAKE_TOWARD) down to the pier; the great hall in the
middle, its doors toward the gate; the square with the campfire between them (the main
street from the gate to the hall's doors kept free); HOUSES longhouses round the hall
(their doors toward it) in the arcs between the gate's street and the lake's gap, as
far out as they need to stay STREET px from every other building, and within the
palisade; braziers at the gate and the hall's doors, shield racks along the hall,
barrels, woodpiles and hides by the houses, runestones; the pier from the shore into
the lake, the drakkar moored alongside (its hull all on the water); a short dirt path
(pier_path: a trail, added after trails.py's) straight from the lake's gap down to the
pier's foot, the props on it taken away.

What stops the kart (island.ts SOLID_VARIANTS): the buildings, the drakkar, the gate's
posts, the palisade's sections and the small pieces; not the pier: a floor the kart
rolls on, as the swamp's boardwalks (pier_deck: the lake's points under it a bridge's
deck at its planks' height, the bank under its foot brought up to them; laid once
the drakkar is moored, its hull read on the lake as it was). The props in the
way (the taiga's trees, rocks, grass...) are taken away within the palisade (and
CLEAR px beyond it) and round the pier and the drakkar; the birds and butterflies
left flying.

Its glow (village_light): the campfire and the braziers light the ground round them
at night (as Valhalla's braziers).

Random numbers: `np.random.default_rng(SEED + 2670)` (the houses' sizes and turns, the
small pieces' turns). island1_map.py's place_props calls place_viking_village last
(after the dragon's skeleton): nothing else moved.
"""

import math

import numpy as np

from bridges import lay_walkway
from neon_rooftop import splash_light
from valhalla_hall import BRAZIER_PAD, BRAZIER_POWER, BRAZIER_SPREAD, BRAZIER_TINT

#: The village's centre (map px), the road its gate faces (the trail's way), a point in
#: the lake (its gap and pier toward it)
TARGET = (13300, 5340)
TOWARD = (11607, 5073)
LAKE_TOWARD = (13950, 5750)
#: The palisade's ellipse: its half axes (px) along u (toward the gate) and v
RADII = (212, 182)
#: The props drawn this much bigger (island1_map.py HUB_PROP_SCALE)
HUB_PROP_SCALE = 1.5
#: The scales (%): the palisade's sections, the gate, the hall, the houses (lowest,
#: highest), the pier and the drakkar, the small pieces
PALISADE_SCALE = 150
GATE_SCALE = 140
HALL_SCALE = 120
HOUSE_SCALE = (104, 116)
BOAT_SCALE = 100
SMALL_SCALE = (110, 130)
#: A palisade's section's length (model units, hub-props.ts VIKING_PROP.palisade), the
#: half openings (px along the ellipse) at the gate and at the lake's gap
SECTION_UNITS = 36
GATE_HALF = 32
LAKE_HALF = 36
#: The pieces' half extents (model units, island.ts SOLID_VARIANTS)
HOUSE_HALF = (8.6, 19.4)
HALL_HALF = (14.2, 30.4)
SHIP_HALF = (7.6, 33)
PIER_HALF = (4.5, 28)
PIER_SPAN = (-4, 52)
#: The pier's planks' height (model units, hub-props.ts VIKING_VILLAGE.pier.deck), the
#: share of a point's square (the engine reads the nearest point) the planks must cover
#: for it to be the deck (the points the planks' axis crosses always are: no gap along
#: it), the samples' step (px) measuring it, its clearance over the lake (px)
PIER_DECK = 1.4
PIER_DECK_SHARE = 0.5
PIER_DECK_STEP = 1
PIER_CLEARANCE = 1.5
#: The water and bridge bits (island1_map.py A_WATER, A_BRIDGE)
A_BITS = (16, 64)
#: The great hall: its centre along u (px from the village's centre)
HALL_AT = -15
#: The campfire: along u (px from the centre)
FIRE_AT = 92
#: The longhouses: how many, their angles kept this far (degrees) from the gate's
#: street and from the lake's gap, their first distance from the centre (px) and the
#: step out when one is in the way
HOUSES = 5
GATE_CLEAR = 52
LAKE_CLEAR = 30
HOUSE_RING = 118
HOUSE_STEP = 6
#: px: between two buildings at least (a street), from a building to the palisade
STREET = 30
WALL_GAP = 16
#: px: the props taken away beyond the palisade, round the pier and the drakkar
CLEAR = 22
#: The path to the pier: px it starts inside the lake's gap, px past the pier's foot,
#: px kept free of props each side of it (a trail's half and a margin)
PATH_IN = 24
PATH_ONTO = 6
PATH_CLEAR = 13 + 12
#: The props left (flying)
KEEP = {"birds", "butterflies"}
#: The variants' bits (hub-props.ts VIKING_VILLAGE.bits, VIKING_PROP.bits)
HOUSE, HALL, DRAKKAR, PIER, GATE = 1, 2, 4, 8, 16
STAKES, RACK, BARRELS, CAMPFIRE, BRAZIER, HIDE, WOODPILE, RUNESTONE = (
    1, 2, 4, 8, 16, 32, 64, 128)


def facing(d):
    """The rotation (degrees) turning a model's +y toward map direction d"""
    return math.degrees(math.atan2(-d[0], -d[1])) % 360


def along(t):
    """The rotation (degrees) laying a model's +x along map direction t"""
    return math.degrees(math.atan2(-t[1], t[0])) % 360


def model_axes(rot):
    """A prop's model +x and +y in map px (y down) for its rotation (degrees)"""
    r = math.radians(rot)
    return (math.cos(r), -math.sin(r)), (-math.sin(r), -math.cos(r))


def _unit(dx, dy):
    n = math.hypot(dx, dy) or 1.0
    return dx / n, dy / n


class Box:
    """An oriented rectangle (map px): its centre, its axes (the model's x, y), its
    half extents along them"""

    def __init__(self, x, y, rot, hx, hy):
        self.c = np.array([x, y], float)
        ex, ey = model_axes(rot)
        self.ax = (np.array(ex), np.array(ey))
        self.half = (hx, hy)

    def corners(self):
        (ex, ey), (hx, hy) = self.ax, self.half
        return [self.c + ex * hx * a + ey * hy * b for a, b in
                ((-1, -1), (1, -1), (1, 1), (-1, 1))]

    def apart(self, other, margin):
        """Whether the two are at least `margin` px apart along some axis"""
        for axis in self.ax + other.ax:
            p = [float(np.dot(q, axis)) for q in self.corners()]
            o = [float(np.dot(q, axis)) for q in other.corners()]
            if max(p) + margin <= min(o) or max(o) + margin <= min(p):
                return True
        return False

    def points(self, step=8):
        """Points over it (map px): its outline and inside, every `step` px"""
        (ex, ey), (hx, hy) = self.ax, self.half
        out = []
        for a in np.linspace(-hx, hx, max(2, int(2 * hx / step) + 1)):
            for b in np.linspace(-hy, hy, max(2, int(2 * hy / step) + 1)):
                out.append(self.c + ex * a + ey * b)
        return out


def village_pieces(fin, cell, seed):
    """Skjaldvik's pieces: [(type, x, y, scale, rot, hue)], their boxes (to clear the
    ground under), the palisade's ellipse (centre, u, v, radii)"""
    rng = np.random.default_rng(seed)
    h = fin["h"]
    rows, cols = h.shape
    wet = fin["water"] | fin["lava"]
    paved = fin["road"] | fin["bridge"]
    k = HUB_PROP_SCALE / 100

    def flag(mask, p):
        j = min(rows - 1, max(0, int(round(p[1] / cell))))
        i = min(cols - 1, max(0, int(round(p[0] / cell))))
        return bool(mask[j, i])

    c = np.array(TARGET, float)
    u = np.array(_unit(TOWARD[0] - c[0], TOWARD[1] - c[1]))
    v = np.array((-u[1], u[0]))
    A, B = RADII

    def local(a, b):
        return c + u * a + v * b

    def ellipse(theta):
        return local(A * math.cos(theta), B * math.sin(theta))

    def outward(theta):
        n = u * math.cos(theta) / A + v * math.sin(theta) / B
        return n / np.linalg.norm(n)

    def inside(p, margin=0.0):
        d = p - c
        a, b = float(np.dot(d, u)), float(np.dot(d, v))
        # (a point within `margin` px of the ellipse, inside: its radius scaled down)
        r = math.hypot(a / A, b / B)
        return r * (1 + margin / min(A, B)) <= 1

    pieces, boxes, buildings = [], [], []

    def put(kind, bit, p, scale, rot, half=None):
        pieces.append((kind, int(round(p[0])), int(round(p[1])), int(round(scale)),
                       int(round(rot)) % 360, bit))
        if half:
            box = Box(p[0], p[1], rot, half[0] * scale * k, half[1] * scale * k)
            boxes.append(box)
            return box
        return None

    # The lake's gap: its angle round the ellipse
    d = np.array(_unit(LAKE_TOWARD[0] - c[0], LAKE_TOWARD[1] - c[1]))
    lake_theta = math.atan2(float(np.dot(d, v)) / B, float(np.dot(d, u)) / A)

    # The palisade: the ellipse's arc lengths, the gate's and the lake's openings
    thetas = np.linspace(-math.pi, math.pi, 1441)
    pts = np.array([ellipse(t) for t in thetas])
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(pts, axis=0).T))])
    total = s[-1]

    def arc_at(theta):
        return float(np.interp(theta, thetas, s))

    def point_at(arc):
        arc %= total
        return np.array([np.interp(arc, s, pts[:, 0]), np.interp(arc, s, pts[:, 1])])

    gate_arc, lake_arc = arc_at(0.0), arc_at(lake_theta)
    section = SECTION_UNITS * PALISADE_SCALE * k
    openings = sorted([(gate_arc, GATE_HALF), (lake_arc, LAKE_HALF)])
    stakes = 0
    for n in range(2):
        (a0, h0), (a1, h1) = openings[n], openings[(n + 1) % 2]
        start = a0 + h0
        end = a1 - h1 + (total if n == 1 else 0)
        count = max(1, int(math.ceil((end - start) / section)))
        step = (end - start) / count
        for m in range(count):
            p0, p1 = point_at(start + m * step), point_at(start + (m + 1) * step)
            mid = (p0 + p1) / 2
            t = np.array(_unit(*(p1 - p0)))
            out = mid - c
            n_out = np.array((t[1], -t[0]))
            if np.dot(n_out, out) < 0:
                n_out = -n_out
            if flag(wet | paved, mid):
                continue
            # (its +y outward: its rails inside)
            rot = along((-n_out[1], n_out[0]))
            box = put("vikingprop", STAKES, mid, PALISADE_SCALE, rot,
                      (SECTION_UNITS / 2, 1.6))
            buildings.append(box)
            stakes += 1

    # The gate: its posts across the ellipse at angle 0, its +y outward
    gate_p = ellipse(0.0)
    gate_out = outward(0.0)
    put("vikingvillage", GATE, gate_p, GATE_SCALE, facing(gate_out))

    # The great hall in the middle, its doors toward the gate
    hall_p = local(HALL_AT, 0)
    hall = put("vikingvillage", HALL, hall_p, HALL_SCALE, facing(u), HALL_HALF)
    buildings.append(hall)
    hall_front = HALL_AT + HALL_HALF[1] * HALL_SCALE * k

    # The longhouses round it, in the arcs between the gate's street and the lake's gap
    def angle_ok(theta):
        def gap(a, b):
            return abs((a - b + math.pi) % (2 * math.pi) - math.pi)
        return gap(theta, 0) > math.radians(GATE_CLEAR) and \
            gap(theta, lake_theta) > math.radians(LAKE_CLEAR)

    free = [t for t in np.radians(np.arange(0, 360, 1.0)) if angle_ok(t)]
    houses = []
    spots = [free[int((n + 0.5) * len(free) / HOUSES)] for n in range(HOUSES)]
    for theta in spots:
        theta += math.radians(rng.uniform(-6, 6))
        scale = rng.uniform(*HOUSE_SCALE)
        hx, hy = HOUSE_HALF[0] * scale * k, HOUSE_HALF[1] * scale * k
        radial = np.array(_unit(*(local(math.cos(theta), math.sin(theta)) - c)))
        placed = None
        for r in np.arange(HOUSE_RING, max(A, B), HOUSE_STEP):
            p = c + radial * r
            # (its door toward the hall, turned a little)
            rot = facing(-radial) + rng.uniform(-4, 4)
            box = Box(p[0], p[1], rot, hx, hy)
            if not all(box.apart(o, STREET if o in buildings[stakes:] or o is hall
                                 else WALL_GAP) for o in buildings):
                continue
            if not all(inside(q, WALL_GAP) for q in box.corners()):
                break
            if any(flag(wet | paved, q) for q in box.points()):
                break
            placed = (p, rot, scale)
            break
        if placed is None:
            continue
        p, rot, scale = placed
        box = put("vikingvillage", HOUSE, p, scale, rot, HOUSE_HALF)
        buildings.append(box)
        houses.append((p, rot, scale, box))

    # The small pieces: kept off the buildings, the main street, the lake's way
    smalls = []
    street = Box(*local((hall_front + A) / 2, 0), facing(u), 22, (A - hall_front) / 2)
    lake_gap = ellipse(lake_theta)
    lake_way = Box(*((hall_p + lake_gap) / 2), facing(lake_gap - hall_p), 20,
                   float(np.linalg.norm(lake_gap - hall_p)) / 2)

    def small(bit, p, rot, half, scale=None, in_street=False):
        scale = scale or rng.uniform(*SMALL_SCALE)
        box = Box(p[0], p[1], rot, half[0] * scale * k, half[1] * scale * k)
        if not inside(p, 14) or any(flag(wet | paved, q) for q in box.points(6)):
            return False
        if not all(box.apart(o, 4) for o in buildings + smalls):
            return False
        if not in_street and not (box.apart(street, 0) and box.apart(lake_way, 0)):
            return False
        put("vikingprop", bit, p, scale, rot)
        boxes.append(box)
        smalls.append(box)
        return True

    # (the campfire on the square, braziers at the gate and the hall's doors)
    small(CAMPFIRE, local(FIRE_AT, 0), rng.uniform(0, 360), (4.2, 7.8), 120,
          in_street=True)
    gate_t = np.array((-gate_out[1], gate_out[0]))
    for side in (-1, 1):
        small(BRAZIER, gate_p - gate_out * 26 + gate_t * side * 38, 0, (2.4, 2.4), 130)
        small(BRAZIER, local(hall_front + 12, side * 30), 0, (2.4, 2.4), 125)
    # (shield racks along the hall, facing out)
    for side in (-1, 1):
        for a in (-40, 12):
            p = local(HALL_AT + a, side * (HALL_HALF[0] * HALL_SCALE * k + 12))
            small(RACK, p, facing(v * side), (7, 1.6))
    # (by each house: barrels beside its door, a woodpile along a wall, a hide or two)
    for n, (p, rot, scale, box) in enumerate(houses):
        ex, ey = (np.array(a) for a in model_axes(rot))
        hx, hy = box.half
        side = 1 if rng.random() < 0.5 else -1
        small(BARRELS, p + ey * (hy + 9) + ex * side * (hx + 2), rng.uniform(0, 360),
              (3.2, 3.2))
        small(WOODPILE, p + ex * -side * (hx + 9) - ey * hy * 0.3, facing(ex * -side),
              (3.2, 1.8))
        if n % 2 == 0:
            small(HIDE, p + ex * side * (hx + 14) - ey * hy * 0.4, along(ey),
                  (4.6, 0.8))
    # (the runestones: one by the gate inside, one on the square)
    small(RUNESTONE, gate_p - gate_out * 60 + gate_t * 52, facing(-gate_out),
          (2.8, 1), 140)
    small(RUNESTONE, local(FIRE_AT + 10, 62), facing(-v), (2.8, 1), 130)
    # (a few more barrels and hides between the houses)
    for _ in range(40):
        if sum(1 for q in pieces if q[0] == "vikingprop" and q[5] in (BARRELS, HIDE)) \
                >= len(houses) + 6:
            break
        a, b = rng.uniform(-0.8, 0.8) * A, rng.uniform(-0.8, 0.8) * B
        bit = BARRELS if rng.random() < 0.6 else HIDE
        small(bit, local(a, b), rng.uniform(0, 360),
              (3.2, 3.2) if bit == BARRELS else (4.6, 0.8))

    # The pier from the shore into the lake, the drakkar moored alongside
    shore = None
    for t in np.arange(0, 900, 4):
        q = lake_gap + d * t
        if flag(wet, q):
            shore = lake_gap + d * max(0, t - 10)
            break
    boats = 0
    if shore is not None:
        rot = facing(d)
        ex, ey = (np.array(a) for a in model_axes(rot))
        pier_mid = shore + ey * (PIER_SPAN[0] + PIER_SPAN[1]) / 2 * BOAT_SCALE * k
        pier_box = Box(*pier_mid, rot, PIER_HALF[0] * BOAT_SCALE * k,
                       PIER_HALF[1] * BOAT_SCALE * k)
        tip = shore + ey * PIER_SPAN[1] * BOAT_SCALE * k
        if flag(wet, tip) and not flag(paved, tip):
            put("vikingvillage", PIER, shore, BOAT_SCALE, rot)
            pier_piece = pieces[-1]
            boxes.append(pier_box)
            boats += 1
            # (the drakkar beside it, its prow out: its whole hull on the water)
            for out in np.arange(40, 110, 5):
                for side in (1, -1):
                    p = shore + ey * out + ex * side * (
                        (PIER_HALF[0] + SHIP_HALF[0]) * BOAT_SCALE * k + 3)
                    ship = Box(*p, rot, SHIP_HALF[0] * BOAT_SCALE * k,
                               SHIP_HALF[1] * BOAT_SCALE * k)
                    if all(flag(wet, q) and not flag(paved, q) for q in ship.points(6)):
                        put("vikingvillage", DRAKKAR, p, BOAT_SCALE, rot, SHIP_HALF)
                        boats += 1
                        break
                else:
                    continue
                break
            # (its deck once the drakkar is moored: its hull read on the lake as it was)
            # (on the model's real axis: its foot and turn as put, rounded)
            foot, turn = pier_piece[1:3], pier_piece[4]
            print("viking village: the pier's deck, %d points" % pier_deck(
                fin, cell, np.array(foot, float), np.array(model_axes(turn)[1]), k))
    print("viking village: %d pieces round (%d, %d): %d houses, %d palisade sections, "
          "%d small pieces, %s" % (
              len(pieces), c[0], c[1], len(houses), stakes, len(smalls),
              "pier and drakkar" if boats == 2 else "pier" if boats else "no pier"))
    return pieces, boxes, (c, u, v, (A, B))


def pier_deck(fin, cell, foot, ey, k):
    """The pier as a floor (as swamp_glow.py's boardwalks): the points under its planks
    from its foot (map px) along `ey` (its model's +y) out to its tip, as wide as the
    planks (pier_strip); the lake's points in it a bridge's deck at the planks' height
    (the prop stands on the ground at its foot), the bank's lower points in it brought
    up to them (no step onto it). Returns the deck's points' count."""
    h = fin["h"]
    rows, cols = h.shape
    j = min(rows - 1, max(0, int(round(foot[1] / cell))))
    i = min(cols - 1, max(0, int(round(foot[0] / cell))))
    strip = pier_strip(h.shape, cell, foot, ey, k)
    water = strip & fin["water"] & ~fin["lava"]
    level = float(np.median(h[water])) if water.any() else float(h[j, i])
    floor = max(float(h[j, i]) + PIER_DECK * BOAT_SCALE * k, level + PIER_CLEARANCE)
    deck = lay_walkway(fin, A_BITS, water, np.full(h.shape, floor))
    bank = strip & ~deck & ~fin["water"] & ~fin["lava"] & (h < floor)
    h[bank] = floor
    return int(deck.sum())


def pier_strip(shape, cell, foot, ey, k):
    """The points (a mask) the engine reads under the planks (each point's square, the
    nearest point's): those whose square the planks cover PIER_DECK_SHARE of at least,
    and those the planks' axis crosses (no gap along it)"""
    ex = np.array((-ey[1], ey[0]))
    half = PIER_HALF[0] * BOAT_SCALE * k
    y0, y1 = (y * BOAT_SCALE * k for y in PIER_SPAN)
    step = PIER_DECK_STEP
    a, b = np.meshgrid(np.arange(y0, y1 + step / 2, step),
                       np.arange(-half, half + step / 2, step))
    px = foot[0] + ey[0] * a + ex[0] * b
    py = foot[1] + ey[1] * a + ex[1] * b
    I = np.clip(np.round(px / cell).astype(int), 0, shape[1] - 1)
    J = np.clip(np.round(py / cell).astype(int), 0, shape[0] - 1)
    count = np.zeros(shape)
    np.add.at(count, (J, I), 1)
    mask = count * step * step >= PIER_DECK_SHARE * cell * cell
    axis = np.abs(b) < step / 2
    mask[J[axis], I[axis]] = True
    return mask


def _lake_gap():
    """The palisade's gap toward the lake (px) and the way to the lake (unit)"""
    c = np.array(TARGET, float)
    u = np.array(_unit(TOWARD[0] - c[0], TOWARD[1] - c[1]))
    v = np.array((-u[1], u[0]))
    A, B = RADII
    d = np.array(_unit(LAKE_TOWARD[0] - c[0], LAKE_TOWARD[1] - c[1]))
    theta = math.atan2(float(np.dot(d, v)) / B, float(np.dot(d, u)) / A)
    return c + u * A * math.cos(theta) + v * B * math.sin(theta), d


def pier_path(props, prop_types):
    """The path from the palisade's lake gap to the pier's foot: a px polyline (a
    trail), None without the pier"""
    if "vikingvillage" not in prop_types:
        return None
    kind = prop_types.index("vikingvillage")
    pier = next((p for p in props if p[0] == kind and len(p) > 5 and p[5] == PIER), None)
    if pier is None:
        return None
    gap, d = _lake_gap()
    a = gap - d * PATH_IN
    b = np.array(pier[1:3], float) + d * PATH_ONTO
    n = max(2, int(math.ceil(np.hypot(*(b - a)) / 16)) + 1)
    return [[int(round(x)), int(round(y))] for x, y in np.linspace(a, b, n)]


def place_viking_village(fin, names, props, prop_types, cell, seed):
    """The props with Skjaldvik added (those in its way taken away)"""
    pieces, boxes, (c, u, v, (A, B)) = village_pieces(fin, cell, seed)

    def in_way(p):
        if prop_types[p[0]] in KEEP:
            return False
        d = np.array((p[1], p[2]), float) - c
        a, b = float(np.dot(d, u)), float(np.dot(d, v))
        if math.hypot(a / (A + CLEAR), b / (B + CLEAR)) <= 1:
            return True
        return any(not box.apart(Box(p[1], p[2], 0, 1, 1), CLEAR) for box in boxes
                   if np.hypot(*(box.c - (p[1], p[2]))) < 160)

    # (and on the path to the pier: from the lake's gap to the pier's foot)
    gap, d = _lake_gap()
    pier = next((q for q in pieces if q[5] == PIER and q[0] == "vikingvillage"), None)
    a = gap - d * PATH_IN
    b = np.array(pier[1:3], float) + d * PATH_ONTO if pier else a

    def on_path(p):
        q = np.array((p[1], p[2]), float) - a
        t = float(np.clip(np.dot(q, b - a) / max(np.dot(b - a, b - a), 1e-9), 0, 1))
        return np.hypot(*(q - (b - a) * t)) < PATH_CLEAR + 6 * p[3] / 100

    near = [p for p in props if abs(p[1] - c[0]) < 700 and abs(p[2] - c[1]) < 700]
    gone = {id(p) for p in near if in_way(p) or
            (prop_types[p[0]] not in KEEP and on_path(p))}
    kept = [p for p in props if id(p) not in gone]
    print("viking village: %d props taken away" % len(gone))
    return kept + [[prop_types.index(t), x, y, scale, rot, hue]
                   for t, x, y, scale, rot, hue in pieces]


def village_light(props, prop_types, cell, exposure, strongest):
    """The light Skjaldvik's campfire and braziers cast round them (as
    valhalla_hall.py's brazier_light) and its box; (None, None) without them"""
    if "vikingprop" not in prop_types:
        return None, None
    kind = prop_types.index("vikingprop")
    return splash_light(
        [(p[1], p[2], BRAZIER_TINT, BRAZIER_POWER * (1.4 if p[5] == CAMPFIRE else 1),
          BRAZIER_SPREAD * p[3] / 130 * (1.3 if p[5] == CAMPFIRE else 1))
         for p in props if p[0] == kind and len(p) > 5 and p[5] in (CAMPFIRE, BRAZIER)],
        cell, exposure, strongest, BRAZIER_PAD)
