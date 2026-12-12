"""
The props the kart drives onto (engine: hub-platforms.ts): a prop's top is a ground of
its own over the island's (the relief is a height field, one height per point), as a
tunnel's floor is one under it. A platform is a straight strip from `a` to `b` (map
px), its height at both ends (px), half its driven width, a rim along each side or
none: island.json's `platforms`, read by the engine as one more ground, chosen by the
kart's height (hub-tunnels.ts TunnelTerrain).

- A prop's platforms are described with its model, in its frame (PLATFORM_PROPS, model
  units: the same numbers as hub-platforms.ts PLATFORM_PROPS, which the models draw;
  hub-platforms.spec.ts compares them): by type and variant (0: every variant). Each
  prop of such a type gets its strips, turned, scaled, leaning with its road if it is
  sloped (SLOPED: its grade and lift in its hue, as island.ts SLOPED_PROPS).
- The types in RAMPED get a ramp at each loose end of their run of strips (an end no
  other strip carries on, off the ground): a straight ramp from that end to the
  ground beside it (lay_ramp: the shortest and gentlest that reaches the slope, clear
  of the prop's own rock, of the roads' headroom, of anything built; the plants under
  it removed; turning RAMP_ANGLES off the run's axis, more (RAMP_WIDE_ANGLES) for a
  run that would have no ramp at all), cut in pieces of RAMP_PIECE px drawn by the engine (`draw`, their
  sides' depth `skirt` down to the ground where it is near). An end with no way down
  stays open: the kart drops off it.
- A strip with a `launch` is a jump: its flight simulated with the engine's rules at
  every speed from FLIGHT_SPEEDS (simulate), the corridor from its lip to its farthest
  landing and LAND_ROLL px beyond cleared of everything but the animals (and the run-up
  before its foot); nothing built may stand there, no water (platform_faults).
- Anything removable under a low strip (a rock through a gangway) is removed too.

island1_map.py's export calls lay_platforms last of the props (after the animals: every
other prop stays where it was; `np.random.default_rng(SEED + 2900)` only turns the
ramps' ties); check_island.py checks the exported strips with platform_faults.
"""

import json
import math

import numpy as np

from boost_pads import height_at
from mountain_roads import (CLEARED, LIFT_ZERO, SLOPE_CODES, SLOPE_SPAN,
                            SLOPE_ZERO)

#: The props driven onto: by type and variant (its hue; "0": every variant), their
#: strips in the model's frame (model units; rims: left and right of a -> b; boost: a
#: speed factor and its time, ms; launch: the vertical speed leaving b, px per tick).
#: The same as hub-platforms.ts PLATFORM_PROPS (hub-platforms.spec.ts reads this JSON).
PLATFORM_PROPS = json.loads("""
{
  "alienship": {
    "0": [
      {"a": [56, 74, -4], "b": [56, -36, 32], "half": 13, "rims": [2.5, 2.5],
       "boost": [1.5, 2500]},
      {"a": [56, -36, 32], "b": [56, -92, 58], "half": 13, "rims": [2.5, 2.5],
       "boost": [1.5, 4000], "launch": 1}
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
    "1": [{"a": [3, -12, 30], "b": [3, 12, 30], "half": 16, "rims": [2.5, 2.5]}],
    "9": [{"a": [3, -12, 30], "b": [3, 12, 30], "half": 16, "rims": [2.5, 2.5]}]
  }
}
""")
#: The sloped types' hue span (island.ts SLOPED_PROPS)
SLOPED = {"cliffgallery": SLOPE_SPAN}
#: The types whose runs of strips get ramps at their loose ends
RAMPED = ("cliffgallery",)
#: Their own rock a ramp may not cross: by type and variant, boxes in the model's
#: frame (x0, y0, x1, y1: a vault's rock going up behind its ledge, a head's)
BODIES = {"cliffgallery": {1: [(-50, -12, -15.5, 12)], 9: [(-50, -12, -15.5, 12)],
                           4: [(-50, -10, -15.5, 10)], 16: [(-50, -10, -15.5, 10)]}}
#: The props drawn this much bigger than their model (island.ts HUB_PROP_SCALE)
HUB_PROP_SCALE = 1.5
#: The engine's rules (hub-platforms.ts PLATFORM_STEP, PLATFORM_HEADROOM; racer.ts)
STEP = 6.0
HEADROOM = 14.0
GRAVITY = 0.022

#: A ramp (px): half its width, its pieces' length, its start this far back into the
#: platform it leaves, its length's range and step, its heading's (degrees off the
#: platform's axis, to either side), its steepest grade
RAMP_HALF = 20.0
RAMP_PIECE = 32.0
RAMP_BACK = 6.0
RAMP_LENGTHS = (56, 320, 8)
RAMP_ANGLES = (10, 46, 5)
#: A run left with no ramp at all: one tried again turning this much (its end's rim
#: crossed over a few px)
RAMP_WIDE_ANGLES = (50, 81, 5)
#: Two ends this near are the same run's (px)
RUN_REACH = 260.0
RAMP_GRADE = 0.42
#: The ground at most this far over it along the way (px), over its last RAMP_FOOT px
RAMP_SUNK = 3.0
RAMP_FOOT = 44.0
RAMP_FOOT_SUNK = 14.0
#: The ground at its foot no steeper than this along its way (read RAMP_PROBE px each
#: way: no ramp ending against a cliff)
RAMP_FOOT_SLOPE = 0.9
RAMP_PROBE = 16.0
#: A px of ramp standing clear of the ground (a slab in the air, off the roads) costs
#: this many px of length
RAMP_AIR_COST = 1.5
#: Over a road: this far over it at least (px: the karts pass under)
RAMP_OVER_ROAD = 22.0
#: Its sides drawn down to the ground where it is this near (px), this far into it;
#: else a slab this thick
SKIRT_MAX = 20.0
SKIRT_IN = 3.0
SLAB = 5.0
#: The engine's style of a drawn ramp (hub-platforms.ts PLATFORM_STYLES)
RAMP_STYLE = 1
#: Props this near a ramp or a low strip count as under it (px)
UNDER = 10.0
#: A strip this far over the ground at most has the removable props under it removed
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
           "penguin")
#: The props a jump's corridor or a ramp may take the place of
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
        """A map point in the model's frame (x, y)"""
        ox, oy = (x - self.x) / self.k, -(y - self.y) / self.k
        return ox * self.cos + oy * self.sin, -ox * self.sin + oy * self.cos


def prop_platforms(props, prop_types, h, cell):
    """The props' own strips (PLATFORM_PROPS) on the map: [(platform, prop's index)]"""
    out = []
    for n, prop in enumerate(props):
        name = prop_types[prop[0]]
        strips = PLATFORM_PROPS.get(name)
        if not strips:
            continue
        frame = Frame(prop, name, h, cell)
        for strip in strips.get(str(frame.variant), strips.get("0", [])):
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


def loose_ends(platforms, h, cell):
    """The strips' ends no other strip carries on, off the ground: [(strip's index, x,
    y, height, the way out of it (unit))]"""
    out = []
    for n, platform in enumerate(platforms):
        ux, uy, _ = _axis(platform)
        for end, way in ((platform["a"], -1), (platform["b"], 1)):
            px, py = end[0] + way * ux * 3, end[1] + way * uy * 3
            on = any(k != n and (z := strip_at(other, px, py)) is not None and
                     abs(z - end[2]) < STEP + 2 for k, other in enumerate(platforms))
            if not on and end[2] - height_at(h, cell, end[0], end[1]) > STEP:
                out.append((n, end[0], end[1], end[2], (way * ux, way * uy)))
    return out


def lay_ramp(end, h, attrs, cell, bodies, props, prop_types, removed, rng,
             angles=RAMP_ANGLES):
    """The ramp from a loose end (x, y, height, the way out) to the ground beside it:
    the cheapest straight one (short, gentle) whose line stays over the ground down to
    its foot, clear of the roads' headroom, of the prop's own rock (`bodies`: [(Frame,
    boxes)]) and of anything built. Returns its pieces (platforms, drawn) and the
    props under it (indices, removable), or None"""
    ex, ey, top, (ox, oy) = end
    pxy = np.array([(p[1], p[2]) for p in props], float).reshape(-1, 2)
    best = None
    for side in (1, -1):
        for angle in range(*angles):
            a = math.radians(angle)
            dx = math.cos(a) * ox - side * math.sin(a) * oy
            dy = math.cos(a) * oy + side * math.sin(a) * ox
            mx, my = -dy, dx
            for length in range(*RAMP_LENGTHS):
                fx, fy = ex + dx * length, ey + dy * length
                if not _inside(h, cell, fx, fy):
                    break
                foot = height_at(h, cell, fx, fy)
                grade = (foot - top) / length
                if abs(grade) > RAMP_GRADE:
                    continue
                if _flag(attrs, cell, fx, fy) & (A_WATER | A_LAVA | A_BRIDGE | A_ROAD):
                    continue
                slope = (height_at(h, cell, fx + dx * RAMP_PROBE, fy + dy * RAMP_PROBE) -
                         height_at(h, cell, fx - dx * RAMP_PROBE, fy - dy * RAMP_PROBE)
                         ) / (2 * RAMP_PROBE)
                if abs(slope) > RAMP_FOOT_SLOPE:
                    continue
                cost = length * (1 + 2 * abs(grade)) + 0.2 * angle + rng.uniform(0, 0.5)
                if best is not None and cost >= best[0]:
                    continue
                ok = True
                for q in np.arange(0.0, length + 0.1, 6.0):
                    line = top + grade * q
                    for c in (-RAMP_HALF, 0.0, RAMP_HALF):
                        x, y = ex + dx * q + mx * c, ey + dy * q + my * c
                        gap = line - height_at(h, cell, x, y)
                        flag = _flag(attrs, cell, x, y)
                        if c == 0.0 and gap > SKIRT_MAX and not flag & A_ROAD:
                            cost += 6.0 * RAMP_AIR_COST
                        if gap < -(RAMP_FOOT_SUNK if q > length - RAMP_FOOT else RAMP_SUNK):
                            ok = False
                        elif flag & (A_WATER | A_LAVA | A_BRIDGE):
                            ok = False
                        elif flag & A_ROAD and gap < RAMP_OVER_ROAD:
                            ok = False
                        elif q >= 10 and any(
                                x0 <= m[0] <= x1 and y0 <= m[1] <= y1
                                for frame, boxes in bodies
                                for m in [frame.to_model(x, y)]
                                for x0, y0, x1, y1 in boxes):
                            ok = False
                        if not ok:
                            break
                    if not ok:
                        break
                if not ok or (best is not None and cost >= best[0]):
                    continue
                # (what stands under it: plants removed, anything else in the way)
                under = []
                if len(pxy):
                    t = (pxy[:, 0] - ex) * dx + (pxy[:, 1] - ey) * dy
                    s = (pxy[:, 0] - ex) * mx + (pxy[:, 1] - ey) * my
                    hit = np.nonzero((t > 8) & (t < length + UNDER) &
                                     (np.abs(s) < RAMP_HALF + UNDER) & ~removed)[0]
                    for i in hit:
                        name = prop_types[props[i][0]]
                        if name in IGNORED or name in RAMPED:
                            continue
                        if name not in REMOVABLE:
                            ok = False
                            break
                        under.append(int(i))
                if ok:
                    best = (cost, dx, dy, length, grade, under)
    if best is None:
        return None
    _, dx, dy, length, grade, under = best
    mx, my = -dy, dx

    def skirt(q):
        gap = max(top + grade * q - height_at(h, cell, ex + dx * q + mx * c,
                                              ey + dy * q + my * c)
                  for c in (-RAMP_HALF, 0.0, RAMP_HALF))
        return round(max(gap, 0.0) + SKIRT_IN, 1) if gap <= SKIRT_MAX else SLAB

    cuts = np.linspace(-RAMP_BACK, length,
                       int(math.ceil((length + RAMP_BACK) / RAMP_PIECE)) + 1)
    pieces = []
    for q0, q1 in zip(cuts[:-1], cuts[1:]):
        pieces.append({
            "a": [round(ex + dx * q0, 1), round(ey + dy * q0, 1),
                  round(top + grade * q0, 1)],
            "b": [round(ex + dx * q1, 1), round(ey + dy * q1, 1),
                  round(top + grade * q1, 1)],
            "half": RAMP_HALF, "draw": RAMP_STYLE,
            "skirt": [skirt(max(q0, 0.0)), skirt(q1)],
        })
    return pieces, under


def simulate(platform, h, attrs, cell, speed):
    """A kart leaving a launching strip's lip at `speed` (px per tick), the engine's
    rules (racer.service.ts updateHeight: its launch, GRAVITY): where it lands (x, y),
    how far from the lip (px), its ticks in the air, the flags there"""
    ux, uy, _ = _axis(platform)
    x, y, z = platform["b"]
    vz = float(platform["launch"])
    ticks = 0
    while ticks < 2000:
        ticks += 1
        x, y = x + ux * speed, y + uy * speed
        vz -= GRAVITY
        z += vz
        if not _inside(h, cell, x, y, 0) or z <= height_at(h, cell, x, y):
            break
    return x, y, speed * ticks, ticks, _flag(attrs, cell, x, y)


def launch_corridors(platforms, h, attrs, cell):
    """Each launching strip's corridor: (its lip x, y, its way (unit), the farthest
    it reaches beyond the lip, the run-up's start before its run's foot (px back from
    the lip))"""
    out = []
    for platform in platforms:
        if "launch" not in platform:
            continue
        ux, uy, length = _axis(platform)
        far = max(simulate(platform, h, attrs, cell, v)[2] for v in FLIGHT_SPEEDS)
        # (its run: the strips before it, end to end, back to the ground)
        back = length
        end = platform["a"]
        for _ in range(8):
            prev = next((p for p in platforms if p is not platform and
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


def lay_platforms(props, prop_types, h, attrs, cell, seed):
    """The island's platforms (see the module): `props` once every prop is where it
    stays, `h` the heights as exported (px), `attrs` the flags. Returns the props (the
    plants and debris under the ramps, the low strips and the jumps' corridors
    removed) and island.json's `platforms`"""
    rng = np.random.default_rng(seed)
    own = prop_platforms(props, prop_types, h, cell)
    platforms = [p for p, _ in own]
    removed = np.zeros(len(props), bool)
    # The ramps at the loose ends of the ramped types' runs
    ramped = [k for k, (_, n) in enumerate(own) if prop_types[props[n][0]] in RAMPED]
    bodies = []
    for n, prop in enumerate(props):
        name = prop_types[prop[0]]
        if name in BODIES:
            frame = Frame(prop, name, h, cell)
            if frame.variant in BODIES[name]:
                bodies.append((frame, BODIES[name][frame.variant]))
    run = [platforms[k] for k in ramped]
    ramps, open_ends = [], []
    for angles in (RAMP_ANGLES, RAMP_WIDE_ANGLES):
        ends = open_ends if open_ends else loose_ends(run, h, cell)
        open_ends = []
        for end in ends:
            _, x, y, z, way = end
            # (the wider turn: only for a run with no ramp yet)
            if angles is RAMP_WIDE_ANGLES and any(
                    math.hypot(r[0]["a"][0] - x, r[0]["a"][1] - y) < RUN_REACH
                    for r in ramps):
                open_ends.append(end)
                continue
            near = [b for b in bodies if math.hypot(b[0].x - x, b[0].y - y) < 500]
            found = lay_ramp((x, y, z, way), h, attrs, cell, near, props, prop_types,
                             removed, rng, angles)
            if found is None:
                open_ends.append(end)
                continue
            pieces, under = found
            removed[under] = True
            ramps.append(pieces)
    loose = len(open_ends)
    for pieces in ramps:
        platforms += pieces
    # The jumps' corridors, the low strips: nothing removable left there
    corridors = launch_corridors(platforms, h, attrs, cell)
    owners = {n for _, n in own}
    for n, prop in enumerate(props):
        name = prop_types[prop[0]]
        if removed[n] or n in owners or name in IGNORED or name not in REMOVABLE:
            continue
        x, y = prop[1], prop[2]
        if any(in_corridor(c, x, y) for c in corridors):
            removed[n] = True
            continue
        ground = height_at(h, cell, x, y)
        if any((z := strip_at(p, x, y, UNDER)) is not None and z - ground < LOW
               for p in platforms):
            removed[n] = True
    for platform in platforms:
        if "launch" in platform:
            flights = [simulate(platform, h, attrs, cell, v) for v in (1.0, 2.0, 3.0, 4.0)]
            print("platforms: jump from (%d, %d): %s" % (
                platform["b"][0], platform["b"][1], ", ".join(
                    "%d px in %d ticks at %.0f px/tick" % (f[2], f[3], v)
                    for f, v in zip(flights, (1.0, 2.0, 3.0, 4.0)))))
    print("platforms: %d strips on %d props, %d ramps (%d pieces; %s), %d loose ends "
          "left open, %d props removed" % (
              len(own), len(owners), len(ramps), sum(len(r) for r in ramps),
              ", ".join("(%d, %d) to (%d, %d)" % (*r[0]["a"][:2], *r[-1]["b"][:2])
                        for r in ramps), loose, int(removed.sum())))
    return [p for p, r in zip(props, removed) if not r], platforms


def platform_faults(platforms, h, attrs, props, prop_types, cell):
    """The exported platforms' faults: [why]. A strip out of the island; a drawn ramp
    too steep, its foot off the ground; a jump landing in the water, on a road's
    bridge or out of the island at one of FLIGHT_SPEEDS, anything but the animals in
    its corridor"""
    faults = []
    for platform in platforms:
        for end in (platform["a"], platform["b"]):
            if not _inside(h, cell, end[0], end[1]):
                faults.append("a platform's end out of the island at (%d, %d)" %
                              tuple(end[:2]))
        ux, uy, length = _axis(platform)
        if "draw" in platform:
            grade = abs(platform["b"][2] - platform["a"][2]) / length
            if grade > RAMP_GRADE + 0.02:
                faults.append("a ramp's grade %.2f at (%d, %d)" % (
                    grade, *platform["a"][:2]))
            bx, by, bz = platform["b"]
            last = not any(p is not platform and "draw" in p and
                           math.hypot(p["a"][0] - bx, p["a"][1] - by) < 2
                           for p in platforms)
            if last and abs(bz - height_at(h, cell, bx, by)) > 2:
                faults.append("a ramp's foot %.1f px off the ground at (%d, %d)" % (
                    bz - height_at(h, cell, bx, by), bx, by))
    for platform in platforms:
        if "launch" not in platform:
            continue
        for v in FLIGHT_SPEEDS:
            x, y, reach, _, flag = simulate(platform, h, attrs, cell, v)
            if flag & (A_WATER | A_LAVA | A_BRIDGE) or not _inside(h, cell, x, y):
                faults.append("the jump from (%d, %d) at %.1f px/tick lands badly at "
                              "(%d, %d)" % (*platform["b"][:2], v, x, y))
    corridors = launch_corridors(platforms, h, attrs, cell)
    owners = set(PLATFORM_PROPS)
    for prop in props:
        name = prop_types[prop[0]]
        if name in IGNORED or name in owners:
            continue
        if any(in_corridor(c, prop[1], prop[2]) for c in corridors):
            faults.append("a %s in a jump's corridor at (%d, %d)" % (
                name, prop[1], prop[2]))
    return faults
