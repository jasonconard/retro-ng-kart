"""
Lava Works in the volcano, the crater's floor dressed round the track (docs/nuit/
lava-works/cahier.md, its plan 4-decor.png, step 4: the floor's decor and life). The
track is laid (lava_track.py: its start straight along y 6 377 heading east, its decks
over the floor), the walls dressed (lava_walls.py); here what stands on the floor
between them, off the track, off the lava, never under a deck lower than the piece
(HEIGHT: its top over the ground, CLEAR px more under the deck) nor on its piers:

- the race's venue along the start straight: two covered grandstands and their crowd
  (`tinastand` 1, Circuit Tina's: the most of a race's) south of it, facing it, one
  either side of the start line (the race's arch over it: hub-markers.ts, the site's);
  the timing tower (`tinastand` 2: its position board lit at night) in the infield by
  the line, two chequered flags (`tinaprop` 4) short of it; lamp posts along the
  straight (`lamppost`);
- the ore line: rails (`minecart`, 6th number 1: the rails alone, 0: a wagon of glowing
  ore on them) from beside the forges' tunnel's mouth along the south-east wall's foot,
  between the S-bends' first trestles and the wall, then north up the east floor toward
  the foundry, to an ore depot under the east wall's gears: a lit workshop (`lavaprop`
  4), a crucible (`crucible`), heaps of dark ore (rocks, PROP_TINTS index 4), workers;
- the welding robots (`lavaprop` 8, their sparks `gorgesteam` 16384 at their seam) by
  the S-bends' trestles and under the foundry's high deck, each facing a pier, a worker
  by most of them;
- the foreman robot « Boulon » (`lavaprop` 16: hub-props.ts LAVA_PROP.foreman's line;
  no talking characters on the island yet: a piece of the decor) on the floor at the
  forges' tunnel's mouth, facing the karts coming out of it, a worker beside him;
- two ladles on their portal (`lavaworks` 32) on the big lake's banks, their lip toward
  the lava (decorative: the pouring ones, the race's dangers, will hang over the
  foundry's high deck, north: none laid there);
- two more lit workshops (south of the straight's ends) and their worker;
- the glow (`light_spots`, added to volcano_crater.py's light): the workshops'
  windows, the welders' arcs, the lamp posts, the timing board, the ladles' pots.

Every piece is laid at a fixed place (map px, chosen on the exported island: the track
is fixed); `dress` drops any that would stand on a road, a tunnel's flag, the lava or
off the floor's level (printed), `check` checks the exported island (check_island.py).
A prop's turn: 0 its front (+y of its model) to the north, 90 to the west.

Its random numbers: the island's SEED + 8400 (the wagons on the rails, the workers'
turns, the ore heaps' rocks).

`python tools/hub/lava_floor.py [island dir] [--view PNG]` checks an exported island
and draws the floor's pieces over it from above.
"""

import math
import os
import sys

import numpy as np

from volcano_crater import CENTRE, FLOOR_H, FLOOR_R

#: Its random numbers' seed: the island's (island1_map.py SEED, 1987) + 8400
SEED = 1987 + 8400

#: The props drawn 1.5 times their model's units (island1_map.py HUB_PROP_SCALE)
DRAWN = 1.5
#: Variant bits: `tinastand` (hub-props.ts tinaStandParts), `tinaprop`, `lavaprop`
#: (LAVA_PROP.bits), `lavaworks` (LAVA_WORKS.bits), `gorgesteam` (GORGE_STEAM.bits)
GRANDSTAND, TIMING = 1, 2
FLAG = 4
WORKSHOP, WELDER, FOREMAN, WORKER = 4, 8, 16, 32
LADLE = 32
SPARKS = 16384
#: `minecart`'s 6th number: a wagon on its rails, the rails alone
WAGON, RAILS = 0, 1

# --- The race's venue (the start straight: y 6 377, half 52; its start line x 23 477,
#: the race's arch's pillars 70 px either side of the road's middle at the site,
#: x 23 497)
#: The grandstands: (x, y, scale %), facing the track (north)
STANDS = [(23300, 6472, 140), (23700, 6472, 140)]
#: The timing tower (x, y, scale %), in the infield, facing the track (south)
TIMING_TOWER = (23375, 6292, 130)
#: The chequered flags short of the line (x, y, scale %)
FLAGS = [(23418, 6303, 120), (23418, 6452, 120)]
#: The lamp posts along the straight (x, y)
LAMPS = [(23170, 6300), (23280, 6300), (23590, 6300), (23710, 6300), (23830, 6300),
         (23110, 6470), (23850, 6452)]
LAMP_SCALE = 110

# --- The ore line: its rails' line (map px), the rails' segment (model units 24 long
#: along its y, at RAIL_SCALE %), the wagons (their share, never two side by side, the
#: depot's train: the last segments' wagons)
#: (an arc round the crater's middle along the wall's foot, between the S-bends' first
#: trestles and the wall: radius px, from, to degrees; then north up the east floor)
RAIL_ARC = (1272.0, 56.0, 28.0)
RAIL_NORTH = [(24688, 5860), (24690, 5770)]
RAIL_LINE = [(CENTRE[0] + RAIL_ARC[0] * math.cos(math.radians(a)),
              CENTRE[1] + RAIL_ARC[0] * math.sin(math.radians(a)))
             for a in np.linspace(RAIL_ARC[1], RAIL_ARC[2], 8)] + RAIL_NORTH
RAIL_LENGTH = 24.0
RAIL_SCALE = 100
WAGONS = 0.25
TRAIN = 3
#: The depot at its end: its workshop (x, y, turn: its front to the west, toward the
#: rails), its crucible (x, y, scale %), its ore heaps (x, y), rocks each (from, to),
#: their spread (px), its workers (x, y)
DEPOT_SHOP = (24768, 5720, 90)
DEPOT_CRUCIBLE = (24730, 5800, 120)
ORE = [(24735, 5655), (24630, 5735)]
ORE_ROCKS = (3, 6)
ORE_SPREAD = 22.0
ORE_TINT = 4
DEPOT_WORKERS = [(24712, 5700), (24650, 5810)]

# --- The welders: (x, y, the pier they face: x, y); a worker beside (px aside, or
#: None)
WELDERS = [
    # (the S-bends' trestles: their west pocket and their east side)
    ((24198, 5905), (24235, 5911), 22.0),
    ((24226, 6066), (24263, 6042), -22.0),
    ((24512, 6122), (24473, 6132), 22.0),
    # (under the foundry's high deck, by two of its bents: 200 px over them)
    ((24318, 4738), (24287, 4719), None),
    ((24112, 4618), (24080, 4600), 24.0),
]

# --- The foreman at the forges' tunnel's mouth (its road's end on the floor: 24 085,
#: 6 489), facing it; his worker
FOREMAN_AT = (24008, 6532)
FOREMAN_FACES = (24110, 6560)
FOREMAN_WORKER = (23978, 6552)

# --- The ladles on the lake's banks: (x, y, the way their lip pours: dx, dy)
LADLES = [(23965, 6235, (-0.6, -0.8)), (23140, 5650, (1.0, 0.0))]

# --- The workshops by the straight's ends: (x, y, turn), their worker (x, y)
SHOPS = [(23865, 6575, 0, (23820, 6560)), (23040, 6515, 0, (23085, 6500))]

# --- The glow: (strength, spread cells) and colour of the workshops' windows, the
#: welders' arcs, the lamp posts, the timing board, the ladles' pots
GLOW_SHOP = (0.35, 2.0, (255, 190, 110))
GLOW_ARC = (0.3, 1.4, (150, 200, 255))
GLOW_LAMP = (0.28, 1.8, (255, 210, 140))
GLOW_BOARD = (0.25, 1.6, (255, 230, 170))
GLOW_LADLE = (0.4, 1.8, (255, 130, 50))

#: Each piece's top over the ground (model units, at 100 %: the deck over it this much
#: higher than it at least, and CLEAR px more), its footprint's radius (model units:
#: the ground level under it, nothing else of the floor's in it), by kind
HEIGHT = {"stand": 42, "timing": 80, "flag": 30, "lamp": 30, "rails": 3, "wagon": 8,
          "shop": 28, "crucible": 12, "rock": 8, "worker": 13, "welder": 17,
          "foreman": 16, "ladle": 58}
RADIUS = {"stand": 38, "timing": 6, "flag": 2, "lamp": 2, "rails": 6, "wagon": 6,
          "shop": 16, "crucible": 10, "rock": 6, "worker": 2, "welder": 9, "foreman": 4,
          "ladle": 22}
CLEAR = 30.0
#: px kept from a pier's leg, from a deck's edge where it is low (off the footprint),
#: from the tunnels' mouths
PIER_KEEP = 18.0
DECK_KEEP = 14.0
MOUTH_KEEP = 70.0
#: The floor's level under a piece: within this many px of FLOOR_H (its footprint's
#: middle and a ring round it)
LEVEL = 6.0
#: The natural props removed within a piece's radius (px) and this margin
NATURAL = ("rock", "boulder", "pebbles", "deadwood", "deadtree", "bush", "grass")
NATURAL_MARGIN = 10.0


def _facing(dx, dy):
    """The turn (degrees) bringing a model's front (+y) toward map direction (dx, dy)
    (island1_map.py facing)"""
    return math.degrees(math.atan2(-dx, -dy)) % 360


def _x_toward(dx, dy):
    """The turn (degrees) bringing a model's +x toward map direction (dx, dy)"""
    return math.degrees(math.atan2(-dy, dx)) % 360


def _rails(rng):
    """The ore line's segments along RAIL_LINE: (x, y, turn, wagon)"""
    seg = RAIL_LENGTH * DRAWN * RAIL_SCALE / 100.0
    pts = np.asarray(RAIL_LINE, float)
    s = np.concatenate([[0.0], np.cumsum(np.hypot(*np.diff(pts, axis=0).T))])
    out = []
    count = int(s[-1] // seg)
    last = False
    for k in range(count):
        at = (k + 0.5) * seg
        x, y = np.interp(at, s, pts[:, 0]), np.interp(at, s, pts[:, 1])
        a, b = max(0.0, at - seg / 2), min(s[-1], at + seg / 2)
        dx = np.interp(b, s, pts[:, 0]) - np.interp(a, s, pts[:, 0])
        dy = np.interp(b, s, pts[:, 1]) - np.interp(a, s, pts[:, 1])
        # (a train at the depot; elsewhere now and then, never two side by side)
        wagon = k >= count - TRAIN or (not last and rng.uniform() < WAGONS and k > 0)
        last = wagon
        out.append((float(x), float(y), int(round(_facing(dx, dy))) % 360, wagon))
    return out


def pieces():
    """The floor's pieces: (type, variant, x, y, scale %, turn, kind) in their order"""
    rng = np.random.default_rng(SEED)
    out = []

    def worker(x, y, toward=None):
        turn = _facing(toward[0] - x, toward[1] - y) if toward else rng.integers(360)
        out.append(("lavaprop", WORKER, x, y, 100,
                    int(turn + rng.integers(-40, 41)) % 360, "worker"))

    # The race's venue
    for x, y, scale in STANDS:
        out.append(("tinastand", GRANDSTAND, x, y, scale, 0, "stand"))
    x, y, scale = TIMING_TOWER
    out.append(("tinastand", TIMING, x, y, scale, 180, "timing"))
    for x, y, scale in FLAGS:
        out.append(("tinaprop", FLAG, x, y, scale, 0 if y > 6377 else 180, "flag"))
    for x, y in LAMPS:
        out.append(("lamppost", 0, x, y, LAMP_SCALE, 0 if y > 6377 else 180, "lamp"))
    # The ore line and its depot
    for x, y, turn, wagon in _rails(rng):
        out.append(("minecart", WAGON if wagon else RAILS, x, y, RAIL_SCALE, turn,
                    "wagon" if wagon else "rails"))
    x, y, turn = DEPOT_SHOP
    out.append(("lavaprop", WORKSHOP, x, y, 100, turn, "shop"))
    x, y, scale = DEPOT_CRUCIBLE
    out.append(("crucible", 0, x, y, scale, int(rng.integers(360)), "crucible"))
    for cx, cy in ORE:
        for _ in range(int(rng.integers(*ORE_ROCKS))):
            d, a = rng.uniform(0, ORE_SPREAD), rng.uniform(0, 2 * math.pi)
            big = rng.uniform() < 0.4
            out.append(("boulder" if big else "rock", ORE_TINT, cx + d * math.cos(a),
                        cy + d * math.sin(a),
                        int(rng.uniform(80, 130) if big else rng.uniform(70, 120)),
                        int(rng.integers(360)), "rock"))
    for x, y in DEPOT_WORKERS:
        worker(x, y, DEPOT_SHOP[:2])
    # The welders, their sparks, their workers
    for (x, y), (px, py), aside in WELDERS:
        turn = int(round(_facing(px - x, py - y))) % 360
        out.append(("lavaprop", WELDER, x, y, 100, turn, "welder"))
        out.append(("gorgesteam", SPARKS, x, y, 100, turn, "sparks"))
        if aside is not None:
            r = math.radians(turn)
            # (aside of it: along its model's x)
            worker(x + aside * math.cos(r), y - aside * math.sin(r), (px, py))
    # The foreman and his worker
    x, y = FOREMAN_AT
    out.append(("lavaprop", FOREMAN, x, y, 100,
                int(round(_facing(FOREMAN_FACES[0] - x, FOREMAN_FACES[1] - y))) % 360,
                "foreman"))
    worker(*FOREMAN_WORKER, FOREMAN_FACES)
    # The ladles on the lake's banks
    for x, y, (dx, dy) in LADLES:
        out.append(("lavaworks", LADLE, x, y, 100, int(round(_x_toward(dx, dy))) % 360,
                    "ladle"))
    # The workshops by the straight's ends
    for x, y, turn, (wx, wy) in SHOPS:
        out.append(("lavaprop", WORKSHOP, x, y, 100, turn, "shop"))
        worker(wx, wy, (x, y))
    return [(t, v, float(x), float(y), int(s), int(r) % 360, k)
            for t, v, x, y, s, r, k in out]


def light_spots():
    """The floor's light at night (volcano_crater.py light's spots: x, y px, colour,
    strength, spread cells): the workshops' windows, the welders' arcs, the lamp
    posts, the timing board, the ladles' pots"""
    glow = {"shop": GLOW_SHOP, "welder": GLOW_ARC, "lamp": GLOW_LAMP,
            "timing": GLOW_BOARD, "ladle": GLOW_LADLE}
    spots = []
    for _, _, x, y, _, _, kind in pieces():
        if kind in glow:
            power, spread, colour = glow[kind]
            spots.append((x, y, colour, power, spread))
    return spots


def _level(h, cell, x, y, reach):
    """The ground's spread (px) at the footprint's middle and a ring round it, from
    FLOOR_H"""
    rows, cols = h.shape

    def at(px, py):
        j = min(rows - 1, max(0, int(round(py / cell))))
        i = min(cols - 1, max(0, int(round(px / cell))))
        return float(h[j, i])

    ring = [at(x + reach * math.cos(t), y + reach * math.sin(t))
            for t in np.linspace(0, 2 * math.pi, 9)[:-1]]
    return max(abs(z - FLOOR_H) for z in ring + [at(x, y)])


def dress(fin, cell, prop_types, props):
    """The floor's pieces laid (see above; the natural props under them removed), none
    on a road, a tunnel, the lava or off the floor's level. Returns the props"""
    h = fin["h"]
    rows, cols = h.shape
    blocked = fin["road"] | fin.get("tunnel", np.zeros_like(fin["road"])) | fin["lava"]
    laid, dropped, clear = [], [], []
    for kind_type, variant, x, y, scale, turn, kind in pieces():
        if kind_type not in prop_types:
            dropped.append((kind, x, y, "no type"))
            continue
        room = RADIUS.get(kind, 4) * DRAWN * scale / 100.0
        j, i = min(rows - 1, max(0, round(y / cell))), min(cols - 1, max(0, round(x / cell)))
        r = int(math.ceil(min(room, 32.0) / cell))
        if blocked[max(0, j - r):j + r + 1, max(0, i - r):i + r + 1].any():
            dropped.append((kind, x, y, "on a road, a tunnel or the lava"))
            continue
        if kind != "sparks" and _level(h, cell, x, y, room) > LEVEL:
            dropped.append((kind, x, y, "off the floor's level"))
            continue
        laid.append([prop_types.index(kind_type), int(round(x)), int(round(y)), scale,
                     turn, variant])
        clear.append((x, y, room + NATURAL_MARGIN))
    natural = {prop_types.index(t) for t in NATURAL if t in prop_types}
    spots = np.array([(x, y) for x, y, _ in clear])
    reach = np.array([r for _, _, r in clear])
    kept = []
    for p in props:
        if p[0] in natural and len(spots):
            d = np.hypot(spots[:, 0] - p[1], spots[:, 1] - p[2])
            if (d < reach).any():
                continue
        kept.append(p)
    counts = {}
    for p in laid:
        key = prop_types[p[0]] + (" %d" % p[5] if len(p) > 5 and p[5] else "")
        counts[key] = counts.get(key, 0) + 1
    print("lava floor: %d pieces (%s); %d dropped%s; %d natural props removed" % (
        len(laid), ", ".join("%s %d" % kv for kv in sorted(counts.items())),
        len(dropped), "".join(" [%s (%d, %d) %s]" % (k, x, y, why)
                              for k, x, y, why in dropped),
        len(props) - len(kept)))
    return kept + laid


def _mine(types, props):
    """The exported island's floor pieces (as `pieces` lays them): [(kind, prop)]"""
    kinds = {}
    for t, v, _, _, _, _, k in pieces():
        kinds[(t, v)] = k
    out = []
    for p in props:
        if not 0 <= p[0] < len(types):
            continue
        if math.hypot(p[1] - CENTRE[0], p[2] - CENTRE[1]) > FLOOR_R - 4:
            continue
        v = p[5] if len(p) > 5 else 0
        t = types[p[0]]
        kind = kinds.get((t, v))
        if t in ("rock", "boulder"):
            kind = "rock" if v == ORE_TINT and any(
                math.hypot(p[1] - x, p[2] - y) < ORE_SPREAD + 2 for x, y in ORE) else None
        if kind:
            out.append((kind, p))
    return out


def check(info, h, attrs, props):
    """An exported island's crater floor: (problems, report). Its pieces all there, on
    the floor's level, none on a road, a tunnel's mouth, the lava, a pier, nor under a
    deck lower than its top"""
    from boost_pads import height_at
    cell = info["cell"]
    types = info["propTypes"]
    problems, report = [], {}
    attrs = np.asarray(attrs)
    rows, cols = attrs.shape
    mine = _mine(types, props)
    want = {}
    for _, _, _, _, _, _, k in pieces():
        want[k] = want.get(k, 0) + 1
    have = {}
    for k, _ in mine:
        have[k] = have.get(k, 0) + 1
    short = {k: (n, have.get(k, 0)) for k, n in want.items()
             if k != "rock" and have.get(k, 0) < n}
    if short:
        problems.append("lava floor: pieces missing (kind: wanted, laid) %s" % ", ".join(
            "%s: %d, %d" % (k, *v) for k, v in sorted(short.items())))
    decks = [d for d in info.get("decks", []) if d["id"].startswith("lw-")]
    legs = [(p[k], p[k + 1]) for d in decks for p in d.get("piers", []) for k in (3, 6)]
    mouths = [t[e][:2] for t in info.get("tunnels", []) for e in ("a", "b")]
    bad = []
    for kind, p in mine:
        x, y = p[1], p[2]
        scale = p[3] / 100.0
        room = RADIUS.get(kind, 4) * DRAWN * scale
        j, i = min(rows - 1, max(0, round(y / cell))), min(cols - 1, max(0, round(x / cell)))
        r = int(math.ceil(min(room, 32.0) / cell))
        win = attrs[max(0, j - r):j + r + 1, max(0, i - r):i + r + 1]
        g = height_at(h, cell, x, y)
        if (win & 0x80).any():
            bad.append((kind, x, y, "in the lava"))
        elif (win & 0x20).any():
            bad.append((kind, x, y, "on a road"))
        elif kind != "sparks" and _level(h, cell, x, y, room) > LEVEL:
            bad.append((kind, x, y, "off the floor's level"))
        elif any(math.hypot(x - a, y - b) < MOUTH_KEEP for a, b in mouths):
            bad.append((kind, x, y, "at a tunnel's mouth"))
        elif any(math.hypot(x - a, y - b) < PIER_KEEP + room for a, b in legs):
            bad.append((kind, x, y, "on a pier"))
        else:
            top = g + HEIGHT.get(kind, 10) * DRAWN * scale + CLEAR
            for d in decks:
                line = np.asarray(d["line"], float)
                dist = np.hypot(line[:, 0] - x, line[:, 1] - y)
                k = int(np.argmin(dist))
                if dist[k] < d["half"] + d.get("rim", 0) + DECK_KEEP + room and \
                        line[k, 2] < top:
                    bad.append((kind, x, y, "under %s (%.0f px over the ground)" % (
                        d["id"], line[k, 2] - g)))
                    break
    if bad:
        problems.append("lava floor: %d pieces misplaced, %s" % (len(bad), "; ".join(
            "%s (%d, %d) %s" % b for b in bad[:6])))
    report["lava floor"] = ", ".join("%s: %d" % kv for kv in sorted(have.items()))
    return problems, report


def view(base, path):
    """The floor's pieces over the exported island seen from above (PNG)"""
    from PIL import Image, ImageDraw, ImageFont
    from check_island import load
    info, h, attrs, _, props = load(base)
    cell = info["cell"]
    x0, y0, x1, y1 = 21_920, 3_760, 25_200, 7_040
    k = 0.3
    win = (slice(y0 // cell, y1 // cell), slice(x0 // cell, x1 // cell))
    hh, aa = h[win], attrs[win]
    gy, gx = np.gradient(hh)
    shade = np.clip(0.75 - (gx + gy) / 60, 0.25, 1.2)
    t = np.clip((hh - 140) / 500, 0, 1)
    rgb = np.stack([70 + 120 * t, 60 + 80 * t, 55 + 60 * t], -1) * shade[..., None]
    rgb[(aa & 0x20) > 0] = (150, 150, 160)
    rgb[(aa & 0x80) > 0] = (255, 100, 20)
    img = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))
    img = img.resize((int((x1 - x0) * k), int((y1 - y0) * k)), Image.NEAREST)
    d = ImageDraw.Draw(img)
    try:
        font = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial.ttf", 14)
    except OSError:
        font = ImageFont.load_default()

    def at(x, y):
        return (x - x0) * k, (y - y0) * k

    for deck in info.get("decks", []):
        if deck["id"].startswith("lw-"):
            d.line([at(p[0], p[1]) for p in deck["line"]], fill=(205, 205, 225),
                   width=max(1, int(deck["half"] * 2 * k)))
    colours = {"stand": (255, 230, 0), "timing": (255, 255, 255), "flag": (240, 240, 240),
               "lamp": (255, 210, 140), "rails": (150, 110, 80), "wagon": (255, 140, 40),
               "shop": (90, 200, 255), "crucible": (255, 80, 80), "rock": (30, 30, 30),
               "worker": (255, 120, 0), "welder": (120, 255, 255), "foreman": (255, 0, 255),
               "ladle": (255, 60, 60)}
    names = {"stand": "tribune", "timing": "chronométrage", "flag": "drapeau à damier",
             "lamp": "lampadaire", "rails": "rails", "wagon": "wagonnet",
             "shop": "atelier", "crucible": "creuset", "rock": "minerai",
             "worker": "ouvrier", "welder": "robot soudeur", "foreman": "Boulon",
             "ladle": "poche de fonte"}
    counts = {}
    for kind, p in _mine(info["propTypes"], props):
        if kind not in colours:
            continue
        cx, cy = at(p[1], p[2])
        r = 6 if kind in ("stand", "foreman", "ladle", "shop") else 3
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=colours[kind], outline=(0, 0, 0))
        counts[kind] = counts.get(kind, 0) + 1
    d.text((8, 4), "Lava Works : le fond du cratère (lava_floor.py)", fill=(255, 255, 255),
           font=font)
    for n, kind in enumerate(names):
        y = 26 + n * 18
        d.rectangle([8, y + 2, 18, y + 12], fill=colours[kind], outline=(0, 0, 0))
        d.text((24, y), "%s : %d" % (names[kind], counts.get(kind, 0)), fill=(255, 255, 255),
               font=font)
    img.save(path)
    print(path)


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    base = args[0] if args and not args[0].endswith(".png") else os.path.join(
        here, "..", "..", "src", "assets", "hub", "island1")
    from check_island import load
    info, h, attrs, _, props = load(base)
    problems, report = check(info, h, attrs, props)
    print(report)
    for p in problems:
        print("PROBLEM:", p)
    if "--view" in sys.argv:
        view(base, sys.argv[sys.argv.index("--view") + 1])
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    main()
