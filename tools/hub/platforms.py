"""
The props the kart drives onto (engine: hub-platforms.ts): a prop's top is a ground of
its own over the island's (the relief is a height field, one height per point), as a
tunnel's floor is one under it. island.json's `platforms` lists them, read by the
engine as one more ground, chosen by the kart's height (hub-tunnels.ts TunnelTerrain):

- a strip: straight from `a` to `b` (map px), its height at both ends (px), half its
  driven width, a rim along each side or none (a ramp, a step);
- a surface: the prop's own shape, its heights (px) on a grid of SURFACE_CELL px from
  (x, y), `cols` a row, null where the prop is not (the alien ship's hull, a half
  tunnel's rock).

- A prop's platforms are described with its model, in its frame (PLATFORM_PROPS, model
  units: the same numbers as hub-platforms.ts PLATFORM_PROPS, from which the models
  are drawn; hub-platforms.spec.ts compares them): by type and variant (0: every
  variant), strips, a `lens` (a disc's profile from its rim to its axis, lying tilted)
  or a `ridge` (a profile across the model's x, along its y). Each prop of such a type
  gets them, turned, scaled, leaning with its road if it is sloped (SLOPED: its grade
  and lift in its hue, as island.ts SLOPED_PROPS). The shapes are sampled on a grid,
  one surface for the pieces that touch (a half tunnel's segments: the highest).
- The jumps of their own (LAUNCH_RAMPS: `launchramp`, the last of PROP_TYPES) are
  placed here: at their place (moved a little, place_ramp: off the roads and the
  water, on the evenest ground), turned toward their target.
- A strip with a `launch` is a jump: its flight simulated with the engine's rules at
  every speed from FLIGHT_SPEEDS (simulate), the corridor from its lip to its farthest
  landing and LAND_ROLL px beyond cleared of everything but the animals (and the run-up
  before its foot); nothing built may stand there, no water (platform_faults).
- Round a lens (the ship: the kart drives off it any way), SURFACE_CLEAR px cleared
  too; anything removable under a low strip (a rock through a ramp) as well.

island1_map.py's export calls lay_platforms last of the props (after the animals: every
other prop stays where it was; `np.random.default_rng(SEED + 2900)` only turns the
jumps' places' ties); check_island.py checks the exported platforms with
platform_faults.
"""

import json
import math

import numpy as np

from boost_pads import height_at
from mountain_roads import (CLEARED, LIFT_ZERO, SLOPE_CODES, SLOPE_SPAN,
                            SLOPE_ZERO)

#: The props driven onto: by type and variant (its hue; "0": every variant), their
#: platforms in the model's frame (model units). A strip: a, b, half, rims (left and
#: right of a -> b), boost (a speed factor and its time, ms), launch (the vertical
#: speed leaving b, px per tick). A lens: its radius, its tilt (radians, its +y side
#: down), its lift, its top's profile (radius, height) from its rim to its axis. A
#: ridge: half its length along y, its profile (x, height).
#: The same as hub-platforms.ts PLATFORM_PROPS (hub-platforms.spec.ts reads this JSON).
PLATFORM_PROPS = json.loads("""
{
  "alienship": {
    "0": [
      {"lens": {"radius": 80, "tilt": 0.3, "lift": 5,
                "top": [[80, 1.5], [66, 8], [44, 14], [25, 17], [19, 24], [10, 29],
                        [0, 30.5]]}}
    ]
  },
  "launchramp": {
    "0": [
      {"a": [0, 70, -8], "b": [0, -10, 22], "half": 13, "rims": [2.5, 2.5],
       "boost": [1.5, 2500]},
      {"a": [0, -10, 22], "b": [0, -64, 48], "half": 13, "rims": [2.5, 2.5],
       "boost": [1.5, 5000], "launch": 1.2}
    ]
  },
  "ruinsteps": {
    "0": [
      {"a": [-18, 0, 3], "b": [18, 0, 3], "half": 14},
      {"a": [-15, 0, 5.9], "b": [15, 0, 5.9], "half": 11},
      {"a": [-12, 0, 8.8], "b": [12, 0, 8.8], "half": 8},
      {"a": [-9, 0, 11.7], "b": [9, 0, 11.7], "half": 5}
    ]
  },
  "cliffgallery": {
    "1": [{"ridge": {"half": 12, "top": [[25.6, 27], [21, 30], [12, 33.5], [0, 38],
                                         [-12, 42.5], [-24, 45], [-33, 41], [-41, 30],
                                         [-47, 14], [-50, -8]]}}],
    "9": [{"ridge": {"half": 12, "top": [[25.6, 27], [21, 30], [12, 33.5], [0, 38],
                                         [-12, 42.5], [-24, 45], [-33, 41], [-41, 30],
                                         [-47, 14], [-50, -8]]}}]
  }
}
""")
#: The sloped types' hue span (island.ts SLOPED_PROPS)
SLOPED = {"cliffgallery": SLOPE_SPAN}
#: The props drawn this much bigger than their model (island.ts HUB_PROP_SCALE)
HUB_PROP_SCALE = 1.5
#: The engine's rules (hub-platforms.ts PLATFORM_STEP; racer.ts)
STEP = 6.0
GRAVITY = 0.022
#: A jump's rings (decks.py `rings`; hub-rings.ts the same): a kart through one (its
#: middle RING_KART px over its wheels, within the ring's radius in its plane) is
#: boosted: its speed factor 1 + RING_STEP for each ring through in this flight (the
#: third: a boost pad's 1.5), RING_TIME ticks (hub-rings.ts RING_BOOST.time, 1 500 ms
#: at 60 ticks a second), and RING_LIFT px a tick more vertical speed. The factor
#: replaces a boost the kart has (the stronger kept): a flight faster than RING_TOP
#: (px a tick: over 150cc's full speed, under 200cc's) taken as RING_TOP boosted, its
#: flight never faster than RING_TOP x 1.5 by the rings (hub-rings.ts RING_BOOST.top,
#: ringBonus: the same)
RING_KART = 5.0
RING_TOP = 2.0
RING_STEP = 1.0 / 6.0
RING_LIFT = 0.1
RING_TIME = 90

#: The jumps of their own: where (px; the player's spot), what they jump toward (px)
#: (le tremplin du désert vers le vaisseau ; un temps déplacé à l'est du vaisseau
#: quand la Mine de cristaux était sous le désert de sable, revenu à sa place quand
#: elle est partie dans le désert de cristaux)
LAUNCH_RAMPS = [{"at": (18152, 14388), "toward": (19210, 14540)}]
LAUNCH_TYPE = "launchramp"
#: Their place moved this far at most (px, every RAMP_NUDGE_STEP), their footprint
#: (px along their way before and beyond their middle, across) off the roads and water
RAMP_NUDGE = 48
RAMP_NUDGE_STEP = 8
RAMP_FOOT = (120.0, 110.0, 30.0)

#: A surface's grid (px)
SURFACE_CELL = 6.0
#: Two pieces' middles this near (px) make one surface (a half tunnel's segments)
SURFACE_JOIN = 60.0
#: Round a lens, beyond its rim: cleared this far (px)
SURFACE_CLEAR = 260.0
#: Props this near a low strip count as under it (px); a strip this far over the
#: ground at most has the removable props under it removed
UNDER = 10.0
LOW = 40.0

#: A jump's speeds simulated (px per tick: a crawl to 200cc boosted and more)
FLIGHT_SPEEDS = np.arange(0.2, 4.61, 0.2)
#: Its corridor (px): beyond its farthest landing, its half width at the lip beyond
#: the strip's, widening this much per px flown; the run-up before its foot
LAND_ROLL = 180.0
LAND_HALF = 34.0
LAND_SPREAD = 0.12
RUN_UP = 150.0
#: The props that count for nothing (low, soft, in the air; the animals)
IGNORED = ("grass", "flowers", "pebbles", "deadwood", "fern", "bones", "reeds",
           "lilypads", "glowreed", "birds", "butterflies", "fish", "crabs", "wisps",
           "squirrel", "monkey", "crocodile", "scorpion", "reindeer", "fox", "owl",
           "frog", "flamingo", "turtle", "lizard", "ibex", "hare", "parrot", "bat",
           "penguin", "yak", "wolf", "eagle", "macaque")
#: The props a jump's corridor or a ship's surroundings may take the place of
REMOVABLE = CLEARED + ("aliendebris", "bush", "log", "hoodoo", "basalt", "crystal",
                       "petrified", "ruinblock", "ruinbroken", "ruincolumn",
                       "ruinfallen")
#: The island's flags (island1_map.py A_*)
A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 0x10, 0x20, 0x40, 0x80


def _flag(attrs, cell, x, y):
    j = min(attrs.shape[0] - 1, max(0, int(round(y / cell))))
    i = min(attrs.shape[1] - 1, max(0, int(round(x / cell))))
    return int(attrs[j, i])


def _inside(h, cell, x, y, margin=64):
    return margin <= x <= (h.shape[1] - 1) * cell - margin and \
        margin <= y <= (h.shape[0] - 1) * cell - margin


def is_surface(platform):
    return "heights" in platform


def prop_variant(prop, name):
    """A prop's variant (its hue under its type's slope span), its grade along its
    model's +y and its lift (px): island.ts propVariant, propSlope"""
    hue = prop[5] if len(prop) > 5 else 0
    span = SLOPED.get(name, 0)
    if span <= 0 or hue < span:
        return hue, 0.0, 0.0
    code = hue // span
    return hue % span, (code % SLOPE_CODES - SLOPE_ZERO) / 100, \
        (code // SLOPE_CODES - LIFT_ZERO) / 10


class Frame:
    """A prop's model frame on the map: as hub-props.ts PropPlacer draws it"""

    def __init__(self, prop, name, h, cell):
        self.x, self.y = prop[1], prop[2]
        self.k = prop[3] / 100 * HUB_PROP_SCALE
        rot = math.radians(prop[4])
        self.cos, self.sin = math.cos(rot), math.sin(rot)
        self.variant, self.grade, lift = prop_variant(prop, name)
        self.base = height_at(h, cell, self.x, self.y) - 0.5 + lift

    def to_map(self, point):
        """A model point (x, y, z) on the map: x, y, height (px)"""
        x, y, z = point
        return (self.x + (x * self.cos - y * self.sin) * self.k,
                self.y - (x * self.sin + y * self.cos) * self.k,
                self.base + (z + self.grade * y) * self.k)

    def to_model(self, x, y):
        """Map points (arrays or numbers) in the model's frame (x, y)"""
        ox, oy = (x - self.x) / self.k, -(y - self.y) / self.k
        return ox * self.cos + oy * self.sin, -ox * self.sin + oy * self.cos


def _profile(top, r):
    """A profile's height at r (its points by decreasing r), clamped to its ends"""
    rs = np.array([p[0] for p in top], float)[::-1]
    zs = np.array([p[1] for p in top], float)[::-1]
    return np.interp(r, rs, zs)


def lens_top(lens, x, y):
    """A lens' top over points of the ground (model x, y), as it lies tilted: its
    heights, NaN beyond its rim (hub-platforms.ts lensTop: the same)"""
    c, s = math.cos(lens["tilt"]), math.sin(lens["tilt"])
    x, y = np.asarray(x, float), np.asarray(y, float)
    z = np.zeros_like(x)
    out = np.zeros(x.shape, bool)
    for _ in range(4):
        r = np.hypot(x, (y - z * s) / c)
        out |= r > lens["radius"]
        z = _profile(lens["top"], r)
    return np.where(out, np.nan, z * c - ((y - z * s) / c) * s + lens["lift"])


def shape_top(shape, frame, x, y):
    """A lens' or a ridge's heights (px) at map points (arrays), NaN off it"""
    mx, my = frame.to_model(x, y)
    if "lens" in shape:
        z = lens_top(shape["lens"], mx, my)
    else:
        ridge = shape["ridge"]
        xs = [p[0] for p in ridge["top"]]
        z = np.where((np.abs(my) <= ridge["half"]) & (mx >= min(xs)) & (mx <= max(xs)),
                     _profile(ridge["top"], mx), np.nan)
    return frame.base + (z + frame.grade * my) * frame.k


def _shapes(prop, name, frame):
    shapes = PLATFORM_PROPS.get(name, {})
    return shapes.get(str(frame.variant), shapes.get("0", []))


def prop_platforms(props, prop_types, h, cell):
    """The props' own strips (PLATFORM_PROPS) on the map: [(strip, prop's index)]"""
    out = []
    for n, prop in enumerate(props):
        name = prop_types[prop[0]]
        if name not in PLATFORM_PROPS:
            continue
        frame = Frame(prop, name, h, cell)
        for strip in _shapes(prop, name, frame):
            if "a" not in strip:
                continue
            platform = {
                "a": [round(float(v), 1) for v in frame.to_map(strip["a"])],
                "b": [round(float(v), 1) for v in frame.to_map(strip["b"])],
                "half": round(strip["half"] * frame.k, 1),
            }
            if "rims" in strip:
                platform["rims"] = [round(r * frame.k, 1) for r in strip["rims"]]
            for key in ("boost", "launch"):
                if key in strip:
                    platform[key] = strip[key]
            out.append((platform, n))
    return out


def prop_surfaces(props, prop_types, h, cell):
    """The props' lenses and ridges (PLATFORM_PROPS) sampled on a grid, the pieces of
    a type that touch on one (the highest of them at each point): [(surface, the
    props' indices, its lens' middle and reach (x, y, px) or None)]"""
    pieces = []
    for n, prop in enumerate(props):
        name = prop_types[prop[0]]
        if name not in PLATFORM_PROPS:
            continue
        frame = Frame(prop, name, h, cell)
        for shape in _shapes(prop, name, frame):
            if "a" in shape:
                continue
            if "lens" in shape:
                reach = shape["lens"]["radius"] * frame.k
            else:
                reach = math.hypot(shape["ridge"]["half"], max(
                    abs(p[0]) for p in shape["ridge"]["top"])) * frame.k
            pieces.append((n, name, frame, shape, reach))
    # (the pieces of a type whose middles are near: one surface)
    groups = []
    for piece in pieces:
        near = [g for g in groups if g[0][1] == piece[1] and "ridge" in piece[3] and any(
            math.hypot(q[2].x - piece[2].x, q[2].y - piece[2].y) < SURFACE_JOIN
            for q in g)]
        for g in near[1:]:
            near[0].extend(g)
            groups.remove(g)
        (near[0] if near else groups.append([]) or groups[-1]).append(piece)
    out = []
    for group in groups:
        x0 = math.floor(min(p[2].x - p[4] for p in group) / SURFACE_CELL) * SURFACE_CELL
        y0 = math.floor(min(p[2].y - p[4] for p in group) / SURFACE_CELL) * SURFACE_CELL
        cols = int(math.ceil((max(p[2].x + p[4] for p in group) - x0) / SURFACE_CELL)) + 1
        rows = int(math.ceil((max(p[2].y + p[4] for p in group) - y0) / SURFACE_CELL)) + 1
        gx, gy = np.meshgrid(x0 + np.arange(cols) * SURFACE_CELL,
                             y0 + np.arange(rows) * SURFACE_CELL)
        top = np.full(gx.shape, np.nan)
        for _, _, frame, shape, _ in group:
            top = np.fmax(top, shape_top(shape, frame, gx, gy))
        # (its grid cut to what it covers)
        there = ~np.isnan(top)
        jj, ii = np.nonzero(there.any(axis=1))[0], np.nonzero(there.any(axis=0))[0]
        top = top[jj[0]:jj[-1] + 1, ii[0]:ii[-1] + 1]
        surface = {
            "x": x0 + int(ii[0]) * SURFACE_CELL, "y": y0 + int(jj[0]) * SURFACE_CELL,
            "cell": SURFACE_CELL, "cols": int(top.shape[1]),
            "heights": [None if np.isnan(v) else round(float(v), 1)
                        for v in top.ravel()],
        }
        lens = next(((p[2].x, p[2].y, p[4]) for p in group if "lens" in p[3]), None)
        out.append((surface, [p[0] for p in group], lens))
    return out


def surface_at(surface, x, y):
    """A surface's height at (x, y) (between its grid's points), None off it
    (hub-platforms.ts surfaceAt)"""
    cols, heights, cell = surface["cols"], surface["heights"], surface["cell"]
    gx, gy = (x - surface["x"]) / cell, (y - surface["y"]) / cell
    i, j = int(math.floor(gx)), int(math.floor(gy))
    if i < 0 or j < 0 or i + 1 >= cols or (j + 1) * cols + i + 1 >= len(heights):
        return None
    a, b = heights[j * cols + i], heights[j * cols + i + 1]
    c, d = heights[(j + 1) * cols + i], heights[(j + 1) * cols + i + 1]
    if None in (a, b, c, d):
        return None
    fx, fy = gx - i, gy - j
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def _axis(platform):
    """A strip's unit axis (map), its length (px)"""
    dx, dy = platform["b"][0] - platform["a"][0], platform["b"][1] - platform["a"][1]
    length = math.hypot(dx, dy) or 1.0
    return dx / length, dy / length, length


def strip_at(platform, x, y, margin=0.0):
    """A strip's height at (x, y) if within it (its rims, `margin` px round it), else
    None"""
    ux, uy, length = _axis(platform)
    ox, oy = x - platform["a"][0], y - platform["a"][1]
    t, s = ox * ux + oy * uy, oy * ux - ox * uy
    rim = (platform.get("rims") or [0, 0])[0 if s < 0 else 1]
    if t < -margin or t > length + margin or abs(s) > platform["half"] + rim + margin:
        return None
    k = min(1.0, max(0.0, t / length))
    return platform["a"][2] + (platform["b"][2] - platform["a"][2]) * k


def place_ramp(ramp, h, attrs, cell, rng):
    """A jump of its own: [x, y, its turn (degrees)] at its place moved a little, its
    footprint off the roads and the water, on the evenest ground, as near as can be;
    its model's -y (its lip) toward its target"""
    (x0, y0), (tx, ty) = ramp["at"], ramp["toward"]
    best = None
    for dy in range(-RAMP_NUDGE, RAMP_NUDGE + 1, RAMP_NUDGE_STEP):
        for dx in range(-RAMP_NUDGE, RAMP_NUDGE + 1, RAMP_NUDGE_STEP):
            x, y = x0 + dx, y0 + dy
            d = math.hypot(tx - x, ty - y)
            ux, uy = (tx - x) / d, (ty - y) / d
            foot = [(x + ux * a - uy * c, y + uy * a + ux * c)
                    for a in np.arange(-RAMP_FOOT[0], RAMP_FOOT[1] + 1, 10.0)
                    for c in (-RAMP_FOOT[2], 0.0, RAMP_FOOT[2])]
            if any(_flag(attrs, cell, px, py) & (A_WATER | A_ROAD | A_BRIDGE | A_LAVA)
                   for px, py in foot):
                continue
            ground = np.array([height_at(h, cell, px, py) for px, py in foot])
            # (its ground: even across it, not falling away behind its foot)
            cost = math.hypot(dx, dy) + 4 * float(np.abs(
                ground.reshape(-1, 3) - ground.reshape(-1, 3)[:, 1:2]).max()) + \
                rng.uniform(0, 0.5)
            if best is None or cost < best[0]:
                best = (cost, x, y, ux, uy)
    if best is None:
        return None
    _, x, y, ux, uy = best
    return [int(x), int(y), int(round(math.degrees(math.atan2(ux, uy)))) % 360]


def ring_crossed(ring, a, b):
    """Is a kart's middle from `a` to `b` (x, y, z: px) through `ring` (x, y, z, its
    radius, its way in degrees: its plane square to it, crossed either way)"""
    ux, uy = math.cos(math.radians(ring[4])), math.sin(math.radians(ring[4]))
    sa = (a[0] - ring[0]) * ux + (a[1] - ring[1]) * uy
    sb = (b[0] - ring[0]) * ux + (b[1] - ring[1]) * uy
    if (sa < 0) == (sb < 0) or sa == sb:
        return False
    t = sa / (sa - sb)
    return math.dist([a[k] + (b[k] - a[k]) * t for k in range(3)],
                     ring[:3]) < ring[3]


def simulate(platform, h, attrs, cell, speed, floor=None, rings=(), passed=None):
    """A kart leaving a launching strip's lip at `speed` (px per tick), the engine's
    rules (racer.service.ts updateHeight: its launch, GRAVITY): where it lands (x, y),
    how far from the lip (px), its ticks in the air, the flags there. `floor`: what
    it lands on at (x, y) for a kart at the height z (decks.py lip_landing: the
    decks too), else the ground. `rings`: a jump's rings on its way (ring_crossed:
    each boosts it, hub-rings.ts), the index of each one it goes through appended to
    `passed`"""
    ux, uy, _ = _axis(platform)
    x, y, z = platform["b"]
    vz = float(platform["launch"])
    ticks = 0
    far = 0.0
    bonus, left, through = 1.0, 0, []
    while ticks < 2000:
        ticks += 1
        a = (x, y, z + RING_KART)
        fast = max(speed, min(speed, RING_TOP) * bonus)
        x, y = x + ux * fast, y + uy * fast
        far += fast
        vz -= GRAVITY
        z += vz
        if left:
            left -= 1
            bonus = bonus if left else 1.0
        for n, ring in enumerate(rings):
            if n not in through and ring_crossed(ring, a, (x, y, z + RING_KART)):
                through.append(n)
                bonus = max(bonus, 1.0 + RING_STEP * len(through))
                vz += RING_LIFT
                left = RING_TIME
        ground = height_at(h, cell, x, y) if floor is None else floor(x, y, z)
        if not _inside(h, cell, x, y, 0) or z <= ground:
            break
    if passed is not None:
        passed.extend(through)
    return x, y, far, ticks, _flag(attrs, cell, x, y)


def launch_corridors(platforms, h, attrs, cell):
    """Each launching strip's corridor: (its lip x, y, its way (unit), the farthest
    it reaches beyond the lip, the run-up's start before its run's foot (px back from
    the lip), its run's length, its half width)"""
    strips = [p for p in platforms if not is_surface(p)]
    out = []
    for platform in strips:
        if "launch" not in platform:
            continue
        ux, uy, length = _axis(platform)
        far = max(simulate(platform, h, attrs, cell, v)[2] for v in FLIGHT_SPEEDS)
        # (its run: the strips before it, end to end, back to the ground)
        back = length
        end = platform["a"]
        for _ in range(8):
            prev = next((p for p in strips if p is not platform and
                         math.hypot(p["b"][0] - end[0], p["b"][1] - end[1]) < 2), None)
            if prev is None:
                break
            back += _axis(prev)[2]
            end = prev["a"]
        out.append((platform["b"][0], platform["b"][1], (ux, uy), far + LAND_ROLL,
                    back + RUN_UP, back, platform["half"]))
    return out


def in_corridor(corridor, x, y):
    """Is (x, y) in a jump's corridor (beyond its lip, widening) or in its run-up"""
    bx, by, (ux, uy), far, back, run, half = corridor
    t, s = (x - bx) * ux + (y - by) * uy, abs((y - by) * ux - (x - bx) * uy)
    if 0 <= t <= far:
        return s <= half + LAND_HALF + LAND_SPREAD * t
    return -back <= t < -run and s <= half + LAND_HALF


def lens_rings(props, prop_types, h, cell):
    """The lenses' surroundings to keep clear: [(x, y, from, to: px from its middle)]"""
    out = []
    for prop in props:
        name = prop_types[prop[0]]
        for shape in PLATFORM_PROPS.get(name, {}).get("0", []):
            if "lens" in shape:
                reach = shape["lens"]["radius"] * prop[3] / 100 * HUB_PROP_SCALE
                out.append((prop[1], prop[2], reach, reach + SURFACE_CLEAR))
    return out


def lay_platforms(props, prop_types, h, attrs, cell, seed):
    """The island's platforms (see the module): `props` once every prop is where it
    stays, `h` the heights as exported (px), `attrs` the flags. Returns the props (the
    jumps of their own added; the rocks and debris under the low strips, in the
    jumps' corridors and round the lenses removed) and island.json's `platforms`"""
    rng = np.random.default_rng(seed)
    props = list(props)
    removed = np.zeros(len(props) + len(LAUNCH_RAMPS), bool)
    placed = []
    for ramp in LAUNCH_RAMPS:
        spot = place_ramp(ramp, h, attrs, cell, rng)
        if spot is None:
            print("platforms: no room for the jump at (%d, %d)" % ramp["at"])
            continue
        props.append([prop_types.index(LAUNCH_TYPE), spot[0], spot[1], 100, spot[2]])
        placed.append(spot)
    own = prop_platforms(props, prop_types, h, cell)
    surfaces = prop_surfaces(props, prop_types, h, cell)
    platforms = [p for p, _ in own] + [s for s, _, _ in surfaces]
    # The jumps' corridors, the lenses' surroundings, the low strips: nothing
    # removable left there
    corridors = launch_corridors(platforms, h, attrs, cell)
    rings = lens_rings(props, prop_types, h, cell)
    owners = {n for _, n in own} | {n for _, ns, _ in surfaces for n in ns}
    for n, prop in enumerate(props):
        name = prop_types[prop[0]]
        if n in owners or name in IGNORED or name not in REMOVABLE:
            continue
        x, y = prop[1], prop[2]
        ground = height_at(h, cell, x, y)
        removed[n] = any(in_corridor(c, x, y) for c in corridors) or \
            any(r0 < math.hypot(x - cx, y - cy) < r1 for cx, cy, r0, r1 in rings) or \
            any((z := strip_at(p, x, y, UNDER)) is not None and z - ground < LOW
                for p, _ in own)
    for platform in platforms:
        if "launch" in platform:
            speeds = (1.0, 2.0, 3.0, 4.0)
            flights = [simulate(platform, h, attrs, cell, v) for v in speeds]
            print("platforms: jump from (%d, %d): %s" % (
                platform["b"][0], platform["b"][1], ", ".join(
                    "%d px in %d ticks at %.0f px/tick" % (f[2], f[3], v)
                    for f, v in zip(flights, speeds))))
    print("platforms: %d strips and %d surfaces (%d points) on %d props, %d jumps "
          "placed (%s), %d props removed" % (
              len(own), len(surfaces), sum(len(s["heights"]) for s, _, _ in surfaces),
              len(owners), len(placed),
              ", ".join("(%d, %d) turned %d" % tuple(s) for s in placed),
              int(removed.sum())))
    return [p for p, r in zip(props, removed) if not r], platforms


def platform_faults(platforms, h, attrs, props, prop_types, cell):
    """The exported platforms' faults: [why]. A strip out of the island; an empty
    surface; a jump of LAUNCH_RAMPS missing; a jump landing in the water, on a road's
    bridge or out of the island at one of FLIGHT_SPEEDS, anything but the animals in
    its corridor or round a lens"""
    faults = []
    for platform in platforms:
        if is_surface(platform):
            if all(v is None for v in platform["heights"]):
                faults.append("an empty surface at (%d, %d)" % (platform["x"],
                                                                platform["y"]))
            continue
        for end in (platform["a"], platform["b"]):
            if not _inside(h, cell, end[0], end[1]):
                faults.append("a platform's end out of the island at (%d, %d)" %
                              tuple(end[:2]))
    launches = [p for p in platforms if "launch" in p]
    ramps = sum(prop_types[p[0]] == LAUNCH_TYPE for p in props) \
        if LAUNCH_TYPE in prop_types else 0
    if ramps != len(LAUNCH_RAMPS) or len(launches) < ramps:
        faults.append("%d jumps of their own, %d launching strips (%d wanted)" % (
            ramps, len(launches), len(LAUNCH_RAMPS)))
    for platform in launches:
        for v in FLIGHT_SPEEDS:
            x, y, reach, _, flag = simulate(platform, h, attrs, cell, v)
            if flag & (A_WATER | A_LAVA | A_BRIDGE) or not _inside(h, cell, x, y):
                faults.append("the jump from (%d, %d) at %.1f px/tick lands badly at "
                              "(%d, %d)" % (*platform["b"][:2], v, x, y))
    corridors = launch_corridors(platforms, h, attrs, cell)
    rings = lens_rings(props, prop_types, h, cell)
    for prop in props:
        name = prop_types[prop[0]]
        if name in IGNORED or name in PLATFORM_PROPS:
            continue
        x, y = prop[1], prop[2]
        if any(in_corridor(c, x, y) for c in corridors):
            faults.append("a %s in a jump's corridor at (%d, %d)" % (name, x, y))
        elif name in REMOVABLE and any(r0 < math.hypot(x - cx, y - cy) < r1
                                       for cx, cy, r0, r1 in rings):
            faults.append("a %s round a lens at (%d, %d)" % (name, x, y))
    return faults
