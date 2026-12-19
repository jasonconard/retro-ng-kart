"""
Lava Works in the volcano, the crater's walls and rim dressed (docs/nuit/lava-works/
cahier.md, its plan 4-decor.png): the factory seen from the island over the rim and
from the floor up its walls. Its floor left to the race's track (lava_track.py): nothing
here farther than the wall's foot's band but the falls' pools.

- the benches (`benches`, called by volcano_crater.py's relief): small level terraces
  cut into the wall (the rock behind cut back, a buttress under the front), each held
  at one height across it: high ones (HIGH: u, the share of the wall's width from its
  foot) under the tall pieces, a corniche part way up (MID) for the pipe runs, the
  workshops, the gears and the falls' lips;
- on the high benches (TALL): tall brick stacks and twin steel stacks, blast furnaces
  (`lavaworks` 1, 2, 4: LANDMARK_VARIANTS, their far models), scaled to stand well over
  the rim (RIM_OVER), their dark smoke over them (`gorgesteam` 2048, 4096, 8192);
- the lava falls (FALLS: `lavafall`) from the corniche's lip down to the floor, each into
  a small pool at the wall's foot (`pools`, called by volcano_crater.py's lava_mask: the
  lake's own lava, level at LAVA_H; half of an ellipse against the wall, no deeper into
  the floor than POOL[1]);
- on the corniche: the great gears' trains turning against the east wall (GEARS:
  `lavaworks` 16), the pipe runs and their catwalks, their corners and lit workshops on
  the south-west and north-east walls (RUNS: `lavaprop` 1, 2, 4), their workers
  (`lavaprop` 32) beside them;
- two gantry cranes on the crest (GANTRIES: `lavaworks` 8, along it);
- the scree: dark rocks and boulders (PROP_TINTS index 4) on the wall's lowest slope,
  in clumps round the crater, above the floor's band kept for the track (SCREE);
- the glow (`light_spots`, added to volcano_crater.py's light): the falls and their
  pools, the furnaces' tapholes, the workshops' windows.

A prop's turn: 0 its front (+y of its model) to the north, 90 to the west; the wall's
pieces face the crater's middle (their model's +x toward the smaller angles round it).
Angles round CENTRE in degrees, 0 east, 90 south (volcano_crater.py's).

Its random numbers: the island's SEED + 8100 (the scree's clumps, the workers' turns).
"""

import math

import numpy as np


def _ring():
    """volcano_crater.py (imported when first needed: its relief calls benches, its
    rim road drawn as it is imported)"""
    import volcano_crater
    return volcano_crater

#: Its random numbers' seed: the island's (island1_map.py SEED, 1987) + 8100
SEED = 1987 + 8100

#: The props drawn 1.5 times their model's units (island1_map.py HUB_PROP_SCALE)
DRAWN = 1.5
#: `lavaworks` (hub-props.ts LAVA_WORKS.bits), `lavaprop` (LAVA_PROP.bits),
#: `gorgesteam` (GORGE_STEAM.bits: Lava Works' smoke)
STACK, PAIR, FURNACE, GANTRY, GEAR = 1, 2, 4, 8, 16
PIPE, ELBOW, WORKSHOP, WORKER = 1, 2, 4, 32
SMOKE = {STACK: 2048, PAIR: 4096, FURNACE: 8192}
#: Their tops (model units: LAVA_WORKS stack.top, pair.tops' highest, furnace.top)
TOPS = {STACK: 132.0, PAIR: 96.0, FURNACE: 93.0}
#: A pipe run's section's length (model units: LAVA_PROP.pipe.half * 2)
PIPE_LENGTH = 40.0
#: The blast furnace's span along its x (model units: its plinth from -14, its dust
#: catcher to 36): its bench centred on it
FURNACE_SPAN = (-14.0, 36.0)

# --- The benches: (u, its half depth across the wall px); the easing round each (px)
HIGH = (0.667, 42.0)
MID = (0.38, 30.0)
EASE = 40.0
#: ...on the front, under the bench (a buttress down to the wall below: no sheer step)
EASE_FRONT = 44.0
#: The tall pieces on the high benches: (degrees, variant, scale %)
#: (none under the rim road's stretch along the crest, 185..258 degrees: its banks eased
#: down the wall's top from its lowered bed, no level bench left there)
TALL = [(31.0, FURNACE, 140), (42.0, STACK, 120), (80.0, STACK, 120),
        (92.0, PAIR, 130), (129.0, PAIR, 130), (149.0, FURNACE, 140),
        (330.0, STACK, 120)]
#: px a tall piece's top stands over the rim at least (check)
RIM_OVER = 50.0
#: The corniche's stretches (degrees, from, to): the south-west's pipes, the west's and
#: the north-west's falls, the north-east's pipes and the east's gears; none where a
#: tall piece's bench is (between them), nor up the plunge (volcano_crater.py PLUNGE)
CORNICHES = [(100.0, 120.0), (160.0, 190.0), (207.0, 250.0), (336.0, 383.0)]

# --- The falls (degrees), their foot this far inside the wall's foot (px); their
#: pools: (half length along the wall, depth into the floor px), their banks (px)
FALLS = [166.0, 185.0, 215.0, 243.0, 2.0]
FALL_IN = 14.0
POOL = (80.0, 46.0)
POOL_BANK = 30.0
#: The fall's model (hub-props.ts lavaFall: its height, model units)
FALL_HEIGHT = 20.0

# --- On the corniche: the gears' trains (degrees), px toward the rock from its middle
GEARS = [8.0, 14.0, 20.0]
GEAR_BACK = 14.0
#: The pipe runs: (first degrees: its corner, sections, a workshop at its end); px
#: toward the rock from the corniche's middle (the pipes, the workshop) and out of it
#: (the workers)
RUNS = [(103.0, 5, True), (339.0, 5, True)]
PIPE_BACK = 6.0
SHOP_BACK = 2.0
WORKER_OUT = 12.0
#: Workers per run (along its sections)
WORKERS = 2
#: The workers up on the catwalks: per run, where along it (in sections from its
#: corner); their feet on its deck (LAVA_PROP.pipe.deck, model units)
DECK_WORKERS = (1.3, 2.9, 4.5)
DECK = 11.6
#: `lavaprop`'s slope span (island.ts SLOPED_PROPS: its bits under it) and its codes
#: (as mountain_roads.py: grade in hundredths + SLOPE_ZERO, plus SLOPE_CODES x the lift
#: in tenths of px + LIFT_ZERO): a worker lifted onto the deck, level
KIT_SPAN = 64
SLOPE_ZERO, SLOPE_CODES, LIFT_ZERO = 64, 128, 32

# --- The gantry cranes on the crest (degrees, px from its outer edge, CREST_R)
GANTRIES = [(25.0, -40.0), (110.0, -40.0)]

# --- The scree: a clump every (degrees), its rocks (from, to), on the wall's level
#: spots only (px from its foot: from, to; the benches, the ledge: a rock on the steep
#: wall stood on its middle, its downhill side hanging in the air), SCREE_TRIES spots
#: tried for each; none within these spans (degrees: the plunge's foot, the forges'
#: tunnel, the tower's wall of the track) nor by a fall
SCREE_STEP = 6.0
SCREE_ROCKS = (2, 5)
SCREE_ACROSS = (20.0, 180.0)
SCREE_TRIES = 8
#: A rock's ground: level within this many px per px of its radius (round it, at its
#: blob's edge: lowpoly.ts rock 6, boulder 10 model units); the same for any rock or
#: boulder on the walls (check: none hanging off the slope)
SCREE_LEVEL = 0.35
ROCK_RADIUS = {"rock": 6.0, "boulder": 10.0}
SCREE_OFF = [(292.0, 328.0), (50.0, 76.0), (138.0, 158.0)]
SCREE_TINT = 4
#: px round a fall kept clear of scree (its pool)
SCREE_FALL = 100.0

# --- The glow: (strength, spread cells) of a fall (at its foot and part way up), a
#: furnace's taphole, a workshop's windows; their colours
GLOW_FALL = (0.9, 5.0)
GLOW_FURNACE = (0.6, 3.5)
GLOW_SHOP = (0.35, 2.0)
GLOW_LAVA = (255, 120, 40)
GLOW_WARM = (255, 190, 110)

#: The natural props removed under the pieces (and within CLEAR px of their middle)
NATURAL = ("rock", "boulder", "deadtree", "bush", "pebbles", "deadwood", "grass",
           "flowers", "pine", "oak", "birch")
CLEAR = {"stack": 28.0, "pair": 34.0, "furnace": 80.0, "gantry": 105.0, "gear": 30.0,
         "pipe": 34.0, "workshop": 34.0, "worker": 8.0, "fall": 70.0, "rock": 12.0}


def _u_radius(u):
    """px from CENTRE (the wall's wander left out) at u across the wall"""
    vc = _ring()
    return vc.FLOOR_R + u * (vc.WALL_R - vc.FLOOR_R)


def _wall_px(deg, radius):
    """The map px point at (degrees, radius px with the wall's wander left out)"""
    vc = _ring()
    a = math.radians(deg)
    r = radius + float(vc._wave(np.array([a]), vc.WANDER, vc.SEED)[0])
    return vc.CENTRE[0] + r * math.cos(a), vc.CENTRE[1] + r * math.sin(a)


def _turn_in(deg):
    """A wall piece's turn: its front (+y) toward the crater's middle"""
    a = math.radians(deg)
    return int(round(math.degrees(math.atan2(math.cos(a), math.sin(a))))) % 360


def _along(deg, px):
    """Degrees round the crater for px along the wall at the corniche"""
    return math.degrees(px / _u_radius(MID[0]))


def bench_list():
    """The benches: (degrees from, to, u, half depth px)"""
    out = []
    for deg, variant, scale in TALL:
        k = DRAWN * scale / 100.0
        if variant == FURNACE:
            half = (FURNACE_SPAN[1] - FURNACE_SPAN[0]) / 2 * k + 6.0
        else:
            half = 26.0 * k
        span = math.degrees(half / _u_radius(HIGH[0]))
        out.append((deg - span, deg + span, HIGH[0], HIGH[1]))
    for a0, a1 in CORNICHES:
        out.append((a0, a1, MID[0], MID[1]))
    return out


def benches(u, angle):
    """The wall's u (0 at its foot, 1 at the crest; volcano_crater.py relief) held at
    each bench's own across it, eased back to the wall round it. `angle`: radians"""
    vc = _ring()
    deg = np.degrees(angle)
    out = u
    for a0, a1, ub, half in bench_list():
        radius = _u_radius(ub)
        mid = (a0 + a1) / 2
        d = np.abs((deg - mid + 180.0) % 360.0 - 180.0)
        along = np.maximum(0.0, d - (a1 - a0) / 2) * math.pi / 180 * radius
        across = np.abs(u - ub) * (vc.WALL_R - vc.FLOOR_R)
        ease = np.where(u < ub, EASE_FRONT, EASE)
        w = (1 - vc._smooth(along / EASE)) * (1 - vc._smooth((across - half) / ease))
        out = out + (ub - out) * w
    return out


def pools(px, py):
    """The falls' pools (map px points): (lava mask, depth under FLOOR_H px) as
    volcano_crater.py's lava_mask: half of an ellipse against the wall's foot each"""
    vc = _ring()
    dx, dy = px - vc.CENTRE[0], py - vc.CENTRE[1]
    a = np.arctan2(dy, dx)
    r = np.hypot(dx, dy) - vc._wave(a, vc.WANDER, vc.SEED)
    lava = np.zeros(np.shape(px), bool)
    depth = np.zeros(np.shape(px))
    along_r, deep = POOL
    for deg in FALLS:
        d = np.abs((np.degrees(a) - deg + 180.0) % 360.0 - 180.0)
        along = d * math.pi / 180 * vc.FLOOR_R
        across = np.maximum(0.0, vc.FLOOR_R - r)
        e = np.hypot(along / along_r, across / deep)
        # (px out of it: on the floor round the ellipse, up the wall past its foot)
        edge = np.maximum((e - 1) * deep, r - (vc.FLOOR_R + 4.0))
        lava |= edge < 0
        depth = np.maximum(depth, (vc.FLOOR_H - vc.LAVA_H) * (1 - vc._smooth(edge / POOL_BANK)))
    return lava, depth


def _tall():
    """The tall pieces: (variant, x, y, scale, turn)"""
    out = []
    for deg, variant, scale in TALL:
        x, y = _wall_px(deg, _u_radius(HIGH[0]))
        turn = _turn_in(deg)
        if variant == FURNACE:
            # (its span along its x centred on the bench: its origin moved back along it)
            shift = (FURNACE_SPAN[0] + FURNACE_SPAN[1]) / 2 * DRAWN * scale / 100.0
            r = math.radians(turn)
            x -= shift * math.cos(r)
            y += shift * math.sin(r)
        out.append((variant, x, y, scale, turn))
    return out


def _lift(lift):
    """A `lavaprop` worker's hue lifted `lift` px over the ground, level"""
    code = SLOPE_ZERO + SLOPE_CODES * (max(0, int(round(lift * 10))) + LIFT_ZERO)
    return WORKER + KIT_SPAN * code


def _runs():
    """The pipe runs' pieces: (variant, x, y, turn); the workers' places (x, y); the
    catwalks' workers' (x, y, degrees round the crater, the run's piece under it)"""
    pieces, workers, decks = [], [], []
    step = _along(0, PIPE_LENGTH * DRAWN)
    rb = _u_radius(MID[0])
    for first, sections, shop in RUNS:
        x, y = _wall_px(first, rb + PIPE_BACK)
        pieces.append((ELBOW, x, y, _turn_in(first)))
        for k in range(1, sections + 1):
            deg = first + k * step
            x, y = _wall_px(deg, rb + PIPE_BACK)
            pieces.append((PIPE, x, y, _turn_in(deg)))
        if shop:
            deg = first + (sections + 1) * step + _along(0, 10.0)
            x, y = _wall_px(deg, rb + SHOP_BACK)
            pieces.append((WORKSHOP, x, y, _turn_in(deg)))
        for k in range(WORKERS):
            deg = first + (1.5 + k * (sections - 1) / max(1, WORKERS - 1)) * step
            workers.append(_wall_px(deg, rb - WORKER_OUT))
        for along in DECK_WORKERS:
            deg = first + along * step
            # (the section's middle under it: its ground the deck's base)
            under = _wall_px(first + round(along) * step, rb + PIPE_BACK)
            decks.append((*_wall_px(deg, rb + PIPE_BACK), deg, under))
    return pieces, workers, decks


def _fall_lip(deg):
    """A fall's foot (map px) and its lip's height (px: the corniche's, its wall's
    wander left out)"""
    vc = _ring()
    return _wall_px(deg, vc.FLOOR_R - FALL_IN)


def light_spots():
    """The walls' light at night (volcano_crater.py light's spots: x, y px, colour,
    strength, spread cells): the falls (their foot, part way up), the furnaces'
    tapholes, the workshops' windows"""
    vc = _ring()
    spots = []
    for deg in FALLS:
        x, y = _wall_px(deg, vc.FLOOR_R - FALL_IN)
        spots.append((x, y, GLOW_LAVA, *GLOW_FALL))
        x, y = _wall_px(deg, _u_radius(MID[0] * 0.5))
        spots.append((x, y, GLOW_LAVA, GLOW_FALL[0] * 0.6, GLOW_FALL[1] * 0.8))
    for variant, x, y, scale, turn in _tall():
        if variant == FURNACE:
            r = math.radians(turn)
            # (its taphole on its front, +y)
            k = 14.5 * DRAWN * scale / 100.0
            spots.append((x - k * math.sin(r), y - k * math.cos(r), GLOW_LAVA,
                          *GLOW_FURNACE))
    pieces, _, _ = _runs()
    for variant, x, y, turn in pieces:
        if variant == WORKSHOP:
            spots.append((x, y, GLOW_WARM, *GLOW_SHOP))
    return spots


def rock_tilt(ground, kind, x, y, scale):
    """A rock's or a boulder's ground's rise and fall round it (px, at its blob's edge;
    `ground(x, y)`: the ground's height) and the most allowed (SCREE_LEVEL)"""
    reach = ROCK_RADIUS[kind] * DRAWN * scale / 100.0
    g = ground(x, y)
    tilt = max(abs(ground(x + reach * math.cos(t), y + reach * math.sin(t)) - g)
               for t in np.linspace(0, 2 * math.pi, 9)[:-1])
    return tilt, SCREE_LEVEL * reach


def dress(fin, cell, prop_types, props):
    """The walls' and the rim's pieces laid (see above; the natural props under them
    removed). Returns the props"""
    vc = _ring()
    h = fin["h"]
    rng = np.random.default_rng(SEED)
    works, kit = prop_types.index("lavaworks"), prop_types.index("lavaprop")
    steam, fall = prop_types.index("gorgesteam"), prop_types.index("lavafall")
    rock, boulder = prop_types.index("rock"), prop_types.index("boulder")
    out, clear = [], []

    def put(kind, x, y, scale, turn, hue, room):
        out.append([kind, int(round(x)), int(round(y)), int(scale), int(turn) % 360,
                    int(hue)])
        clear.append((x, y, CLEAR[room]))

    # The tall pieces and their smoke
    tops = []
    for variant, x, y, scale, turn in _tall():
        name = {STACK: "stack", PAIR: "pair", FURNACE: "furnace"}[variant]
        put(works, x, y, scale, turn, variant, name)
        out.append([steam, *out[-1][1:5], SMOKE[variant]])
        ground = float(vc._height(h, cell, x, y)[0])
        tops.append(ground + TOPS[variant] * DRAWN * scale / 100.0 - vc.RIM_H)
    # The falls: scaled to the drop from the corniche's lip to the lava
    drops = []
    for deg in FALLS:
        x, y = _fall_lip(deg)
        lx, ly = _wall_px(deg, _u_radius(MID[0]))
        drop = float(vc._height(h, cell, lx, ly)[0]) - vc.LAVA_H
        drops.append(drop)
        scale = int(math.floor((drop + 2.0) / (FALL_HEIGHT * DRAWN) * 100))
        put(fall, x, y, scale, _turn_in(deg), 0, "fall")
    # The gears against the east wall, on the corniche
    for deg in GEARS:
        x, y = _wall_px(deg, _u_radius(MID[0]) + GEAR_BACK)
        put(works, x, y, 100, _turn_in(deg), GEAR, "gear")
    # The pipe runs, their workshops and workers
    pieces, workers, decks = _runs()
    for variant, x, y, turn in pieces:
        put(kit, x, y, 100, turn, variant,
            {PIPE: "pipe", ELBOW: "pipe", WORKSHOP: "workshop"}[variant])
    for x, y in workers:
        deg = math.degrees(math.atan2(y - vc.CENTRE[1], x - vc.CENTRE[0])) % 360
        put(kit, x, y, 100, _turn_in(deg) + int(rng.integers(-60, 61)), WORKER, "worker")
    # (up on the catwalks: their feet on the deck, facing along it or over the rail)
    for x, y, deg, (ux, uy) in decks:
        deck = float(vc._height(h, cell, ux, uy)[0]) + DECK * DRAWN
        lift = deck - float(vc._height(h, cell, x, y)[0])
        turn = _turn_in(deg) + int(rng.choice([-90, 0, 90])) + int(rng.integers(-25, 26))
        put(kit, x, y, 100, turn, _lift(lift), "worker")
    # The gantry cranes on the crest, along it
    for deg, inside in GANTRIES:
        x, y = _wall_px(deg, vc.CREST_R + inside)
        put(works, x, y, 100, _turn_in(deg), GANTRY, "gantry")
    # The scree on the wall's level spots (its benches, its ledge), clear of the pieces
    def ground(x, y):
        return float(vc._height(h, cell, x, y)[0])

    falls = [_fall_lip(deg) for deg in FALLS]
    pieces = list(clear)
    for deg in np.arange(0.0, 360.0, SCREE_STEP):
        deg = float(deg + rng.uniform(-SCREE_STEP / 3, SCREE_STEP / 3))
        count = int(rng.integers(*SCREE_ROCKS))
        if any(a0 <= deg % 360 <= a1 for a0, a1 in SCREE_OFF):
            continue
        for _ in range(count):
            big = rng.uniform() < 0.4
            scale = rng.uniform(90, 160) if big else rng.uniform(70, 140)
            kind = "boulder" if big else "rock"
            turn = rng.integers(360)
            for _ in range(SCREE_TRIES):
                d = deg + rng.uniform(-1.6, 1.6)
                x, y = _wall_px(d, vc.FLOOR_R + rng.uniform(*SCREE_ACROSS))
                if min(math.hypot(x - fx, y - fy) for fx, fy in falls) < SCREE_FALL:
                    continue
                if any(math.hypot(x - px, y - py) < r for px, py, r in pieces):
                    continue
                tilt, most = rock_tilt(ground, kind, x, y, scale)
                # (a margin: the island's heights written rounded, eased after)
                if tilt <= most * 0.7:
                    put(boulder if big else rock, x, y, scale, turn, SCREE_TINT, "rock")
                    break
    # (the natural props under them removed; none of the pieces on a road or a tunnel)
    natural = {prop_types.index(t) for t in NATURAL if t in prop_types}
    spots = np.array([(x, y) for x, y, _ in clear])
    reach = np.array([r for _, _, r in clear])
    kept = []
    for p in props:
        if p[0] in natural:
            d = np.hypot(spots[:, 0] - p[1], spots[:, 1] - p[2])
            if (d < reach).any():
                continue
        kept.append(p)
    rows, cols = h.shape
    blocked = fin["road"] | fin.get("tunnel", np.zeros_like(fin["road"]))
    laid = [p for p in out if not blocked[min(rows - 1, max(0, round(p[2] / cell))),
                                          min(cols - 1, max(0, round(p[1] / cell)))]]
    counts = {}
    for p in laid:
        key = prop_types[p[0]] + (" %d" % (p[5] % KIT_SPAN if p[0] == kit else p[5])
                                   if p[0] in (works, kit, steam) else "")
        counts[key] = counts.get(key, 0) + 1
    print("lava walls: %d pieces (%s), %d off a road; the tall pieces' tops %s px over "
          "the rim; the falls' drops %s px; %d natural props removed" % (
              len(laid), ", ".join("%s %d" % kv for kv in sorted(counts.items())),
              len(out) - len(laid), "/".join("%.0f" % t for t in tops),
              "/".join("%.0f" % d for d in drops), len(props) - len(kept)))
    return kept + laid


def settle_rocks(props, prop_types, h, cell):
    """The rocks and boulders on the crater's walls (the scree, the island's own) on
    the heights as written: those hanging off the slope removed (`h`: px). Returns the
    props"""
    vc = _ring()
    from boost_pads import height_at

    def ground(x, y):
        return height_at(h, cell, x, y)

    def hanging(p):
        kind = prop_types[p[0]]
        if kind not in ROCK_RADIUS:
            return False
        if not vc.FLOOR_R < math.hypot(p[1] - vc.CENTRE[0], p[2] - vc.CENTRE[1]) \
                < vc.CREST_R:
            return False
        tilt, most = rock_tilt(ground, kind, p[1], p[2], p[3])
        return tilt > most

    kept = [p for p in props if not hanging(p)]
    print("lava walls: %d rocks hanging off the walls' slope removed"
          % (len(props) - len(kept)))
    return kept


def check(info, h, attrs, props):
    """An exported island's crater walls: (problems, report). Its falls each in its pool
    (lava at its foot); the pieces on the wall and the rim on dry ground, level under
    them; the tall pieces well over the rim"""
    vc = _ring()
    cell = info["cell"]
    types = info["propTypes"]
    problems, report = [], {}
    if any(t not in types for t in ("lavaworks", "lavaprop", "lavafall")):
        return ["lava walls: no lavaworks, lavaprop nor lavafall among the prop types"], \
            report
    from boost_pads import height_at
    works, kit = types.index("lavaworks"), types.index("lavaprop")
    fall = types.index("lavafall")
    attrs = np.asarray(attrs)
    rows, cols = attrs.shape

    def lava_near(x, y, reach=1):
        j, i = int(round(y / cell)), int(round(x / cell))
        win = attrs[max(0, j - reach):j + reach + 1, max(0, i - reach):i + reach + 1]
        return bool((win & 0x80).any())

    def radius(p):
        return math.hypot(p[1] - vc.CENTRE[0], p[2] - vc.CENTRE[1])

    falls = [p for p in props if p[0] == fall and radius(p) < vc.CREST_R]
    dry = [f for f in falls if not lava_near(f[1], f[2])]
    if len(falls) < 4:
        problems.append("lava walls: %d lava falls in the crater (4 at least)" % len(falls))
    if dry:
        problems.append("lava walls: %d falls with no lava at their foot, first (%d, %d)"
                        % (len(dry), dry[0][1], dry[0][2]))
    # (the walls' and the rim's pieces: those past the wall's foot)
    mine = [p for p in props if p[0] in (works, kit) and radius(p) > vc.FLOOR_R + 10 and
            radius(p) < vc.CREST_R + 60]
    wet = [p for p in mine if lava_near(p[1], p[2], 0)]
    if wet:
        problems.append("lava walls: %d pieces in the lava, first %s %d (%d, %d)" % (
            len(wet), types[wet[0][0]], wet[0][5], wet[0][1], wet[0][2]))
    uneven, low = [], []
    for p in mine:
        g = height_at(h, cell, p[1], p[2])
        if p[0] == works and p[5] in TOPS:
            over = g + TOPS[p[5]] * DRAWN * p[3] / 100.0 - vc.RIM_H
            if over < RIM_OVER:
                low.append((p, over))
        if p[0] == works and p[5] in (GEAR, GANTRY) or \
                p[0] == kit and p[5] % KIT_SPAN == WORKER:
            continue
        # (its footprint's middle and a ring round it: level ground)
        reach = 10.0 * DRAWN * p[3] / 100.0
        ring = [height_at(h, cell, p[1] + reach * math.cos(t), p[2] + reach * math.sin(t))
                for t in np.linspace(0, 2 * math.pi, 9)[:-1]]
        if max(abs(z - g) for z in ring) > 8.0:
            uneven.append((p, max(abs(z - g) for z in ring)))
    if uneven:
        problems.append("lava walls: %d pieces on uneven ground, first %s %d (%d, %d) "
                        "%.0f px" % (len(uneven), types[uneven[0][0][0]],
                                     uneven[0][0][5], uneven[0][0][1], uneven[0][0][2],
                                     uneven[0][1]))
    if low:
        problems.append("lava walls: %d tall pieces under %.0f px over the rim, first "
                        "(%d, %d) %.0f px" % (len(low), RIM_OVER, low[0][0][1],
                                              low[0][0][2], low[0][1]))
    # (the rocks and boulders on the walls: on level ground, none hanging off the slope)
    def ground(x, y):
        return height_at(h, cell, x, y)

    rocks = [p for p in props if types[p[0]] in ROCK_RADIUS and
             vc.FLOOR_R < radius(p) < vc.CREST_R]
    hanging = []
    for p in rocks:
        tilt, most = rock_tilt(ground, types[p[0]], p[1], p[2], p[3])
        if tilt > most:
            hanging.append((p, tilt, most))
    if hanging:
        p, tilt, most = hanging[0]
        problems.append("lava walls: %d rocks or boulders hanging off the walls' slope, "
                        "first %s (%d, %d) %.0f px round it (%.0f at most)" % (
                            len(hanging), types[p[0]], p[1], p[2], tilt, most))
    report["lava walls' rocks"] = len(rocks)
    # (the catwalks' workers: lifted onto them)
    lifted = [p for p in mine if p[0] == kit and p[5] >= KIT_SPAN]
    if len(lifted) < 4:
        problems.append("lava walls: %d workers up on the catwalks (4 at least)"
                        % len(lifted))
    report["lava walls' catwalk workers"] = len(lifted)
    counts = {}
    for p in mine + falls:
        hue = p[5] if len(p) > 5 else 0
        key = "%s %d" % (types[p[0]], hue % KIT_SPAN if p[0] == kit else hue)
        counts[key] = counts.get(key, 0) + 1
    report["lava walls"] = "%s" % ", ".join("%s: %d" % kv for kv in sorted(counts.items()))
    return problems, report
