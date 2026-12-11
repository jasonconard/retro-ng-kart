"""
Dédale Ninja's castle laid into the island with its relief (circuits.py: its spec's
`castle`): its terraces set on the island's points, its moat the island's water, a
causeway across it for the spur road, and the pieces of its map's models that the hub
draws its own way, on the relief as laid, as props of the island.

The relief (`relief`, before the square is stamped): the race's heightmap is precise
(its faces 24 px deep, its stone base 32), the island's points 16 px apart; sampled as
they are, a floor's face would be a slope of any height where a wall stands. So off
the road and its covered parts (the race's heights kept there: its ramps, stairs and
chute, the walls of its corridors), the floors are terraces on the island's lattice:
a point is on floor f when its distance to the keep (the larger of its x and y
offsets) is at most the floor's edge + EDGE_SNAP, so the step from a floor to the
one below always falls between two rows (or columns) of points, the lower one within
(edge + 8, edge + 24] px of the keep: the race's face's foot, its wall standing there
(that lower row never raised to the road's floor where only the road's curb passes the
upper one: a floor's lip, no step out of the face).
Round the stone base, its foot is the moat's water on three sides (from the first
row of points off the base), the court's gravel on the court's side. The chute's deck
is the road's height out to CHUTE_DECK px past its curb (its rails on it). Every dry point
next to the water at least BANK over it. The spur road crosses the moat on a causeway
(its ground the court's, no water within CAUSEWAY px of its centreline) and its road
bit is set in the square.

Its pieces (`lay_castle`, after the square is stamped and eased):

- the floors' faces (`castlewall` 1: a white wall with dark timbers and windows on the
  lower floor's row of points, its tiled roof up over the step to the upper floor's,
  its front +y out of the castle), FACE_LENGTH px sections along each side between the
  corners (the end of its eave at a corner turned up: `castlewall` 32 at its -x end,
  64 at its +x end), none where the road or its covered parts come within FACE_CLEAR
  px; each floor's FACE_LIFT px higher than the one under it (its wall's foot down
  in the ground: the floors stepping up clearly from the court, where only a floor's
  rise less its setback would show over the roof in front of it);
- a face with nothing over the upper floor (`castlewall` 256: a gallery's dark
  timber wall carried down as a skirt over the top of the bank, its top boarded back
  to the upper floor's row; laid on the lower row as a face is, hub-props.ts
  NINJA_FLUSH) along a floor's lip (`relief`: the road on the upper floor's edge, a
  face's roof would lie over its lane; the top of the bank between the two rows
  showed bare and brown under the chicane's gallery, x 6 080 to 6 192, y 5 504 to
  5 520, its stone below as on either side), from a cell before its first point to
  a cell past its last, FACE_LENGTH px sections or so; no solid;
- the stone base (`castlewall` 2: its coping from the first floor's row of points out
  over the step, its battered face down into the moat or the court), the same way;
- the parapets (`castlewall` 4) on the first, third and fourth floors' edges, PARAPET_IN
  px inside their row of points, where the race's own run (with its gaps over the moat
  and its cuts for the road) passes within PARAPET_NEAR px;
- the covered galleries over the stairs and the north corridor (`castlewall` 8, a paper
  lantern under every other one, 16), sections along the race's gallery's axis every
  GALLERY_STEP px, leaning with the road (island.ts SLOPED_PROPS); their ceiling 26 px
  over the road, the camera (8 px up) under it; a portal at each end (`castlekeep` 32);
- the chute's rails (`castlewall` 128: the race's `castle-rail`, a section from each
  post to the next, leaning with them, lifted to the road's height: its posts' tops),
  their timber skirt down over the floors under the chute;
- the corner turrets (`castlekeep` 64, two storeys) on the floors' corners, TURRET_IN
  px in from their last points, where nothing of the race's road or walls comes within
  TURRET_CLEAR px of them: the castle's tiers stepping up to its keep from the court;
- the keep on the summit (`castlekeep` 1, five storeys, a landmark seen from afar), the
  gates over the road (`castlekeep` 2), the nobori banners (`castlekeep` 4, 8, 16 by
  colour), the finish banner across the road (Frost Peak's, `frostrun` 16, as in the
  race: frost_run.py FINISH).

No trap is laid (the hub's castle is still: its pendulums, trapdoors, shuriken and
flames are the race's). Its cherry trees, pines, stone lanterns, rocks and paper
lanterns are the circuit's other models (circuits.py MODEL_TYPES, VARIANT_TYPES,
SPRITE_TYPES), turned by position here (local_random: SEED + 2069).

Sizes: the map's px, the hub's model units being 1.5 px at scale 100 (HUB_PROP_SCALE):
hub-props.ts builds these pieces in the race's px, laid at 100 / 1.5 %.
"""

import math
import os
import sys

import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

from footings import facet_heights
from local_random import local_uniform

TOOLS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")

#: The map's models laid here (circuits.py skips them)
CASTLE_TYPES = {"castle-face", "castle-parapet", "castle-gallery", "castle-gate",
                "castle-keep", "castle-rail", "castle-nobori", "frost-arch"}
#: `castlewall`'s variants (bits; its slope code above SLOPE_SPAN: island.ts
#: SLOPED_PROPS)
FACE, BASE, PARAPET, GALLERY, LANTERN, TIP_LEFT, TIP_RIGHT = 1, 2, 4, 8, 16, 32, 64
#: (the chute's rails' sections, hub-props.ts)
RAIL = 128
#: (a face with nothing over the upper floor, along a floor's lip)
FLUSH = 256
SLOPE_SPAN = 512
#: `castlekeep`'s: the keep, a gate, the banners by their colour, a gallery's portal,
#: a corner turret
KEEP, GATE, PORTAL, TURRET = 1, 2, 32, 64
NOBORI = {"#c8322c": 4, "#f0e8d8": 8, "#2a2a3a": 16}
#: frostrun's finish banner (frost_run.py), its span at 100 % (px)
FINISH, FINISH_SPAN = 16, 104
#: A sloped prop's hue codes (island.ts): grade (hundredths) + SLOPE_ZERO, plus
#: SLOPE_CODES x (lift in tenths of px + LIFT_ZERO)
SLOPE_ZERO, SLOPE_CODES, LIFT_ZERO = 64, 128, 32
#: The pieces' scale for the race's px (%: the hub draws its props 1.5 bigger)
PX = 100 / 1.5
#: px: a floor's points within its edge + this (its terrace)
EDGE_SNAP = 8
#: px: a dry point next to the water at least this much over it
BANK = 3
#: px: the causeway's half width (no water there: the spur road's ribbon's edge, 26 px,
#: and a cell beyond it, the facets under it; 40 left a water point under them, the
#: edge diving to the moat at (6 298, 4 287)), the spur road's bit in the square
CAUSEWAY = 48
SPUR_ROAD = 28
#: px: the court's props kept this far from the spur road's centreline
SPUR_CLEAR = 44
#: px: a face's and the base's sections (hub-props.ts NINJA_FACE.length), the road
#: (or the walls of its covered parts) never within FACE_CLEAR px of one
FACE_LENGTH = 32
FACE_CLEAR = 6
#: px: a parapet's section (hub-props.ts NINJA_PARAPET.length), inside its floor's
#: row of points, kept where the race's runs pass this near
PARAPET_LENGTH = 24
PARAPET_IN = 3
PARAPET_NEAR = 8
#: px: a corner turret's middle in from its floor's corner (its last points), the
#: race's road and walls never within TURRET_CLEAR px of it (its foot 15 px a side)
TURRET_IN = 4
TURRET_CLEAR = 22
#: Their scale (hub-props.ts NINJA_TURRET at 100 %)
TURRET_SCALE = 1.25
#: px: a face lifted this much more than the floor's under it (hub-props.ts
#: NINJA_FACE.foot: its wall's foot this far down twice)
FACE_LIFT = 16
#: px: a gallery's section (hub-props.ts CASTLE_GALLERY.length) laid every so many px
#: (overlapping), its half width at 100 % (between its walls)
GALLERY_LENGTH = 24
GALLERY_STEP = 16
GALLERY_HALF = 33
#: px: a gate's span between its posts at 100 % (hub-props.ts CASTLE_GATE_SPAN)
GATE_SPAN = 80
#: px: a rail's section at 100 % (hub-props.ts NINJA_RAIL.length)
RAIL_LENGTH = 16
#: px: the chute's deck (the road's height) out to this past its curb (relief)
CHUTE_DECK = 16

#: px: the hub's ribbon at most this far past a floor's last row of points drawn in
#: (ribbon_on_floors: its curb's width and a px, the lane itself never past the row
#: where the relief leaves the lip to the floor below), to LIP_CLEAR px inside it
LIP_OVER = 6
LIP_CLEAR = 1

_CASTLE = {}


def castle():
    """The race's builder (tools/ninja_castle_map.py) and its build (cached)"""
    if "mod" not in _CASTLE:
        if TOOLS not in sys.path:
            sys.path.insert(0, TOOLS)
        import ninja_castle_map as mod
        _CASTLE["mod"] = mod
        _CASTLE["t"] = mod.build()
    return _CASTLE["mod"], _CASTLE["t"]


def _turned(spec, size):
    """The castle's keep in the island (px) and the court's side (a unit vector, the
    island's x, y): the map's south turned"""
    mod, _ = castle()
    turns = spec["turns"] % 4
    x, y = mod.CX, mod.CY
    dx, dy = 0, 1
    for _ in range(turns):
        x, y = size - 1 - y, x
        dx, dy = -dy, dx
    return np.array([x + spec["x0"], y + spec["y0"]], float), np.array([dx, dy], float)


def _structures(t):
    """The race's points whose heights are its road's (its band, its covered parts'
    walls, its chute): kept as they are"""
    raised = t["near"] & (t["castle"] >= t["road_h"] - 3)
    return (t["d"] < t["edge"] + 8) | raised | t["chute"]


def relief(spec, size, cx, cy, ii, jj, h_rel, water, road, spur, cell):
    """The square's relief, water and road (its points: the map's px under them cx,
    cy; the island's ii, jj from its corner) laid for the hub (see the module's
    docstring); `spur`: the spur road's points (island px). Returns h_rel, water,
    road, and its walls: the points of its base and floors off its road's own
    surface (its terraces, its faces, its covered parts' walls: the roads' evening
    leaves them, road_surface.py even_roads' `keep`)"""
    mod, t = castle()
    keep_c, court = _turned(spec, size)
    X = spec["x0"] + ii * cell
    Y = spec["y0"] + jj * cell
    dx, dy = X - keep_c[0], Y - keep_c[1]
    cheb = np.maximum(np.abs(dx), np.abs(dy))
    kept = _structures(t)[cy, cx]
    # (the chute's deck: the road's height out to its rails and a row of points past
    # them, its timber skirt down to the terraces below, or its cut in the roofs up
    # from there; no slope from its curb into a terrace under its rails)
    deck = np.isin(t["kind"], ("chute", "kick"))[cy, cx] & (
        t["d"][cy, cx] < t["edge"][cy, cx] + CHUTE_DECK)
    kept |= deck
    h_rel = np.where(deck, t["road_h"][cy, cx], h_rel)
    # (its road, galleries and stairs: every point of a facet over its road on the
    # road's own surface, past its curb under the walls: the floor flat across, sloping
    # only along the way; no facet tilted up into a wall or down to a terrace)
    floor = ndimage.maximum_filter(t["d"] < t["edge"], size=2 * cell - 1)[cy, cx]
    # (the race's ground off its road and walls: the court, the land past the moat)
    terrace = t["castle"][cy, cx].astype(np.float64)
    for level, edge in zip(mod.LEVELS, mod.HALVES):
        terrace = np.where(cheb <= edge + EDGE_SNAP, level, terrace)
    # (but a floor's lip: the first row of points past a floor's last one, off the
    # road, where the road lies flat on that floor and only its curb, not its lane,
    # reaches the facets down to them: the lower floor's, the floor's face straight
    # between the two rows; the chicane's curb a few px past the second floor's last
    # row raised six of them into a lone step out of the south face, x 6 096 to
    # 6 176, y 5 520. The hub's ribbon is drawn in off the lip there: ribbon_on_floors)
    lane = ndimage.maximum_filter(t["d"] < t["edge"] - mod.CURB,
                                  size=2 * cell - 1)[cy, cx]
    road_h = t["road_h"][cy, cx]
    lip = np.zeros(floor.shape, bool)
    for level, edge in zip(mod.LEVELS, mod.HALVES):
        lip |= (cheb > edge + EDGE_SNAP) & (cheb <= edge + EDGE_SNAP + cell) & (
            np.abs(road_h - level) < 0.5) & (terrace < level - 1)
    lip &= floor & ~lane & ~kept & (t["d"] >= t["edge"])[cy, cx] & ~np.isin(
        t["kind"], ("chute", "kick"))[cy, cx]
    floor &= ~lip
    _CASTLE["lip"] = np.stack([X[lip], Y[lip]], 1)
    kept |= floor
    h_rel = np.where(floor, road_h, h_rel)
    # (round the base, its foot: the court on its side, the moat on the others)
    band = (cheb > mod.HALVES[0] + EDGE_SNAP) & (cheb <= mod.MOAT_IN)
    court_side = (dx * court[0] + dy * court[1]) >= np.maximum(
        np.abs(dx * court[1]), np.abs(dy * court[0]))
    terrace = np.where(band & court_side, mod.COURT, terrace)
    moat = band & ~court_side & ~kept
    h_rel = np.where(kept, h_rel, terrace)
    water = (water | moat) & ~road
    if spur is not None:
        # The causeway: the spur road's ground the court's across the moat, its road
        # bit in the square
        pts = _dense(spur, 4)
        dist, _ = cKDTree(pts).query(np.stack([X.ravel(), Y.ravel()], 1))
        dist = dist.reshape(X.shape)
        dam = (dist <= CAUSEWAY) & (cheb > mod.HALVES[0] + EDGE_SNAP)
        h_rel = np.where(dam & (water | (h_rel < mod.COURT)), mod.COURT, h_rel)
        water &= ~dam
        road = road | (dist <= SPUR_ROAD)
    # (the water's banks over it)
    from circuits import WATER_SURFACE
    shore = ndimage.binary_dilation(water, np.ones((3, 3), bool)) & ~water
    h_rel = np.where(shore, np.maximum(h_rel, WATER_SURFACE + BANK), h_rel)
    print("castle: terraces on the lattice, %d moat points, %d kept on the race's "
          "heights, %d points of a floor's lip left to the floor below" % (
              water.sum(), kept.sum(), lip.sum()))
    walls = ~floor & (cheb <= mod.HALVES[0] + EDGE_SNAP)
    return h_rel, water, road, walls


def ribbon_on_floors(road, spec, size, cell, half):
    """The circuit's road in the hub (its ribbon's centreline, island px, `half` wide
    either side) drawn in off the floors' lips: where it lies flat on a floor and its
    ribbon's edge passes that floor's last row of points by LIP_OVER px at most (the
    curb of the chicane on the second floor's south edge, 4 px), its points moved in
    by as much: the ribbon whole on the floor, the row past it the lower floor's
    (relief). Returns the road and the number of points moved"""
    mod, t = castle()
    from circuits import unturn
    keep_c, _ = _turned(spec, size)
    pts = np.array(road, np.float64)
    ahead = np.roll(pts, -1, axis=0) - np.roll(pts, 1, axis=0)
    ahead[0], ahead[-1] = pts[1] - pts[0], pts[-1] - pts[-2]
    ahead /= np.maximum(np.hypot(ahead[:, 0], ahead[:, 1]), 1e-9)[:, None]
    # (the ribbon's reach from its middle along x and along y: its normal's)
    reach = half * np.abs(ahead[:, ::-1])
    mx, my = unturn(pts[:, 0] - spec["x0"], pts[:, 1] - spec["y0"], size, spec["turns"])
    mx = np.clip(np.round(mx), 0, size - 1).astype(int)
    my = np.clip(np.round(my), 0, size - 1).astype(int)
    road_h = t["road_h"][my, mx]
    moved = np.zeros(len(pts), bool)
    for level, edge in zip(mod.LEVELS, mod.HALVES):
        x0, x1, y0, y1 = _square(keep_c, edge + EDGE_SNAP, spec, cell, inside=True)
        on = np.abs(road_h - level) < 0.5
        for axis, lo, hi in ((0, x0, x1), (1, y0, y1)):
            for sign, line in ((-1, lo), (1, hi)):
                over = sign * (pts[:, axis] - line) + reach[:, axis]
                lip = on & (over > -LIP_CLEAR) & (over <= LIP_OVER)
                pts[lip, axis] -= sign * np.ceil(over[lip] + LIP_CLEAR)
                moved |= lip
    out = [[int(round(x)), int(round(y))] for x, y in pts]
    return out, int(moved.sum())


def _dense(points, step):
    """A polyline's points every `step` px or less"""
    pts = np.asarray(points, np.float64)
    out = [pts[0]]
    for a, b in zip(pts[:-1], pts[1:]):
        k = max(1, int(math.ceil(np.hypot(*(b - a)) / step)))
        out += [a + (b - a) * (q + 1) / k for q in range(k)]
    return np.array(out)


def _facing(dx, dy):
    """The rotation turning a model's front (+y) toward (dx, dy), map px"""
    return math.degrees(math.atan2(-dx, -dy)) % 360


def _along(dx, dy):
    """The rotation laying a model's x along (dx, dy), map px"""
    return math.degrees(math.atan2(-dy, dx)) % 360


def _code(grade, lift=0.0, free=False):
    """A sloped prop's code (its hue over its variant's bits, island.ts propSlope);
    `free`: its lift unbounded upward (the chute's rails, up to their posts' tops)"""
    g = min(max(int(round(100 * grade)) + SLOPE_ZERO, 0), SLOPE_CODES - 1)
    l_ = max(int(round(10 * lift)) + LIFT_ZERO, 0)
    if not free:
        l_ = min(l_, 2 * LIFT_ZERO - 1)
    return g + SLOPE_CODES * l_


def _lattice_line(c, lo, sign, cell, origin):
    """The island's row (or column) of points nearest past `lo` px from `c` (the keep)
    on its `sign` side: the first one beyond (lo, lo + cell]"""
    if sign > 0:
        return origin + cell * math.floor((c + lo - origin) / cell + 1)
    return origin + cell * math.ceil((c - lo - origin) / cell - 1)


def _square(keep_c, lo, spec, cell, inside=False):
    """The square of the island's points just past `lo` px from the keep (`inside`: the
    last ones within): its x0, x1, y0, y1 (px)"""
    out = []
    for axis, origin in ((0, spec["x0"]), (1, spec["y0"])):
        for sign in (-1, 1):
            v = _lattice_line(keep_c[axis], lo, sign, cell, origin)
            out.append(v - sign * cell if inside else v)
    return out


def lay_castle(spec, meta, fin, cell, prop_types, size, spur, seed):
    """Dédale Ninja's castle's pieces on the island ([type, x, y, scale, rot, hue],
    island px), from its map's models (`meta`: its JSON); `spur`: its spur road's
    points (island px)"""
    mod, t = castle()
    keep_c, court = _turned(spec, size)
    wall, keep = prop_types.index("castlewall"), prop_types.index("castlekeep")
    out = []
    counts = {}
    near = _structures(t)
    clear_d = t["d"] - t["edge"]

    def map_xy(x, y):
        """An island point's point on the race's map (px)"""
        from circuits import unturn
        return unturn(x - spec["x0"], y - spec["y0"], size, spec["turns"])

    def turned(x, y):
        from circuits import turn
        X, Y = turn(np.asarray(x, float), np.asarray(y, float), size, spec["turns"])
        return X + spec["x0"], Y + spec["y0"]

    def ground(x, y):
        return float(facet_heights(fin["h"], x, y, cell))

    def free(points):
        """No road nor its walls within FACE_CLEAR px of these island points"""
        for x, y in points:
            mx, my = map_xy(x, y)
            i = int(min(max(round(mx), 0), size - 1))
            j = int(min(max(round(my), 0), size - 1))
            if near[j, i] or clear_d[j, i] < FACE_CLEAR:
                return False
        return True

    def add(kind, x, y, scale, rot, hue, name):
        out.append([kind, int(round(x)), int(round(y)), int(round(scale)),
                    int(round(rot)) % 360, int(hue)])
        counts[name] = counts.get(name, 0) + 1

    def ring(x0, x1, y0, y1, length, inward):
        """Sections round a square (its corners' points): (middle, its side's way out,
        its length, its points to check: along it and `inward` px in, the tips of its
        eave turned up at the corners: TIP_LEFT, TIP_RIGHT)"""
        sides = [((x0, y0), (x1, y0), (0, -1)), ((x1, y0), (x1, y1), (1, 0)),
                 ((x1, y1), (x0, y1), (0, 1)), ((x0, y1), (x0, y0), (-1, 0))]
        for a, b, o in sides:
            a, b, o = np.array(a, float), np.array(b, float), np.array(o, float)
            span = float(np.hypot(*(b - a)))
            n = max(1, int(round(span / length)))
            # (the model's x along the side, its front +y out: toward b or a)
            r = math.radians(_facing(*o))
            right = float(np.dot(b - a, (math.cos(r), -math.sin(r)))) > 0
            for k in range(n):
                p, q = a + (b - a) * k / n, a + (b - a) * (k + 1) / n
                check = [p + (q - p) * s - o * d for s in np.linspace(0, 1, 5)
                         for d in (0, inward / 2, inward)]
                tips = (TIP_LEFT if right else TIP_RIGHT) if k == 0 else 0
                if k == n - 1:
                    tips |= TIP_RIGHT if right else TIP_LEFT
                yield (p + q) / 2, o, span / n, check, tips

    # The floors' faces: on the lower floor's row of points, their roof up over the
    # step; their eave turned up at the corners
    for f in range(1, 4):
        x0, x1, y0, y1 = _square(keep_c, mod.HALVES[f] + EDGE_SNAP, spec, cell)
        for c, o, length, check, tips in ring(x0, x1, y0, y1, FACE_LENGTH, cell + 2):
            if free(check):
                lift = FACE_LIFT * (f - 1)
                add(wall, *c, PX * length / FACE_LENGTH, _facing(*o),
                    FACE | tips | (SLOPE_SPAN * _code(0.0, lift, free=True)
                                   if lift else 0), "face")
    # A floor's lip (relief): a face with nothing over the upper floor along it
    lips = _CASTLE.get("lip", np.zeros((0, 2)))
    for f in range(1, 4):
        x0, x1, y0, y1 = _square(keep_c, mod.HALVES[f] + EDGE_SNAP, spec, cell)
        for axis, line, lo, hi, o in ((1, y0, x0, x1, (0, -1)), (0, x1, y0, y1, (1, 0)),
                                      (1, y1, x0, x1, (0, 1)), (0, x0, y0, y1, (-1, 0))):
            on = lips[(lips[:, axis] == line) & (lips[:, 1 - axis] >= lo)
                      & (lips[:, 1 - axis] <= hi)]
            s = np.sort(on[:, 1 - axis])
            for run in np.split(s, np.nonzero(np.diff(s) > cell)[0] + 1):
                if not len(run):
                    continue
                a, b = max(lo, run[0] - cell), min(hi, run[-1] + cell)
                n = max(1, int(round((b - a) / FACE_LENGTH)))
                for k in range(n):
                    c = [line, line]
                    c[1 - axis] = a + (b - a) * (k + 0.5) / n
                    add(wall, *c, PX * (b - a) / n / FACE_LENGTH, _facing(*o), FLUSH,
                        "flush face")
    # The stone base: from the first floor's row of points down to its foot
    x0, x1, y0, y1 = _square(keep_c, mod.HALVES[0] + EDGE_SNAP, spec, cell, inside=True)
    for c, o, length, check, _ in ring(x0, x1, y0, y1, FACE_LENGTH, -cell):
        if free(check):
            add(wall, *c, PX * length / FACE_LENGTH, _facing(*o), BASE, "base")
    # The corner turrets: on each floor's corner, clear of the race's road and walls
    for f in range(4):
        x0, x1, y0, y1 = _square(keep_c, mod.HALVES[f] + EDGE_SNAP, spec, cell,
                                 inside=True)
        for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1)):
            c = np.array([x, y], float)
            c -= TURRET_IN * np.sign(c - keep_c)
            square = [c + (u, v) for u in np.linspace(-TURRET_CLEAR, TURRET_CLEAR, 7)
                      for v in np.linspace(-TURRET_CLEAR, TURRET_CLEAR, 7)]
            if free(square):
                add(keep, *c, PX * TURRET_SCALE, 0, TURRET, "turret")
    # The parapets: inside the first, third and fourth floors' rows of points, where
    # the race's own runs pass
    runs = [m for m in meta.get("models", []) if m["type"] == "castle-parapet"]
    run_pts = np.concatenate([_dense(m["points"], 2) for m in runs])
    run_tree = cKDTree(np.stack(turned(run_pts[:, 0], run_pts[:, 1]), 1))
    for f in (0, 2, 3):
        x0, x1, y0, y1 = _square(keep_c, mod.HALVES[f] + EDGE_SNAP, spec, cell,
                                 inside=True)
        x0, x1, y0, y1 = x0 + PARAPET_IN, x1 - PARAPET_IN, y0 + PARAPET_IN, \
            y1 - PARAPET_IN
        for c, o, length, check, _ in ring(x0, x1, y0, y1, PARAPET_LENGTH, 0):
            ends = [check[0], check[len(check) // 2], check[-3]]
            if all(run_tree.query(p)[0] <= PARAPET_NEAR for p in ends):
                add(wall, *c, PX * length / PARAPET_LENGTH, _facing(*o), PARAPET,
                    "parapet")
    for m in meta.get("models", []):
        kind = m["type"]
        if kind == "castle-gallery":
            _gallery(m, turned, ground, add, wall, keep)
        elif kind == "castle-gate":
            a = np.array(turned(m["x"], m["y"]))
            b = np.array(turned(*m["points"][0]))
            c = (a + b) / 2
            span = float(np.hypot(*(b - a)))
            add(keep, *c, PX * span / GATE_SPAN, _along(*(b - a)), GATE, "gate")
        elif kind == "castle-keep":
            add(keep, *turned(m["x"], m["y"]), PX * m.get("scale", 1), 0, KEEP, "keep")
        elif kind == "castle-nobori":
            # (all flying the same way, the evening's breeze)
            add(keep, *turned(m["x"], m["y"]), PX * m.get("scale", 1), 0,
                NOBORI.get(m.get("color"), 4), "nobori")
        elif kind == "frost-arch":
            a = np.array(turned(m["x"], m["y"]))
            b = np.array(turned(*m["points"][0]))
            c = (a + b) / 2
            span = float(np.hypot(*(b - a)))
            add(prop_types.index("frostrun"), *c, 100 * span / FINISH_SPAN,
                _along(*(b - a)), FINISH, "finish")
    _rails(meta, t, turned, ground, add, wall)
    print("castle: %s" % ", ".join("%s %d" % kv for kv in sorted(counts.items())))
    return out


def _rails(meta, t, turned, ground, add, wall):
    """The chute's rails (the race's `castle-rail`: its posts' points and the road's
    height there, `tops`): a section from each post to the next, leaning with them
    (its grade), lifted to their height over the ground at its middle; the island's
    height of the race's 0 read on the chute's deck"""
    xy, hs, kinds = t["track"]["xy"], t["track"]["hs"], t["track"]["kinds"]
    on = [i for i in range(len(xy)) if kinds[i] == "chute"]
    offset = float(np.median([ground(*turned(*xy[i])) - hs[i] for i in on]))
    lifts = []
    for m in meta.get("models", []):
        if m["type"] != "castle-rail":
            continue
        pts = np.array(turned(*np.array(m["points"], float).T)).T
        tops = np.array(m["tops"], float) + offset
        for a, b, za, zb in zip(pts[:-1], pts[1:], tops[:-1], tops[1:]):
            length = float(np.hypot(*(b - a)))
            if length < 1:
                continue
            c = (a + b) / 2
            lift = (za + zb) / 2 - ground(*c)
            lifts.append(lift)
            add(wall, *c, PX * length / RAIL_LENGTH, _facing(*(b - a)),
                RAIL + SLOPE_SPAN * _code((zb - za) / length, lift, free=True), "rail")
    if lifts:
        print("castle: the chute's rails lifted %.1f..%.1f px over the ground" % (
            min(lifts), max(lifts)))


def _gallery(m, turned, ground, add, wall, keep):
    """The covered gallery along its axis (the map's points): its sections, lanterns
    and portals, leaning with the road"""
    pts = np.array(turned(*np.array(m["points"], float).T)).T
    pts = _dense(pts, 2)
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(pts, axis=0).T))])
    length = s[-1]
    # (the race's walls 44 px x its scale either side of its axis)
    scale = PX * 44 * m.get("scale", 1) / GALLERY_HALF

    def at(q):
        return np.array([np.interp(q, s, pts[:, 0]), np.interp(q, s, pts[:, 1])])

    half = GALLERY_LENGTH / 2
    n = max(1, int(round((length - GALLERY_LENGTH) / GALLERY_STEP)))
    for k in range(n + 1):
        q = half + (length - GALLERY_LENGTH) * k / n
        a, b = at(q - half), at(q + half)
        c = at(q)
        u = b - a
        grade = (ground(*b) - ground(*a)) / max(1e-9, float(np.hypot(*u)))
        bits = GALLERY | (LANTERN if k % 2 else 0)
        add(wall, *c, scale, _facing(*u), bits + SLOPE_SPAN * _code(grade), "gallery")
    # (its portals: their front out of the gallery)
    for q, inward in ((0.0, 8.0), (length, length - 8.0)):
        p = at(q)
        add(keep, *p, scale, _facing(*(p - at(inward))), PORTAL, "portal")


def spin(props, prop_types, kinds, seed):
    """The props of these kinds (the castle's trees, rocks, lanterns) turned by position
    (local_random)"""
    ids = {prop_types.index(k) for k in kinds if k in prop_types}
    for p in props:
        if p[0] in ids:
            p[4] = int(local_uniform(seed, p[1], p[2])[0] * 360) % 360
    return props


def off_spur(props, spur, keep_ids=()):
    """The props off the spur road (SPUR_CLEAR px of its centreline), but those of
    `keep_ids` (their type)"""
    if spur is None:
        return props
    tree = cKDTree(_dense(spur, 4))
    return [p for p in props if p[0] in keep_ids or
            tree.query((p[1], p[2]))[0] > SPUR_CLEAR]
