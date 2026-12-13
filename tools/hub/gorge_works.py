"""
Gorge rouage, step 6 (docs/nuit/gorge-rouage/releve.md, « Machinerie »): the machinery
on its terrace south of the massif, the wheel carrying the shortcut's planks, the
stands and the paddock south of the start straight. All of it laid off line, on the
island as exported (after the decks: decks.py lays the shortcut, `gorge-raccourci`).

Two prop types, a draw call each (hub-props.ts gorgeWorksParts, gorgePropParts; their
solids: island.ts SOLID_VARIANTS), their pieces variants (the props' 6th number):

- `gorgeworks`, the big pieces, their wheels, blades and gears turning in the vertex
  shader: 1 a paddle wheel between its two frames (in the water: the only pieces
  there), 1 + 32 the same under its head frame carrying the shortcut's planks (scaled
  so its cap meets them), 2 a propeller with canvas blades on its mast, 4 the tower
  (stone, brass tank, copper roof, stack), 8 the gear block (three great gears
  meshing), 16 a wooden stand under its striped canvas roof;
- `gorgeprop`, the small ones: 1 a pipe run's section on its trestles (36 px along
  its x), 2 a riser up the rock behind it, 4 an amber lantern on its post, 8 the
  paddock's tent, 16 stores (barrels, crates, a spare gear), 32 a line of pennants,
  64 a bend's chevron board (step 8: outside the tight bend before the lacets).

A prop's turn: 0 its front (+y of its model) to the north, 90 to the west (as a
tunnel's portals', gorge_track.py lay_tunnel). The pipes
run along the foot of the cliffs round the terrace, their risers going up the rock.
Nothing stands on the track, its grid, a deck or in the water (the wheels alone); the
plants and stones under a piece are removed.

Its random numbers: `np.random.default_rng(seed)` (the island's SEED + 3400: the
stores' and lanterns' scales).

`python tools/hub/gorge_works.py [island dir]` checks an exported island's pieces;
`--write` lays them on it without an export (its decks laid again, the pieces put in
its regions' props: to tune a place in 2 s instead of 10 min).
"""

import json
import math
import os
import sys

import numpy as np

from boost_pads import height_at
from decks import deck_at

TYPES = ("gorgeworks", "gorgeprop")
WHEEL, PROPELLER, TOWER, GEARS, STAND, HEAD = 1, 2, 4, 8, 16, 32
PIPE, RISER, LANTERN, TENT, STORES, PENNANTS = 1, 2, 4, 8, 16, 32
#: (step 8) a bend's chevron board, its chevrons pointing along its model's +x
CHEVRONS = 64
#: The props drawn 1.5 times their model's units (island1_map.py HUB_PROP_SCALE)
DRAWN = 1.5
#: The island's flags (island1_map.py A_*)
A_WATER, A_ROAD, A_BRIDGE = 0x10, 0x20, 0x40

#: The big pieces: (variant, x, y, turn, scale %). The two great wheels in the river's
#: arms either side of the terrace (their plane along the stream), the propellers on
#: the tier over the terrace and on its east rim before the lacets' hairpin, the tower
#: and the gear block on the terrace (the plan's centre, (19 940, 17 664)), the three
#: stands south of the start straight, facing it
BIG = [
    (WHEEL, 20080, 17800, 225, 135),
    (WHEEL, 19536, 17560, 275, 130),
    (PROPELLER, 19840, 17424, 180, 120),
    (PROPELLER, 20056, 17604, 270, 110),
    (TOWER, 19930, 17548, 180, 120),
    (GEARS, 19944, 17668, 270, 130),
    (STAND, 19985, 18424, 0, 115),
    (STAND, 20125, 18424, 0, 115),
    (STAND, 20265, 18424, 0, 115),
]
#: The wheel carrying the shortcut's planks: under this deck, in the tributary, its
#: place along the deck's line (px from its head), its head frame's cap's top (model
#: units, hub-props.ts GORGE_WORKS.head), the deck's thickness (hub-decks.ts THICK)
SHORTCUT = "gorge-raccourci"
SHORTCUT_AT = 26.0
HEAD_TOP = 58.0
DECK_THICK = 5.0
#: The pipe runs: (from, to, turn: their front, the rock behind it; their risers'
#: places along them, px). Four along the foot of the cliff north of the terrace, which steps south
#: and back north from west to east (each run 6 px before the foot's row of points),
#: one on the ground from the tower to the gear block. A section's length (px,
#: hub-props.ts GORGE_PROP.pipe drawn)
PIPES = [
    ((19734, 17494), (19806, 17494), 180, (36,)),
    ((19830, 17510), (19938, 17510), 180, (36,)),
    ((19958, 17494), (20030, 17494), 180, (36,)),
    ((20058, 17478), (20094, 17478), 180, ()),
    ((19902, 17584), (19902, 17620), 270, ()),
]
SECTION = 36.0
#: The small pieces: (variant, x, y, turn, scale % or (from, to))
SMALL = [
    # (the terrace's lanterns, its stores by the tower and the gear block)
    (LANTERN, 19896, 17606, 270, 110), (LANTERN, 19992, 17612, 90, 110),
    (LANTERN, 19868, 17704, 180, 110), (LANTERN, 20016, 17716, 180, 110),
    (LANTERN, 19760, 17562, 270, 110), (LANTERN, 20096, 17668, 270, 110),
    (LANTERN, 19806, 17752, 180, 110), (LANTERN, 19966, 17768, 180, 110),
    (STORES, 19968, 17566, 210, (95, 110)), (STORES, 19990, 17712, 20, (95, 110)),
    # (the paddock east of the stands: two tents, their stores, lanterns; pennants
    # between the stands)
    (TENT, 20372, 18428, 0, 110), (TENT, 20444, 18428, 0, 110),
    (STORES, 20408, 18452, 200, (95, 110)), (STORES, 20334, 18450, 250, (95, 110)),
    (STORES, 20492, 18440, 310, (95, 110)),
    (LANTERN, 19930, 18402, 0, 110), (LANTERN, 20334, 18402, 0, 110),
    (LANTERN, 20408, 18404, 0, 110), (LANTERN, 20484, 18404, 0, 110),
    (PENNANTS, 20055, 18398, 180, 110), (PENNANTS, 20195, 18398, 180, 110),
    # (the tight bend between the north-east viaduct and the lacets' head, radius
    # 74: three chevron boards on the plateau outside it, 38 px beyond the track's
    # edge (round (20 601, 17 034), 176 px from it, at -62, -38 and -14 degrees from
    # the east), each along the bend's way there: read from the viaduct)
    (CHEVRONS, 20684, 16879, 332, 150), (CHEVRONS, 20740, 16926, 308, 150),
    (CHEVRONS, 20772, 16991, 284, 150),
]
#: The pieces' footprints (model units: half along the model's x, half along its y),
#: as the engine's solids (island.ts SOLID_VARIANTS; the tent whole)
FOOT = {("gorgeworks", WHEEL): (18.0, 7.6), ("gorgeworks", WHEEL | HEAD): (13.4, 7.6),
        ("gorgeworks", PROPELLER): (5.8, 5.8), ("gorgeworks", TOWER): (9.6, 9.6),
        ("gorgeworks", GEARS): (17.0, 5.5), ("gorgeworks", STAND): (26.0, 9.5),
        ("gorgeprop", PIPE): (12.0, 2.6), ("gorgeprop", RISER): (2.5, 2.5),
        ("gorgeprop", LANTERN): (1.1, 1.1), ("gorgeprop", TENT): (10.0, 7.0),
        ("gorgeprop", STORES): (5.4, 4.2), ("gorgeprop", PENNANTS): (12.6, 0.6),
        ("gorgeprop", CHEVRONS): (9.6, 0.6)}
#: The plants and stones removed under a piece and this far round it (px)
NATURAL = ("bush", "flowers", "boulder", "rock", "birch", "oak", "pebbles", "reeds",
           "grass", "fern", "deadwood", "cactus", "deadtree")
CLEAR = 10.0
#: The checks: the ground's unevenness under a dry piece (px), a riser's rock behind
#: it (px over its foot, this far behind), the head frame's cap off the planks (px),
#: the shortcut's planks level with the lacets at their ends (px), the void under them
#: at their middle (px at least)
UNEVEN = 9.0
ROCK = (30.0, 26.0)
HEAD_OFF = 3.0
PLANK_STEP = 2.0
VOID = 50.0


def _flag(attrs, cell, x, y):
    j = min(attrs.shape[0] - 1, max(0, int(round(y / cell))))
    i = min(attrs.shape[1] - 1, max(0, int(round(x / cell))))
    return int(attrs[j, i])


def _corners(x, y, turn, half_x, half_y, n=3):
    """Points over a piece's footprint (its model's x across its front, +y its front,
    turned: 0 its front to the north, 90 to the west)"""
    a = math.radians(turn)
    front = (-math.sin(a), -math.cos(a))
    side = (math.cos(a), -math.sin(a))
    return [(x + side[0] * u * half_x + front[0] * v * half_y,
             y + side[1] * u * half_x + front[1] * v * half_y)
            for u in np.linspace(-1, 1, n) for v in np.linspace(-1, 1, n)]


def _half(name, variant, scale):
    hx, hy = FOOT[(name, variant)]
    return hx * DRAWN * scale / 100, hy * DRAWN * scale / 100


def head_wheel(decks, h, cell):
    """The wheel under the shortcut's planks: (x, y, turn, scale %), its head frame's
    cap under the deck's planks there; None without the deck"""
    deck = next((d for d in decks or [] if d["id"] == SHORTCUT), None)
    if deck is None:
        return None
    line = np.asarray(deck["line"], float)
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(line[:, :2], axis=0).T))]
    x, y = (float(np.interp(SHORTCUT_AT, s, line[:, k])) for k in (0, 1))
    way = line[-1, :2] - line[0, :2]
    # (its wheel's plane across the deck: its axle along the planks)
    turn = int(round(math.degrees(math.atan2(-way[0], -way[1])))) % 360
    under = deck_at(deck, x, y)[0] - DECK_THICK
    scale = (under - height_at(h, cell, x, y)) / (HEAD_TOP * DRAWN) * 100
    return int(round(x)), int(round(y)), turn, int(round(scale))


def pieces(prop_types, h, cell, decks, seed):
    """The pieces: [type, x, y, scale, turn, variant]"""
    rng = np.random.default_rng(seed)
    works, small = (prop_types.index(t) for t in TYPES)
    out = [[works, x, y, scale, turn, variant] for variant, x, y, turn, scale in BIG]
    head = head_wheel(decks, h, cell)
    if head is not None:
        out.append([works, head[0], head[1], head[3], head[2], WHEEL | HEAD])
    for a, b, turn, risers in PIPES:
        a, b = np.array(a, float), np.array(b, float)
        length = float(np.hypot(*(b - a)))
        n = max(1, int(round(length / SECTION)))
        way = (b - a) / length
        for k in range(n):
            x, y = a + way * (k + 0.5) * length / n
            out.append([small, int(round(x)), int(round(y)),
                        int(round(100 * length / n / SECTION)), turn, PIPE])
        for at in risers:
            x, y = a + way * at
            out.append([small, int(round(x)), int(round(y)), 105, turn, RISER])
    for variant, x, y, turn, scale in SMALL:
        if isinstance(scale, tuple):
            scale = int(rng.integers(scale[0], scale[1] + 1))
        out.append([small, x, y, scale, turn, variant])
    return out


#: The lanterns' light on the island's glow map (the terrace's, the paddock's and
#: the stands': SMALL's; the stone decks' own, decks.py lantern_spots): an amber
#: splash each (sRGB, strength before the exposure, spread in cells at scale 100);
#: the box's margin (cells)
LIGHT_TINT = (255, 184, 92)
LIGHT_POWER = 0.6
LIGHT_SPREAD = 1.7
LIGHT_PAD = 7


def light(cell, exposure, strongest):
    """The light Gorge rouage's lanterns cast round them at night (linear RGB, a pixel
    per cell, as island1_map.py's glow maps) and its box (cells: x, y, width, height):
    the machinery's, the paddock's and the stands' (SMALL: their places are told
    here, the glow map is made before the pieces are laid), the stone bridge's and
    the north-east viaduct's on their parapets (decks.py), the enriched decor's
    (gorge_machines.py) and the places' (gorge_places.py)"""
    from decks import LANTERN_POWER, LANTERN_SPREAD, LANTERN_TINT, lantern_spots
    from neon_rooftop import splash_light
    spots = [(x, y, LIGHT_TINT, LIGHT_POWER, LIGHT_SPREAD * scale / 100)
             for variant, x, y, _, scale in SMALL if variant == LANTERN]
    spots += [(x, y, LANTERN_TINT, LANTERN_POWER, LANTERN_SPREAD)
              for x, y in lantern_spots()]
    # (the enriched decor's: its gantries' lanterns, its boilers' fires,
    # gorge_machines.py)
    from gorge_machines import light_spots
    spots += [(x, y, LIGHT_TINT, LIGHT_POWER, LIGHT_SPREAD) for x, y in light_spots()]
    # (the places' lanterns: Les Tourelles' lane, the Source's, the Belvédère's, the
    # Moulin's; gorge_places.py)
    from gorge_places import light_spots as place_spots
    spots += [(x, y, LIGHT_TINT, LIGHT_POWER, LIGHT_SPREAD * scale / 100)
              for x, y, scale in place_spots()]
    return splash_light(spots, cell, exposure, strongest, LIGHT_PAD)


def lay(props, prop_types, h, attrs, cell, decks, seed):
    """The machinery, the stands and the paddock on the island as exported (`h`: its
    heights, px; `decks`: island.json's, the shortcut among them). Returns the props:
    the plants and stones under a piece removed, the pieces added"""
    if any(t not in prop_types for t in TYPES):
        return props
    new = pieces(prop_types, h, cell, decks, seed)
    natural = {prop_types.index(t) for t in NATURAL if t in prop_types}
    kept = []
    for p in props:
        gone = False
        if p[0] in natural:
            for q in new:
                hx, hy = _half(prop_types[q[0]], q[5], q[3])
                if math.hypot(p[1] - q[1], p[2] - q[2]) < max(hx, hy) + CLEAR:
                    gone = True
                    break
        if not gone:
            kept.append(p)
    print("gorge works: %d pieces (%d big, %d small), %d plants and stones removed "
          "under them" % (len(new), sum(q[0] == prop_types.index(TYPES[0]) for q in new),
                          sum(q[0] == prop_types.index(TYPES[1]) for q in new),
                          len(props) - len(kept)))
    return kept + new


def check(info, h, attrs, props):
    """An exported island's machinery, stands and shortcut: (problems, report). Every
    piece there, on dry even ground off the roads, the decks and the other pieces (the
    wheels alone in the water, on it whole); the risers against their rock; the
    shortcut's planks level with the lacets at both ends, over the void between them,
    reached by the lacets' open stretches, the head frame's cap under them"""
    cell = info["cell"]
    types = info["propTypes"]
    problems, report = [], {}
    if any(t not in types for t in TYPES):
        return ["the gorge's works: no %s among the island's prop types" %
                " nor ".join(TYPES)], report
    decks = info.get("decks", [])
    want = pieces(types, h, cell, decks, 0)
    # (its own pieces: the enriched decor's variants and pipe run apart,
    # gorge_machines.py)
    ours = {(p[0], p[1], p[2], p[5]) for p in want}
    # (and the places' propellers apart, gorge_places.py)
    from gorge_places import is_mine as the_places
    mine = [p for p in props if types[p[0]] in TYPES and not (
        "gorgehouse" in types and the_places(p, types)) and (
        (p[0], p[1], p[2], p[5]) in ours or not (
            (types[p[0]] == TYPES[0] and p[5] >= 64) or
            (types[p[0]] == TYPES[1] and (p[5] >= 128 or p[5] == PIPE))))]
    if sorted((p[0], p[1], p[2], p[5]) for p in mine) != \
            sorted((p[0], p[1], p[2], p[5]) for p in want):
        problems.append("the gorge's works: %d pieces on the island, %d wanted (or "
                        "elsewhere)" % (len(mine), len(want)))
    for p in mine:
        name, variant = types[p[0]], p[5]
        hx, hy = _half(name, variant, p[3])
        pts = _corners(p[1], p[2], p[4], hx, hy)
        flags = [_flag(attrs, cell, x, y) for x, y in pts]
        ground = [height_at(h, cell, x, y) for x, y in pts]
        what = "%s %d at (%d, %d)" % (name, variant, p[1], p[2])
        if any(f & (A_ROAD | A_BRIDGE) for f in flags):
            problems.append("%s stands on the track" % what)
        wheel = name == TYPES[0] and variant & WHEEL
        if wheel and not _flag(attrs, cell, p[1], p[2]) & A_WATER:
            problems.append("%s: a wheel out of the water" % what)
        if not wheel and any(f & A_WATER for f in flags):
            problems.append("%s stands in the water" % what)
        if not wheel and max(ground) - min(ground) > UNEVEN:
            problems.append("%s: the ground %.1f px uneven under it" % (
                what, max(ground) - min(ground)))
        for deck in decks:
            if deck["id"] == SHORTCUT and variant & HEAD and name == TYPES[0]:
                continue
            if any(deck_at(deck, x, y) is not None for x, y in pts):
                problems.append("%s under or through %s" % (what, deck["id"]))
        if name == TYPES[1] and variant == RISER:
            a = math.radians(p[4])
            behind = (p[1] + math.sin(a) * ROCK[1], p[2] + math.cos(a) * ROCK[1])
            rise = height_at(h, cell, *behind) - height_at(h, cell, p[1], p[2])
            if rise < ROCK[0]:
                problems.append("%s: a riser %.0f px under its rock (%d wanted)" % (
                    what, rise, ROCK[0]))
        for q in mine:
            if q is p or (types[q[0]], q[5]) == (TYPES[1], PIPE) == (name, variant) \
                    or {(types[q[0]], q[5]), (name, variant)} == {(TYPES[1], PIPE),
                                                                 (TYPES[1], RISER)}:
                continue
            qx, qy = _half(types[q[0]], q[5], q[3])
            if math.hypot(p[1] - q[1], p[2] - q[2]) < min(hx, hy) + min(qx, qy):
                problems.append("%s in %s %d" % (what, types[q[0]], q[5]))
    # The shortcut's planks
    plank = next((d for d in decks if d["id"] == SHORTCUT), None)
    lacets = next((d for d in decks if d["id"] == "gorge-lacets"), None)
    if plank is None or lacets is None:
        problems.append("the gorge's shortcut is not among the island's decks")
        return problems, report
    line = np.asarray(plank["line"], float)
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(line[:, :2], axis=0).T))]
    grade = np.abs(np.diff(line[:, 2]) / np.diff(s))
    rails = np.zeros(len(lacets["line"]) - 1, int)
    for i0, i1, sides in lacets["rails"]:
        rails[i0:i1] |= sides
    steps = []
    for k in (0, -1):
        on = deck_at(lacets, line[k, 0], line[k, 1])
        if on is None:
            problems.append("the gorge's shortcut: its end at (%d, %d) is off the "
                            "lacets" % (line[k, 0], line[k, 1]))
            continue
        steps.append(abs(on[0] - line[k, 2]))
        if steps[-1] > PLANK_STEP:
            problems.append("the gorge's shortcut: its end at (%d, %d) is %.1f px off "
                            "the lacets' planks" % (line[k, 0], line[k, 1], steps[-1]))
        # (the lacets' rail open there, as wide as the planks)
        way = (line[-1, :2] - line[0, :2]) / s[-1]
        for off in (-plank["half"], 0.0, plank["half"]):
            x, y = line[k, 0] + way[1] * off, line[k, 1] - way[0] * off
            at = deck_at(lacets, x, y)
            if at is not None and rails[min(at[2], len(rails) - 1)] & (
                    1 if at[1] > 0 else 2):
                problems.append("the gorge's shortcut: the lacets' rail is not open "
                                "at (%d, %d)" % (x, y))
    if plank.get("rails"):
        problems.append("the gorge's shortcut has a rail")
    mid = len(line) // 2
    void = line[mid, 2] - height_at(h, cell, line[mid, 0], line[mid, 1])
    if void < VOID:
        problems.append("the gorge's shortcut: %.0f px over the ground at its middle "
                        "(%d wanted)" % (void, VOID))
    head = next((p for p in mine if types[p[0]] == TYPES[0] and p[5] & HEAD), None)
    if head is None:
        problems.append("the gorge's shortcut: no wheel under its planks")
    else:
        # (its solid within the planks' width: a solid has no height, a kart leaving
        # the planks by their side over it would stop in the air against it)
        if _half(TYPES[0], WHEEL | HEAD, head[3])[0] > plank["half"]:
            problems.append("the gorge's shortcut: its wheel's solid wider than its "
                            "planks")
        top = height_at(h, cell, head[1], head[2]) + HEAD_TOP * DRAWN * head[3] / 100
        under = deck_at(plank, head[1], head[2])
        if under is None or abs(under[0] - DECK_THICK - top) > HEAD_OFF:
            problems.append("the gorge's shortcut: the wheel's head frame %.1f px off "
                            "its planks" % (top - (under[0] - DECK_THICK if under else 0)))
    report["works"] = "%d pieces (%d wheels, %d small); the shortcut %d px long, %d " \
        "px wide, %.0f -> %.0f px, %.0f %% on average, %.0f %% at most, %.1f px off " \
        "the lacets at most, %d px over the ground at its middle" % (
            len(mine), sum(types[p[0]] == TYPES[0] and bool(p[5] & WHEEL) for p in mine),
            sum(types[p[0]] == TYPES[1] for p in mine), s[-1], 2 * plank["half"],
            line[0, 2], line[-1, 2], 100 * (line[0, 2] - line[-1, 2]) / s[-1],
            100 * grade.max(), max(steps, default=0), void)
    return problems, report


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    sys.path.insert(0, here)
    from check_island import load
    argv = [a for a in sys.argv[1:] if not a.startswith("--")]
    base = argv[0] if argv else os.path.join(here, "..", "..", "src", "assets", "hub",
                                             "island1")
    info, heights, attrs, _, props = load(base)
    if "--write" in sys.argv:
        # (the island as exported, its decks and the track's low walls laid again, the
        # pieces put in its regions' props: no export)
        from decks import lay_decks
        from gorge_track import low_walls
        from island1_map import SEED
        types = info["propTypes"]
        for t in TYPES:
            if t not in types:
                types.append(t)
        works = {types.index(t) for t in TYPES}
        parapet = types.index("parapet")
        x0, y0, side = 19008, 16768, 1792
        walls = low_walls(types)
        props = [p for p in props if p[0] not in works and not (
            p[0] == parapet and x0 <= p[1] <= x0 + side and y0 <= p[2] <= y0 + side)]
        props += walls
        props, decks = lay_decks(props, types, heights, attrs, info["cell"], SEED + 3100)
        # (the provisional way's stakes laid a second time: once)
        seen = set()
        once = []
        for p in props:
            key = (p[0], p[1], p[2])
            if types[p[0]] == "gardenprop" and key in seen:
                continue
            seen.add(key)
            once.append(p)
        props = lay(once, types, heights, attrs, info["cell"], decks, SEED + 3400)
        raw = json.load(open(os.path.join(base, "island.json")))
        raw["decks"] = decks
        raw["propTypes"] = types
        json.dump(raw, open(os.path.join(base, "island.json"), "w"),
                  separators=(",", ":"))
        size = info["region"] * info["cell"]
        per_region = {}
        for p in props:
            key = (min(info["regionCols"] - 1, p[1] // size),
                   min(info["regionRows"] - 1, p[2] // size))
            per_region.setdefault(key, []).append(p)
        for ry in range(info["regionRows"]):
            for rx in range(info["regionCols"]):
                with open(os.path.join(base, "r%d-%d.props.json" % (rx, ry)), "w") as f:
                    json.dump(per_region.get((rx, ry), []), f, separators=(",", ":"))
        info, heights, attrs, _, props = load(base)
        print("written: %s" % base)
    problems, report = check(info, heights, attrs, props)
    for line in report.values():
        print(line)
    for problem in problems:
        print("PROBLEM: %s" % problem)
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()
