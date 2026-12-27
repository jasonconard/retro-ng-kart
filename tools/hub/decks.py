"""
The decks (engine: hub-platforms.ts' deck floors, hub-decks.ts' drawing): a roadway of
its own along any curved line, climbing or going down, over the void, the water or dry
ground at any height (a viaduct on trestles, a stone bridge on arches, hairpins on
stilts). The relief is a height field, one height per point, a point every 16 px: a
deck is one more ground over it, as a platform (platforms.py), chosen by the kart's
height; two decks may lie one over the other (or a deck over a road).

A deck is described here (DECKS), off line:

- `line`: its centre line's control points (x, y, px), each inner one rounded by an arc
  of its `radius` (a hairpin: two right angles and their radius, a half circle);
- `profile`: its long section, (distance along it px, height px) (a negative distance:
  from its end; "ground": the ground's height at that end of the line, GROUND_LIFT px
  over it: an abutment without a step), straight between them, eased over EASE px or
  its own `ease` (no break of slope: a kart does not take off where the grade changes);
- `half`: half its driven width (px); `bank`: its cross slope, (distance, tan) (the
  left of its way raised when positive: a right-hand bend's), 0 at its ends;
- `style`: "trestle" (a deck of planks, wooden guard rails, tall cross-braced trestle
  bents down to the real ground under each leg), "iron" (the same, its bents and rails
  of riveted iron), "stone" (slabs, parapets, piers and arches) or "suspended" (a rope
  bridge: planks hung from two cables between a portal at each end, rope hand rails;
  no pier between its portals) or "helix" (a spiral ramp of steel, its floors one over
  the other: see below);
- `sag`: a suspended deck's droop at mid-span (px under its profile: a parabola, 0 at
  its two ends; the kart rolls on it);
- `span`: its piers this far apart at most (px; SPAN if not given);
- `bare`: the stretches without a pier, (from, to) px along it (no MAX_SPAN over
  them): over what a bent would stand through (a helix's lower floors under the
  deck joining its top end);
- `poison`: its piers' feet may stand in the lava (the toxic lab's walkways over its
  poison, their legs in it: toxic_lab.py);
- `open`: the stretches without a guard rail, (from, to, side: "left", "right" of its
  way, or "both"); railed everywhere else (the kart falls off an open side onto what
  lies under it);
- its two ends are abutments: on the ground there, at its height (or on another deck's
  end: the same point, the same height, the same way);
- `lip`: "start" or "end", that end of it left in the air: a jump's lip, the kart
  flying off it with the vertical speed its grade gives it (no level DECK_END beyond
  it: the engine's take-off, racer.service.ts updateHeight); its profile's last grade
  kept to the very end (not eased away); `land`: the deck its flight must reach at
  full speed (else a deck's lane or dry ground; lip_faults); `rings`: the glowing
  rings over its flight, (distance from the lip px across the map, radius px, colour
  "#rrggbb"), each centred on the flight at RING_SPEED as boosted by the rings before
  it (lay_rings: platforms.py simulate, ring_crossed; the engine's boost through one:
  hub-rings.ts);
- `catch`: "start" or "end", that end in the air too: a jump's reception (another
  deck's lip lands on it at full speed, checked);
- `belts`: its conveyor belts, (from px, to px along it, "left" or "right": the lane
  fast first, phase s): over each stretch two lanes side by side, each half its
  width, one running its way (the kart carried faster, BELT_FAST), the other against
  it (its top speed BELT_SLOW), the two swapping every BELT_CYCLE s, the swap told
  BELT_NOTICE s before (the engine: hub-lanes.ts, on the race's clock or the island's;
  the phase: the clock's seconds at the first swap's start). None within
  BELT_LIP_KEEP px of a lip (its ramp), BELT_MIN px long at least.

A helix (`style` "helix") has no `line` but a `helix`: {"centre": (x, y), "radius":
its centre line's (px), "from": its start's angle (degrees, 0: east, 90: south on
the map), "turns", "way": 1 (its angle growing: clockwise seen from above) or -1}; its
`profile` and `half` as any deck's, its `bank` toward its centre by default
(HELIX_BANK). None of its piers stands under its roadway: at each of HELIX_STATIONS
angles round it a straight column COLUMN_GAP px beyond its outer rim and one as far
inside its inner rim, from the ground up to its highest floor there (island.json's
`piers`: the station on its highest floor, its height, the left then right column's
foot; a station whose column would stand on a road, the lava or deep water turned
round by up to COLUMN_TURN degrees, the nearest first), and a mast at its centre (island.json's `mast`: x, y, its top, the ground
there, its side). Its columns stop a kart as a bent's legs do (hub-platforms.ts); no
MAX_SPAN for it; its floors DECK_CLEAR px apart at least (its own crossing check).
A suspended deck's piers are its two portals (`portals`): at each end, two posts
PORTAL_OUT px beyond its rims, their tops PORTAL px over the deck (`piers`' format: its
end, the posts' top, its left then right post's foot on the ground); they stop a kart
on the ground (hub-platforms.ts: a pier's leg, higher than any kart there).

lay_decks samples each on the island as exported (a point every STEP px: x, y, height),
stands its piers on the ground under them (a bent every SPAN px at most where the deck
is PIER_MIN px over it: each foot at its own ground; moved along the line off the roads
and the deep water, out of the shallow water when it can; none through a deck under
it), removes the plants and rocks under it that would stand through it, and returns
island.json's `decks`:

    {"id", "style", "half", "rim", "line": [[x, y, z], ...], "bank": [tan, ...] (if
     any), "rails": [[from point, to point, sides (1: left, 2: right, 3: both)], ...],
     "lip", "land", "catch", "bare" (if any: as described), "mast" (a helix's),
     "rings" (a lip's: [[x, y, z (its centre: px), radius, way (degrees, atan2(dy,
     dx): the lip's), colour], ...]),
     "belts" (if any: [{"from": point, "to": point, "first": 1 (the left of its way
     fast first) or 2 (the right), "cycle", "notice", "phase" (s), "fast", "slow"}]),
     "piers": [[x, y, top, left foot x, y, z, right foot x, y, z], ...],
     "ground": [[left, right], ...] (a stone deck's: the ground under its two edges
     at each point, px)}

deck_faults (check_island.py) checks an exported island's decks: their ends level with
the ground (END_STEP px), with the deck they join or with the floor of the tunnel whose
mouth they reach (island.json's `tunnels`; the ground through them not checked within
MOUTH_NEAR px of it: the portal), their grade (MAX_GRADE), their
radius (the inner edge's: MIN_INNER px), the ground never through them, their piers
standing on the ground, none in deep water nor on a road nor through another deck, no
span over MAX_SPAN, the room under them where a road passes (ROAD_CLEAR) and between
two decks one over the other (DECK_CLEAR), nothing standing through them, no pier
drawn in another deck's gauge (`gauge_faults`: its roadway up to GAUGE px over it, a
bent's braces across it read as an obstacle); a helix's
columns never under its roadway; a lip's flight (lip_faults: platforms.py simulate at
every speed: at full speed, LIP_FULL, on its `land` or a deck's lane or dry ground,
through its rings or missing them all; at every speed from the slowest reaching its
`land` without them up to full speed, on its `land` through those it meets too, never
beyond it; at every other speed somewhere a kart is fished out of, the lava, the
water or the ground, never on a rail nor off the island).

The provisional way to them is staked out (WAYS: a stake with a pennant every WAY_STEP
px on the plateau's grass, from the west ramp's top to the viaduct and on to the
lacets' head; no road, no relief touched).

Its random numbers: `np.random.default_rng(seed)` (the island's SEED + 3100: the
piers' places' ties, the stakes' scale and turn).

`python tools/hub/decks.py --selftest` lays test decks (a helix and its way off, a
helix too tight, a lip over a lava pool and its reception) on a made-up island and
checks what deck_faults says of them.

`python tools/hub/decks.py [island dir] [--views DIR]` checks an exported island's
decks and draws them (etape3-dessus.png: the decks on the relief, their piers;
etape3-profil.png: each deck's long section over the ground under it).
"""

import json
import math
import os
import sys

import numpy as np

from boost_pads import height_at

#: A deck's points: this far apart along it (px)
STEP = 16.0
#: Its guard rails' width beyond its driven half (px: a wall for the kart)
RIM = 8.0
#: Its profile's breaks of slope eased over this (px along it); a "ground" height: this
#: much over the ground (px)
EASE = 120.0
GROUND_LIFT = 0.2
#: The trestle bents and the piers: one every SPAN px at most where the deck is
#: PIER_MIN px over the ground, moved PIER_SLIDE px along it at most (every 8 px); no
#: stretch over the void longer than MAX_SPAN px without one
SPAN = 96.0
PIER_MIN = 10.0
PIER_SLIDE = 32.0
MAX_SPAN = 150.0
#: The styles on leaning bents (the others: upright piers)
BENTS = ("trestle", "iron", "mine")
#: The spiral ramps (see the module): their columns' stations round them, a column's
#: side (px), its gap to the rim (px); the mast's side, its top over the highest floor
#: (px); their bank toward the centre (tan), eased in over HELIX_BANK_IN px from each
#: end (hub-decks.ts and hub-platforms.ts DECK_PIER: the same sizes)
HELIX = ("helix", "minehelix")
HELIX_STATIONS = 12
COLUMN = 8.0
COLUMN_GAP = 3.0
MAST = 24.0
MAST_CAP = 30.0
HELIX_BANK = 0.05
HELIX_BANK_IN = 160.0
COLUMN_TURN = (0.0, -5.0, 5.0, -10.0, 10.0, -15.0, 15.0)
#: A lip's flight: the full speeds at which it must reach its landing (px per tick:
#: 100cc's and 150cc's, README "Scale"; 200cc's, the fastest driver's (driver.service.ts
#: (200 + 3.2 x 6) / 80: 2.74) and an AI's pulled on 10 % more behind the player
#: (ai/top-class.ts STRETCH_MAX: 3.0)); the engine's rule (racer.ts MAX_RISE)
LIP_FULL = (1.4, 1.6, 2.74, 3.02)
MAX_RISE = 0.6
#: A lip's rings centred on its flight at this speed (px per tick: between LIP_FULL's)
RING_SPEED = 1.5
#: The conveyor belts (`belts`, see the module): a lane's swap every BELT_CYCLE s,
#: told BELT_NOTICE s before; the fast lane's speed factor (a soft boost pad's), the
#: slow one's top speed factor; kept BELT_LIP_KEEP px off a lip (its ramp: the jump's
#: speed its own), BELT_MIN px long at least
BELT_CYCLE = 6.0
BELT_NOTICE = 1.0
BELT_FAST = 1.25
BELT_SLOW = 0.7
BELT_LIP_KEEP = 240.0
BELT_MIN = 120.0
#: The styles hung from cables: no pier between their portals (no MAX_SPAN), a portal at
#: each end: its two posts PORTAL_OUT px beyond the rims, their tops PORTAL px over the
#: deck (hub-decks.ts: the same)
SUSPENDED = ("suspended",)
PORTAL_OUT = 5.0
PORTAL = 34.0
#: A trestle bent's legs: this far inside the deck's edge at its top, leaning out by
#: BATTER px per px down; a stone pier's sides: this far inside, upright
LEG_INSET = 8.0
BATTER = 0.1
#: ...a foot that may not stand where it falls: moved this far along the bent (px, out
#: of the deck's axis when positive), the nearest first
FOOT_MOVES = (0.0, -16.0, 16.0, -32.0, 32.0, -48.0, 48.0)
#: The engine's rules (hub-platforms.ts PLATFORM_STEP, PLATFORM_HEADROOM, DECK_END)
DECK_END = 6.0
PLATFORM_STEP = 6.0
HEADROOM = 14.0
#: The checks: an end's step onto the ground or another deck (px), the steepest grade,
#: the inner edge's smallest radius (px), the ground through the deck (px), a pier's
#: foot off the ground (px), the room under a deck over a road and over another deck
END_STEP = 2.0
MAX_GRADE = 0.16
MIN_INNER = 40.0
THROUGH = 1.5
FOOT_OFF = 2.0
ROAD_CLEAR = 40.0
DECK_CLEAR = 40.0
#: A deck's gauge over its roadway (px): no pier of another deck drawn in it
GAUGE = DECK_CLEAR
#: ...a deck's points this near a tunnel's mouth (px) not checked for the ground
#: through it (the portal's rock: the tunnel narrower than the deck)
MOUTH_NEAR = 20.0
#: The props under a deck: removed (the removable ones) within its edge + UNDER px
#: where it is less than TALL px over the ground, and round its piers' feet (FOOT px)
UNDER = 10.0
TALL = 150.0
#: px: under a deck this high over the ground, the low things may stand: the hedges, the
#: parked cars (city_life.py CARS)
LOW_CLEAR = 18.0
PARKED = (64, 128, 256)
FOOT = 22.0
#: The props that count for nothing under a deck (low, soft, the animals, the water's)
IGNORED = ("grass", "flowers", "pebbles", "deadwood", "fern", "bones", "reeds",
           "lilypads", "glowreed", "birds", "butterflies", "fish", "crabs", "wisps",
           "squirrel", "monkey", "crocodile", "scorpion", "reindeer", "fox", "owl",
           "frog", "flamingo", "turtle", "lizard", "ibex", "hare", "parrot", "bat",
           "penguin", "yak", "wolf", "eagle", "macaque", "waterfall", "foam", "mist",
           "plungefall", "rapids",
           # (a tunnel's portals and sections: a deck ends at its mouth, Lava Works' 3)
           "tunnel", "tunnelsection",
           # (la halle de l'usine de robots : son toit et ses ponts roulants au-dessus
           # du tablier, son portique de scan dessus ; ses pièces posées en sachant
           # où il passe, robot_factory.py)
           "usineprop",
           # (le bunker du Labo Toxique : son plafond au-dessus des passerelles, son
           # portique laser sur l'une d'elles ; ses pièces posées en sachant où elles
           # passent, toxic_lab.py)
           "laboprop",
           # (la Mine de cristaux : les dalles du plafond de la caverne au-dessus des
           # tabliers ; ses lanternes, grues et stalagmites posées hors du tracé,
           # crystal_mine.py)
           "mineprop")
#: The island's flags (island1_map.py A_*; bits 2..3: the shallows' level, 0: deep)
A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 0x10, 0x20, 0x40, 0x80
A_WADE = 0x0c

#: Gorge rouage (gorge.py; docs/nuit/gorge-rouage/releve.md: the plan's vertices 18 to
#: 27 and 15 to 16, fitted to the relief as laid): the lacets down from the east
#: plateau's rim to the low terrace, two hairpins on trestles over the tributary and
#: the fall under the hairpin; the north-east viaduct over the east arm's head
DECKS = [
    {"id": "gorge-lacets", "style": "trestle", "half": 52.0,
     "line": [(20675, 17150), (20672, 17466, 124), (20148, 17486, 113),
              (20148, 17712, 113), (20690, 17736, 130), (20692, 18094)],
     "profile": [(0, "ground"), (8, "ground"), (48, 271.6), (96, 271.6), (-48, 50.5),
                 (-8, "ground"), (-1, "ground")],
     "bank": [(0, 0.0), (160, 0.0), (240, 0.04), (400, 0.04), (480, 0.0), (700, 0.0),
              (780, -0.05), (1100, -0.05), (1180, 0.0), (1420, 0.0), (1500, 0.04),
              (1640, 0.04), (1720, 0.0)],
     # (the future shortcut's two ends: no rail there, the kart may fall)
     "open": [(482, 578, "left"), (1144, 1240, "left")]},
    # (level over the east arm's head, 160 px over its torrent: in stone, the second
    # style, to be looked at before the stone bridge of the next step)
    {"id": "gorge-viaduc-ne", "style": "stone", "half": 52.0,
     "line": [(20190, 16960), (20600, 16960)],
     "profile": [(0, "ground"), (8, "ground"), (40, 270.9), (300, 272.9),
                 (330, 272.6), (-8, "ground"), (-1, "ground")], "ease": 40.0},
    # Step 4 (gorge_track.py: the track's pieces on the ground end where these begin).
    # The stone bridge over the river on the low terrace, its arches low over the
    # water (28 px); the north-west viaduct over the west arm's head, iron and wood
    {"id": "gorge-pont", "style": "stone", "half": 52.0, "span": 60.0,
     "line": [(19680, 18327), (19430, 18327)],
     "profile": [(0, "ground"), (8, "ground"), (40, 50.6), (-40, 50.6), (-8, "ground"),
                 (-1, "ground")], "ease": 40.0},
    {"id": "gorge-viaduc-no", "style": "iron", "half": 52.0, "span": 72.0,
     "line": [(19440, 17001), (19680, 17001)],
     "profile": [(0, "ground"), (8, "ground"), (-8, "ground"), (-1, "ground")],
     "ease": 40.0},
    # Step 6: the shortcut across the lacets' first hairpin, from the upper lacet's
    # open stretch straight down to the lower one's, over the tributary: three planks'
    # length of narrow deck (40 px wide, the track 104), no rail anywhere, as wide as
    # drawn (`rim` 0). The lacets are 143 px apart there, edge to edge, and 85 px one
    # over the other (the plan's 23 % was for a wall of 160 px, from centre line to
    # centre line): a chute, driven down slowly or flown over at speed (GRADES)
    {"id": "gorge-raccourci", "style": "trestle", "half": 20.0, "rim": 0.0,
     "line": [(20392, 17526.6), (20392, 17673.9)],
     "profile": [(0, "deck"), (6, "deck"), (-6, "deck"), (-1, "deck")], "ease": 36.0,
     "open": [(0, 99999, "both")]},
    # The rope bridge of the north mountain (no part of Gorge rouage): from the Tour de
    # guet des Cimes' levelled shoulder (alpine_north.py), where its trail ends, west
    # over the hollow the trail climbs out of (57 px under the deck at most) to the
    # spur facing the snowed massif; 298 px, 496 -> 479 px, its droop 6 px. The trail
    # never passes under it (40 px off at least)
    {"id": "cimes-passerelle", "style": "suspended", "half": 20.0, "rim": 6.0,
     "line": [(20614, 3812), (20340, 3694)],
     "profile": [(0, "ground"), (-1, "ground")], "ease": 24.0, "sag": 6.0},
]


def island_decks():
    """The island's decks: DECKS, then Lava Works' (lava_track.py DECK_SPECS: its
    fixed line's, in the lap's order; imported here, lava_track importing this
    module)"""
    from lava_track import DECK_SPECS
    return DECKS + DECK_SPECS


#: The decks steeper than MAX_GRADE: their own steepest grade (the shortcut's chute)
GRADES = {"gorge-raccourci": 0.75}

#: The provisional way to the track, staked out on the plateau's grass (no road, no
#: relief touched): from the west ramp's top east to the track's cornice (until the
#: wall of step 5 is the way up). A stake with its pennant (fords.py's mark: `gardenprop`, variant 16) every
#: WAY_STEP px, WAY_SIDE px to the right of the way; their scale
# (step 7: none left. The ramp is gone, the way up is the track's own: its wall, its
# lacets)
WAYS = []
WAY_TYPE, WAY_VARIANT = "gardenprop", 16
WAY_STEP = 56.0
WAY_SIDE = 58.0
WAY_SCALE = (92, 108)


def _flag(attrs, cell, x, y):
    j = min(attrs.shape[0] - 1, max(0, int(round(y / cell))))
    i = min(attrs.shape[1] - 1, max(0, int(round(x / cell))))
    return int(attrs[j, i])


def centre_line(control, step=STEP):
    """A control polygon's line, its inner corners rounded by their radius: its points
    every `step` px (STEP) or a little less (the ends kept), [(x, y)]"""
    pts = [np.array(p[:2], float) for p in control]
    dense = [pts[0]]
    for k in range(1, len(pts) - 1):
        radius = float(control[k][2]) if len(control[k]) > 2 else 0.0
        d1 = pts[k] - pts[k - 1]
        d2 = pts[k + 1] - pts[k]
        d1, d2 = d1 / np.linalg.norm(d1), d2 / np.linalg.norm(d2)
        turn = math.atan2(d1[0] * d2[1] - d1[1] * d2[0], float(d1 @ d2))
        if radius <= 0 or abs(turn) < 1e-3:
            dense.append(pts[k])
            continue
        t = radius * math.tan(abs(turn) / 2)
        side = 1.0 if turn > 0 else -1.0
        centre = pts[k] - d1 * t + side * radius * np.array([-d1[1], d1[0]])
        a0 = math.atan2(*(pts[k] - d1 * t - centre)[::-1])
        for a in np.linspace(0, turn, max(2, int(abs(turn) * radius))):
            dense.append(centre + radius * np.array([math.cos(a0 + a),
                                                     math.sin(a0 + a)]))
    dense.append(pts[-1])
    dense = np.array(dense)
    seg = np.hypot(*np.diff(dense, axis=0).T)
    if (seg <= 0).any():
        keep = np.r_[True, seg > 0]
        dense, seg = dense[keep], seg[seg > 0]
    at = np.r_[0, np.cumsum(seg)]
    n = max(1, int(math.ceil(at[-1] / step)))
    s = np.linspace(0, at[-1], n + 1)
    return np.stack([np.interp(s, at, dense[:, 0]), np.interp(s, at, dense[:, 1])], 1)


def helix_line(helix):
    """A helix's centre line (`helix`: see the module): its points every STEP px or a
    little less, [(x, y)]"""
    cx, cy = helix["centre"]
    radius = float(helix["radius"])
    turn = 2 * math.pi * float(helix["turns"]) * helix.get("way", 1)
    n = max(1, int(math.ceil(abs(turn) * radius / STEP)))
    a = math.radians(helix.get("from", 0.0)) + np.linspace(0, turn, n + 1)
    return np.stack([cx + radius * np.cos(a), cy + radius * np.sin(a)], 1)


def line_of(deck):
    """A deck's centre line as described: [(x, y)] every STEP px (its own `step`: la
    Station orbitale's, its loops bent from it) or a little less"""
    return helix_line(deck["helix"]) if "helix" in deck else \
        centre_line(deck["line"], deck.get("step", STEP))


def _along(xy):
    return np.r_[0, np.cumsum(np.hypot(*np.diff(xy, axis=0).T))]


def _eased(points, s, ease=EASE, lip=None):
    """A list of (distance, value) (a negative distance: from the end) read at `s`,
    straight between them, its breaks eased over `ease` px (the ends kept; a `lip`
    end, "start" or "end", keeps its grade to the very end: not eased level)"""
    length = s[-1]
    nodes = sorted(((d if d >= 0 else length + d), v) for d, v in points)
    fine = np.arange(0, length + 1, 1.0)
    raw = np.interp(fine, [d for d, _ in nodes], [v for _, v in nodes])
    # (a lip: its first or last two nodes' grade carried on to the end and beyond)
    grade = {}
    if lip == "start" and len(nodes) > 1:
        (d0, v0), (d1, v1) = nodes[0], nodes[1]
        grade["start"] = (v1 - v0) / ((d1 - d0) or 1.0)
        raw = np.where(fine < d0, v0 + grade["start"] * (fine - d0), raw)
    if lip == "end" and len(nodes) > 1:
        (d0, v0), (d1, v1) = nodes[-2], nodes[-1]
        grade["end"] = (v1 - v0) / ((d1 - d0) or 1.0)
        raw = np.where(fine > d1, v1 + grade["end"] * (fine - d1), raw)
    w = int(ease / 2)
    if w > 0:
        head = raw[0] - grade.get("start", 0.0) * np.arange(w, 0, -1)
        tail = raw[-1] + grade.get("end", 0.0) * np.arange(1, w + 1)
        pad = np.r_[head, raw, tail]
        raw = np.convolve(pad, np.ones(2 * w + 1) / (2 * w + 1), "valid")
    return np.interp(s, fine, raw)


def sample(deck, h, cell, laid=()):
    """A deck's points: x, y, z (px), its bank (tan) at each, the distance along
    (`h`: the island's heights, for its profile's "ground" heights; `laid`: the decks
    laid before it, for its "deck" heights: the deck's it ends on, at that end)"""
    xy = line_of(deck)
    s = _along(xy)
    ends = [height_at(h, cell, *xy[0]) + GROUND_LIFT,
            height_at(h, cell, *xy[-1]) + GROUND_LIFT]
    on = [next((at[0] for at in (deck_at(d, *xy[k]) for d in laid) if at is not None),
               ends[n]) for n, k in enumerate((0, -1))]
    named = {"ground": ends, "deck": on}
    profile = [(d, named[v][0 if 0 <= d < s[-1] / 2 else 1] if isinstance(v, str)
                else v) for d, v in deck["profile"]]
    z = _eased(profile, s, deck.get("ease", EASE), deck.get("lip"))
    # (the eased ends: exactly the ground's, the deck's)
    for k, d in ((0, 0), (-1, -1)):
        for dist, v in deck["profile"]:
            if dist == d and isinstance(v, str):
                z[k] = named[v][k]
    # (a suspended deck's droop: a parabola, none at its ends)
    if deck.get("sag"):
        u = s / s[-1]
        z = z - deck["sag"] * (4 * u * (1 - u)) ** 2
    bank = _eased(deck.get("bank", helix_bank(deck)), s, 0)
    return xy, z, bank, s


def helix_bank(deck):
    """A deck's default bank: none; a helix's, toward its centre (its outer side
    raised: its left for a way of 1, its normal pointing out), eased in from its ends"""
    if "helix" not in deck:
        return [(0, 0.0)]
    tan = HELIX_BANK * deck["helix"].get("way", 1)
    return [(0, 0.0), (HELIX_BANK_IN, tan), (-HELIX_BANK_IN, tan), (-1, 0.0)]


def _frame(xy):
    """Each point's unit tangent and its left normal (seen from above, y down: the
    left of its way)"""
    d = np.gradient(xy, axis=0)
    d /= np.hypot(d[:, 0], d[:, 1])[:, None]
    return d, np.stack([d[:, 1], -d[:, 0]], 1)


def radius_at(xy):
    """The line's radius at each inner point (px; inf: straight)"""
    a, b, c = xy[:-2], xy[1:-1], xy[2:]
    cross = (b[:, 0] - a[:, 0]) * (c[:, 1] - b[:, 1]) - (b[:, 1] - a[:, 1]) * \
        (c[:, 0] - b[:, 0])
    la, lb, lc = (np.hypot(*(b - a).T), np.hypot(*(c - b).T), np.hypot(*(c - a).T))
    with np.errstate(divide="ignore"):
        return np.where(np.abs(cross) < 1e-9, np.inf, la * lb * lc / (2 * np.abs(cross)))


def deck_at(deck, x, y):
    """An exported deck's height at (x, y), its offset across (px, its left positive) and
    the point's index, if within its edge and rims; else None (hub-platforms.ts
    onDeck: each segment's ground between the mitres at its two points, the ends
    square)"""
    line = np.asarray(deck["line"], float)
    a, b = line[:-1], line[1:]
    tangent, _ = _frame(line[:, :2])
    d = b[:, :2] - a[:, :2]
    length = np.hypot(d[:, 0], d[:, 1])
    start = (x - a[:, 0]) * tangent[:-1, 0] + (y - a[:, 1]) * tangent[:-1, 1]
    end = (b[:, 0] - x) * tangent[1:, 0] + (b[:, 1] - y) * tangent[1:, 1]
    edge = np.full(len(a), -1e-6)
    low, high = edge.copy(), edge.copy()
    low[0] = -1e-6 if deck.get("lip") == "start" else -DECK_END
    high[-1] = -1e-6 if deck.get("lip") == "end" else -DECK_END
    off = ((x - a[:, 0]) * d[:, 1] - (y - a[:, 1]) * d[:, 0]) / length
    inside = (start >= low) & (end >= high)
    if not inside.any():
        return None
    k = int(np.argmin(np.where(inside, np.abs(off), np.inf)))
    if abs(off[k]) > deck["half"] + deck.get("rim", RIM):
        return None
    t = min(1.0, max(0.0, start[k] / ((start[k] + end[k]) or 1.0)))
    bank = deck.get("bank")
    tilt = 0.0 if not bank else bank[k] + (bank[k + 1] - bank[k]) * t
    return deck_height(line[:, 2], k, t) + tilt * off[k], float(off[k]), k


def floors_at(deck, x, y):
    """An exported deck's heights at (x, y), one for each of its floors there (a
    helix's, one over the other; deck_at: the first only), within its edge and rims"""
    line = np.asarray(deck["line"], float)
    a, b = line[:-1], line[1:]
    tangent, _ = _frame(line[:, :2])
    d = b[:, :2] - a[:, :2]
    length = np.hypot(d[:, 0], d[:, 1])
    start = (x - a[:, 0]) * tangent[:-1, 0] + (y - a[:, 1]) * tangent[:-1, 1]
    end = (b[:, 0] - x) * tangent[1:, 0] + (b[:, 1] - y) * tangent[1:, 1]
    off = ((x - a[:, 0]) * d[:, 1] - (y - a[:, 1]) * d[:, 0]) / length
    inside = (start >= -DECK_END) & (end >= -DECK_END) & \
        (np.abs(off) <= deck["half"] + deck.get("rim", RIM))
    out = []
    for run in np.split(np.flatnonzero(inside),
                        np.flatnonzero(np.diff(np.flatnonzero(inside)) > 1) + 1):
        if len(run):
            k = int(run[np.argmin(np.abs(off[run]))])
            t = min(1.0, max(0.0, start[k] / ((start[k] + end[k]) or 1.0)))
            out.append(deck_height(line[:, 2], k, t))
    return out


def deck_height(z, k, t):
    """A deck's height on its axis, a share t of the way from its point k to the next:
    a smooth curve through its points (hub-platforms.ts deckHeight: the same)"""
    z0, z1 = z[k], z[k + 1]
    m0 = (z1 - z[k - 1]) / 2 if k > 0 else z1 - z0
    m1 = (z[k + 2] - z0) / 2 if k + 2 < len(z) else z1 - z0
    t2, t3 = t * t, t * t * t
    return (2 * t3 - 3 * t2 + 1) * z0 + (t3 - 2 * t2 + t) * m0 + \
        (-2 * t3 + 3 * t2) * z1 + (t3 - t2) * m1


def _across(xy, normal, half, n=5):
    """Points across the deck at each of its points: (points, n, 2)"""
    offs = np.linspace(-half, half, n)
    return xy[:, None, :] + normal[:, None, :] * offs[None, :, None]


def ground_under(xy, half, h, cell):
    """The ground under the deck at each point: its highest and lowest across it, on
    its axis (px)"""
    _, normal = _frame(xy)
    across = _across(xy, normal, half)
    g = np.array([[height_at(h, cell, p[0], p[1]) for p in row] for row in across])
    return g.max(axis=1), g.min(axis=1), g[:, across.shape[1] // 2]


def _foot_cost(x, y, ground, top, attrs, cell, lower, poison=False):
    """What a pier's foot at (x, y) costs: 1000 where it may not stand (a road, deep
    water, lava (but a deck's `poison`: the toxic lab's walkways, their legs in it),
    through a deck under it), 6 in the shallow water, else 0"""
    flag = _flag(attrs, cell, x, y)
    if poison:
        flag &= ~A_LAVA
    if flag & (A_ROAD | A_BRIDGE | A_LAVA) or (flag & A_WATER and not flag & A_WADE) \
            or top - ground < 4:
        return 1000.0
    if any((under := deck_at(d, x, y)) is not None and under[0] < top - PLATFORM_STEP
           for d in lower):
        return 1000.0
    return 6.0 if flag & A_WATER else 0.0


def _feet(deck, p, normal, top, h, attrs, cell, lower):
    """A pier's two feet at the point p: (x, y, ground) left and right of its way, and
    what they cost. A trestle's legs lean out as they go down (BATTER); a foot that
    would stand in the water or on a road is moved along the bent (FOOT_MOVES px: its
    leg leaning otherwise) to the nearest ground where it may stand"""
    feet = []
    total = 0.0
    for side in (1.0, -1.0):
        reach = deck["half"] - LEG_INSET
        for _ in range(4):
            q = p + normal * side * reach
            g = height_at(h, cell, q[0], q[1])
            if deck["style"] not in BENTS:
                break
            reach = deck["half"] - LEG_INSET + BATTER * max(0.0, top - g)
        best = None
        for move in FOOT_MOVES if deck["style"] in BENTS else (0.0,):
            q = p + normal * side * (reach + move)
            g = height_at(h, cell, q[0], q[1])
            cost = _foot_cost(q[0], q[1], g, top, attrs, cell, lower,
                              deck.get("poison", False)) + abs(move) / 16
            if best is None or cost < best[0]:
                best = (cost, q, g)
        total += best[0]
        feet.append((float(best[1][0]), float(best[1][1]), float(best[2])))
    return feet, total


def _piers(deck, xy, z, s, h, attrs, cell, lower, rng):
    """The deck's piers: a bent every SPAN px or less over the stretches PIER_MIN px
    over the ground, each at the best place near (off the roads and the deep water,
    not through a deck under it (`lower`: the decks laid before), out of the shallow
    water if it can): [[x, y, top, lx, ly, lz, rx, ry, rz]]"""
    _, normal = _frame(xy)
    high, _, _ = ground_under(xy, deck["half"], h, cell)
    over = z - high >= PIER_MIN
    for a, b in deck.get("bare", []):
        a, b = (v if v >= 0 else s[-1] + v for v in (a, b))
        over &= ~((s >= a) & (s <= b))
    piers = []
    k = 0
    while k < len(s):
        if not over[k]:
            k += 1
            continue
        end = k
        while end + 1 < len(s) and over[end + 1]:
            end += 1
        # (the stretch over the void: s[k]..s[end], its bents evenly spaced)
        span = s[end] - s[k] + 2 * STEP
        n = max(1, int(math.ceil(span / deck.get("span", SPAN))) - 1)
        for m in range(n):
            want = s[k] - STEP + span * (m + 1) / (n + 1)
            best = None
            for slide in np.arange(-PIER_SLIDE, PIER_SLIDE + 1, 8.0):
                at = min(max(want + slide, s[k]), s[end])
                p = np.array([np.interp(at, s, xy[:, 0]), np.interp(at, s, xy[:, 1])])
                i = int(np.argmin(np.abs(s - at)))
                top = float(np.interp(at, s, z))
                feet, cost = _feet(deck, p, normal[i], top, h, attrs, cell, lower)
                cost += abs(slide) / 16 + rng.uniform(0, 0.2)
                if best is None or cost < best[0]:
                    best = (cost, p, top, feet)
            _, p, top, feet = best
            piers.append([round(float(v), 1) for v in (p[0], p[1], top, *feet[0],
                                                       *feet[1])])
        k = end + 1
    return piers


def _portals(deck, xy, z, h, cell):
    """A suspended deck's two portals, as its piers: at each end, its two posts
    PORTAL_OUT px beyond its rims on the ground there, their tops PORTAL px over the
    deck: [[x, y, top, lx, ly, lz, rx, ry, rz]]"""
    _, normal = _frame(xy)
    out = []
    reach = deck["half"] + deck.get("rim", RIM) + PORTAL_OUT
    for k in (0, len(xy) - 1):
        feet = []
        for side in (1.0, -1.0):
            q = xy[k] + normal[k] * side * reach
            feet += [q[0], q[1], height_at(h, cell, q[0], q[1])]
        out.append([round(float(v), 1) for v in (xy[k][0], xy[k][1], z[k] + PORTAL,
                                                  *feet)])
    return out


def _wet_or_road(attrs, cell, x, y):
    """Is (x, y) on a road, a bridge, the lava or in deep water"""
    flag = _flag(attrs, cell, x, y)
    return bool(flag & (A_ROAD | A_BRIDGE | A_LAVA) or
                (flag & A_WATER and not flag & A_WADE))


def _columns(deck, xy, z, h, attrs, cell):
    """A helix's columns, as its piers: at each of HELIX_STATIONS angles round its
    centre, one COLUMN_GAP px beyond its outer rim and one as far inside its inner
    rim, straight, from the ground up to its highest floor at that angle: [[x, y (the
    station on that floor), top, left foot x, y, z, right foot x, y, z]]; and its mast
    at the centre: [x, y, top, ground, side]"""
    helix = deck["helix"]
    cx, cy = helix["centre"]
    radius = float(helix["radius"])
    reach = deck["half"] + deck.get("rim", RIM) + COLUMN_GAP + COLUMN / 2
    _, normal = _frame(xy)
    # (each point's angle, unwrapped along the way)
    angle = np.unwrap(np.arctan2(xy[:, 1] - cy, xy[:, 0] - cx))
    rising = angle[-1] > angle[0]
    piers = []
    for m in range(HELIX_STATIONS):
        # (half a step off its ends' angle: no column where a kart drives on or off;
        # turned off a road, the lava, the deep water)
        for turn_by in COLUMN_TURN:
            a = math.radians(helix.get("from", 0.0) + turn_by) + \
                2 * math.pi * (m + 0.5) / HELIX_STATIONS
            u = np.array([math.cos(a), math.sin(a)])
            if not any(_wet_or_road(attrs, cell, cx + u[0] * r, cy + u[1] * r)
                       for r in (radius + reach, radius - reach)):
                break
        # (its passes: every turn's point at that angle, the highest kept)
        best = None
        lo, hi = (angle[0], angle[-1]) if rising else (angle[-1], angle[0])
        k0 = math.ceil((lo - a) / (2 * math.pi) - 1e-9)
        k1 = math.floor((hi - a) / (2 * math.pi) + 1e-9)
        for turn in range(k0, k1 + 1):
            at = a + 2 * math.pi * turn
            order = angle if rising else -angle
            i = float(np.interp(at if rising else -at, order, np.arange(len(angle))))
            k = min(len(xy) - 2, int(i))
            t = i - k
            top = float(z[k] + (z[k + 1] - z[k]) * t)
            if best is None or top > best[0]:
                best = (top, xy[k] + (xy[k + 1] - xy[k]) * t, normal[k])
        top, p, n = best
        u = np.array([math.cos(a), math.sin(a)])
        outer = np.array([cx, cy]) + u * (radius + reach)
        inner = np.array([cx, cy]) + u * (radius - reach)
        # (left, right of its way: its left normal points out or in)
        feet = (outer, inner) if float(n @ u) > 0 else (inner, outer)
        row = [p[0], p[1], top]
        for q in feet:
            row += [q[0], q[1], height_at(h, cell, q[0], q[1])]
        piers.append([round(float(v), 1) for v in row])
    mast = [round(float(v), 1) for v in (cx, cy, float(z.max()) + MAST_CAP,
                                          height_at(h, cell, cx, cy), MAST)]
    return piers, mast


def _edges_ground(xy, wide, h, cell):
    """The ground under a deck's two edges at each point: [[left of its way, right]]
    (px). A stone deck's (hub-decks.ts): where a kart cannot drive under it (less
    than HEADROOM px between the ground and its roadway) its side is drawn as a wall
    down to the ground, elsewhere its soffit is drawn over the kart: what is seen is
    what stops"""
    _, normal = _frame(xy)
    return [[round(float(height_at(h, cell, *(p + n * wide * side))), 1)
             for side in (1, -1)] for p, n in zip(xy, normal)]


#: A stone deck's lanterns on its parapets (hub-decks.ts LANTERN_EVERY: the same
#: points): at its second and its last but one points, and between them every
#: LANTERN_EVERY segments or so; their light on the island's glow map (an amber
#: splash each: sRGB, strength before the exposure, spread in cells; the box's
#: margin, cells)
LANTERN_EVERY = 6
LANTERN_TINT = (255, 184, 92)
LANTERN_POWER = 0.55
LANTERN_SPREAD = 1.7
LANTERN_PAD = 6


def lantern_points(segments):
    """The points of a deck of `segments` segments that carry a lantern on each
    parapet (hub-decks.ts lanternPoints: the same)"""
    if segments < 4:
        return []
    n = max(1, int(math.ceil((segments - 2) / LANTERN_EVERY)))
    return sorted({int(math.floor(1 + i * (segments - 2) / n + 0.5))
                   for i in range(n + 1)})


def lantern_spots(decks=None):
    """The stone decks' lanterns' places (map px), from their control lines alone (no
    relief needed: the glow map is made before the decks are laid)"""
    out = []
    for deck in DECKS if decks is None else decks:
        if deck["style"] != "stone":
            continue
        xy = line_of(deck)
        _, normal = _frame(xy)
        off = deck["half"] + deck.get("rim", RIM) / 2
        for k in lantern_points(len(xy) - 1):
            for side in (1, -1):
                out.append(tuple(float(v) for v in xy[k] + normal[k] * off * side))
    return out


def _rails(deck, s):
    """The deck's railed stretches: [[from point, to point, sides]] (1: the left of
    its way, 2: the right, 3: both), the open ones left out"""
    sides = np.full(len(s) - 1, 3)
    mid = (s[:-1] + s[1:]) / 2
    for a, b, side in deck.get("open", []):
        a = a if a >= 0 else s[-1] + a
        b = b if b >= 0 else s[-1] + b
        bits = {"left": 1, "right": 2, "both": 3}[side]
        sides[(mid >= a) & (mid <= b)] &= ~bits
    out = []
    k = 0
    while k < len(sides):
        end = k
        while end + 1 < len(sides) and sides[end + 1] == sides[k]:
            end += 1
        if sides[k]:
            out.append([k, end + 1, int(sides[k])])
        k = end + 1
    return out


def footprint(deck, margin=0.0, step=8.0):
    """Points over an exported deck's width (its edge + margin): (x, y, the deck's
    height there, its point's index)"""
    line = np.asarray(deck["line"], float)
    xy = line[:, :2]
    _, normal = _frame(xy)
    reach = deck["half"] + margin
    out = []
    for k in range(len(xy)):
        for off in np.arange(-reach, reach + 0.1, step):
            out.append((xy[k, 0] + normal[k, 0] * off, xy[k, 1] + normal[k, 1] * off,
                        line[k, 2], k))
    return out


def lay_decks(props, prop_types, h, attrs, cell, seed, decks=None):
    """The island's decks (see the module): `props` once every prop is where it stays,
    `h` the heights as exported (px), `attrs` the flags. Returns the props (those
    standing through a deck or at a pier's foot removed) and island.json's `decks`"""
    rng = np.random.default_rng(seed)
    out = []
    for deck in island_decks() if decks is None else decks:
        xy, z, bank, s = sample(deck, h, cell, out)
        laid = {"id": deck["id"], "style": deck["style"], "half": deck["half"],
                "rim": deck.get("rim", RIM),
                "line": [[round(float(x), 1), round(float(y), 1), round(float(v), 1)]
                         for (x, y), v in zip(xy, z)]}
        if np.abs(bank).max() > 0:
            laid["bank"] = [round(float(b), 3) for b in bank]
        laid["rails"] = _rails(deck, s)
        for key in ("lip", "land", "catch", "bare", "poison", "apart", "river"):
            if key in deck:
                laid[key] = deck[key]
        if deck.get("rings"):
            laid["rings"] = lay_rings(laid, deck["rings"], h, attrs, cell)
        if deck.get("belts"):
            laid["belts"] = lay_belts(deck["belts"], s)
        if deck["style"] in SUSPENDED:
            laid["piers"] = _portals(deck, xy, z, h, cell)
        elif deck["style"] in HELIX:
            laid["piers"], laid["mast"] = _columns(deck, xy, z, h, attrs, cell)
        else:
            laid["piers"] = _piers(deck, xy, z, s, h, attrs, cell, out, rng)
        if deck["style"] == "stone":
            laid["ground"] = _edges_ground(xy, deck["half"] + laid["rim"], h, cell)
        out.append(laid)
        grade = np.abs(np.diff(z) / np.diff(s))
        radius = radius_at(xy)
        print("decks: %s (%s), %d px, %d points, %.0f -> %.0f px, grade %.1f %% at "
              "most, radius %d px at least, %d piers (%d feet in shallow water), up "
              "to %d px over the ground" % (
                  deck["id"], deck["style"], s[-1], len(s), z[0], z[-1],
                  100 * grade.max(), min(99999, radius.min()) if len(radius) else 0,
                  len(laid["piers"]),
                  sum(bool(_flag(attrs, cell, p[k], p[k + 1]) & A_WATER)
                      for p in laid["piers"] for k in (3, 6)),
                  max((p[2] - min(p[5], p[8]) for p in laid["piers"]), default=0)))
    removed = np.zeros(len(props), bool)
    for n, prop in enumerate(props):
        name = prop_types[prop[0]]
        if name in IGNORED:
            continue
        x, y = prop[1], prop[2]
        for deck in out:
            box = np.asarray(deck["line"])[:, :2]
            if x < box[:, 0].min() - 80 or x > box[:, 0].max() + 80 or \
                    y < box[:, 1].min() - 80 or y > box[:, 1].max() + 80:
                continue
            at = _near(deck, x, y, UNDER)
            if (at is not None and at - height_at(h, cell, x, y) < TALL) or any(
                    math.hypot(x - p[k], y - p[k + 1]) < FOOT
                    for p in deck["piers"] for k in (3, 6)) or (
                    "mast" in deck and math.hypot(x - deck["mast"][0],
                                                  y - deck["mast"][1]) < FOOT):
                removed[n] = True
    print("decks: %d decks, %d props removed under them" % (len(out),
                                                           int(removed.sum())))
    return [p for p, r in zip(props, removed) if not r] + \
        way_marks(prop_types, h, attrs, cell, out, rng), out


def way_marks(prop_types, h, attrs, cell, decks, rng):
    """The provisional ways' stakes (WAYS): [type, x, y, scale, turn, variant], on dry
    even ground off the roads and the decks; the way itself checked (told when a
    stretch of it is not driven: water, a step)"""
    if decks is None or WAY_TYPE not in prop_types:
        return []
    kind = prop_types.index(WAY_TYPE)
    marks = []
    for way in WAYS:
        xy = centre_line([(x, y, 120) for x, y in way])
        s = _along(xy)
        _, normal = _frame(xy)
        ground = np.array([height_at(h, cell, x, y) for x, y in xy])
        wet = [bool(_flag(attrs, cell, x, y) & (A_WATER | A_LAVA)) for x, y in xy]
        if any(wet) or np.abs(np.diff(ground)).max() > 0.5 * STEP:
            print("decks: the way from (%d, %d) is not driven all along (a step of "
                  "%.1f px)" % (*way[0], np.abs(np.diff(ground)).max()))
        for at in np.arange(WAY_STEP / 2, s[-1], WAY_STEP):
            k = int(np.argmin(np.abs(s - at)))
            # (the right of its way: the normal is its left)
            x, y = xy[k] - normal[k] * WAY_SIDE
            around = [height_at(h, cell, x + dx, y + dy)
                      for dx in (-12, 0, 12) for dy in (-12, 0, 12)]
            if _flag(attrs, cell, x, y) & (A_WATER | A_ROAD | A_BRIDGE | A_LAVA) or \
                    max(around) - min(around) > 8 or \
                    any(_near(d, x, y, 12.0) is not None for d in decks):
                continue
            turn = math.degrees(math.atan2(normal[k][0], normal[k][1]))
            marks.append([kind, int(round(x)), int(round(y)),
                          int(rng.integers(WAY_SCALE[0], WAY_SCALE[1] + 1)),
                          int(round(turn + rng.uniform(-12, 12))) % 360, WAY_VARIANT])
    print("decks: %d stakes along the provisional ways (%d px)" % (
        len(marks), sum(_along(centre_line([(x, y, 120) for x, y in w]))[-1]
                        for w in WAYS)))
    return marks


def _near(deck, x, y, margin):
    """The deck's height near (x, y): within its rims + margin px, else None"""
    wide = dict(deck, half=deck["half"] + margin)
    at = deck_at(wide, x, y)
    return None if at is None else at[0]


def _joined(decks, deck, end):
    """Another deck's end at this deck's end (the same point): (its height, its way
    there (unit, out of it)) or None"""
    for other in decks:
        if other is deck:
            continue
        line = other["line"]
        for k, nxt in ((0, 1), (len(line) - 1, len(line) - 2)):
            if math.hypot(line[k][0] - end[0], line[k][1] - end[1]) < 1.0:
                d = np.array(line[k][:2]) - np.array(line[nxt][:2])
                return line[k][2], d / np.linalg.norm(d)
    return None


def _pier_frame(deck, pier):
    """What a pier draws (hub-decks.ts), as points (x, y, z) over its face: a bent's
    or a stone pier's frame between its two legs, from their feet up to its cap
    (PLATFORM_STEP px under its deck's roadway: the cap itself under it); a helix's
    columns and a suspended deck's portal posts straight up from their feet"""
    top = pier[2]
    feet = [np.array(pier[3:6], float), np.array(pier[6:9], float)]
    if deck["style"] in HELIX + SUSPENDED:
        tops = [np.array([f[0], f[1], top]) for f in feet]
        across = (0.0, 1.0)
    else:
        # (its legs' tops: LEG_INSET px inside the deck's edges, on its way's normal)
        line = np.asarray(deck["line"], float)
        k = int(np.argmin(np.hypot(line[:, 0] - pier[0], line[:, 1] - pier[1])))
        _, normal = _frame(line[:, :2])
        reach = deck["half"] - LEG_INSET
        centre = np.array(pier[:2], float)
        tops = []
        for f in feet:
            side = 1.0 if float((f[:2] - centre) @ normal[k]) >= 0 else -1.0
            tops.append(np.r_[centre + normal[k] * side * reach, top])
        across = np.linspace(0, 1, 9)
    out = []
    for v in np.linspace(0, 1, 8):
        a = feet[0] + (tops[0] - feet[0]) * v
        b = feet[1] + (tops[1] - feet[1]) * v
        for u in across:
            p = a + (b - a) * u
            if p[2] <= top - PLATFORM_STEP:
                out.append(p)
    return out


def gauge_faults(decks):
    """The piers drawn through another deck's gauge (its roadway and rims across, up to
    GAUGE px over it): [why]. A frame across a roadway reads as an obstacle even
    when a kart drives through it (the player's word: Lava Works' landing, its last
    bent straddling the spiral's lower floors)"""
    faults = []
    boxes = []
    for other in decks:
        line = np.asarray(other["line"], float)
        wide = other["half"] + other.get("rim", RIM)
        boxes.append((line[:, 0].min() - wide, line[:, 1].min() - wide,
                      line[:, 0].max() + wide, line[:, 1].max() + wide))
    for deck in decks:
        for pier in deck["piers"]:
            frame = _pier_frame(deck, pier)
            for other, (x0, y0, x1, y1) in zip(decks, boxes):
                if other is deck:
                    continue
                hit = None
                for x, y, z in frame:
                    if not (x0 <= x <= x1 and y0 <= y <= y1):
                        continue
                    over = [z - f for f in floors_at(other, x, y) if f < z < f + GAUGE]
                    if over:
                        hit = (x, y, over[0])
                        break
                if hit:
                    faults.append("%s: a pier drawn across %s's roadway at (%d, %d), "
                                  "%d px over it" % (deck["id"], other["id"], *hit))
    return faults


def _on_strip(platforms, x, y):
    """The heights of island.json's strips (`platforms` with `a`, `b`) under (x, y):
    their driven band only (a deck's end on a strip in the air: le hangar du Vaisseau
    alien, alien_mothership.py)"""
    out = []
    for p in platforms:
        if "a" not in p:
            continue
        a, b = np.asarray(p["a"], float), np.asarray(p["b"], float)
        d = b[:2] - a[:2]
        length = float(np.hypot(*d))
        u = d / (length or 1.0)
        o = np.array([x, y]) - a[:2]
        t = float(o @ u)
        if -1.0 <= t <= length + 1.0 and abs(float(o[0] * u[1] - o[1] * u[0])) <= \
                p["half"]:
            out.append(float(a[2] + (b[2] - a[2]) * min(max(t, 0), length) /
                             (length or 1.0)))
    return out


def deck_faults(decks, h, attrs, props, prop_types, cell, tunnels=(), platforms=()):
    """The exported decks' faults: [why] (see the module; `tunnels`: island.json's,
    a deck's end at a tunnel's mouth; `platforms`: island.json's, a deck's end on a
    strip)"""
    faults = []
    mouths = [t[e] for t in tunnels for e in ("a", "b")]
    for deck in decks:
        name = deck["id"]
        line = np.asarray(deck["line"], float)
        xy, z = line[:, :2], line[:, 2]
        s = _along(xy)
        # Its ends: on the ground at its height, or on another deck's end
        for k, nxt in ((0, 1), (len(line) - 1, len(line) - 2)):
            # (a lip, a reception: an end in the air, their flight checked below)
            end = "start" if k == 0 else "end"
            if end in (deck.get("lip"), deck.get("catch")):
                continue
            joined = _joined(decks, deck, line[k])
            out = (xy[k] - xy[nxt]) / np.linalg.norm(xy[k] - xy[nxt])
            # (at a tunnel's mouth: level with its floor, the kart driving on into it)
            mouth = next((m for m in mouths if math.hypot(m[0] - xy[k, 0],
                                                          m[1] - xy[k, 1]) < 2.0), None)
            if mouth is not None:
                if abs(mouth[2] - z[k]) > END_STEP:
                    faults.append("%s: its end at (%d, %d) is %.1f px off the tunnel's "
                                  "floor" % (name, xy[k, 0], xy[k, 1], z[k] - mouth[2]))
                continue
            if joined is not None:
                if abs(joined[0] - z[k]) > END_STEP or float(joined[1] @ out) > -0.98:
                    faults.append("%s: its end at (%d, %d) does not meet the deck it "
                                  "joins" % (name, xy[k, 0], xy[k, 1]))
                continue
            # (on another deck's roadway, level with it: the shortcut's ends)
            on = [at for at in (deck_at(o, *xy[k]) for o in decks if o is not deck)
                  if at is not None]
            if on:
                if min(abs(at[0] - z[k]) for at in on) > END_STEP:
                    faults.append("%s: its end at (%d, %d) is %.1f px off the deck it "
                                  "lies on" % (name, xy[k, 0], xy[k, 1],
                                               min((z[k] - at[0] for at in on), key=abs)))
                continue
            # (on a strip level with it: the Vaisseau alien's hangar in the air)
            strips = _on_strip(platforms, *xy[k])
            if strips:
                if min(abs(v - z[k]) for v in strips) > END_STEP:
                    faults.append("%s: its end at (%d, %d) is off the strip it lies on"
                                  % (name, xy[k, 0], xy[k, 1]))
                continue
            # (the ground just beyond its end, across its width)
            beyond = xy[k] + out * 4.0
            normal = np.array([out[1], -out[0]])
            steps = [z[k] - height_at(h, cell, *(beyond + normal * off))
                     for off in np.linspace(-deck["half"], deck["half"], 7)]
            if max(abs(v) for v in steps) > PLATFORM_STEP or \
                    abs(z[k] - height_at(h, cell, *beyond)) > END_STEP:
                faults.append("%s: its end at (%d, %d) is %.1f px off the ground (%.1f "
                              "at worst across it)" % (
                                  name, xy[k, 0], xy[k, 1],
                                  z[k] - height_at(h, cell, *beyond),
                                  max(steps, key=abs)))
        grade = np.abs(np.diff(z) / np.diff(s))
        if grade.max() > GRADES.get(name, MAX_GRADE):
            faults.append("%s: a grade of %.1f %% at %d px" % (
                name, 100 * grade.max(), s[int(grade.argmax())]))
        radius = radius_at(xy)
        if len(radius) and radius.min() - deck["half"] < MIN_INNER:
            faults.append("%s: a radius of %d px at %d px (its inner edge: %d)" % (
                name, radius.min(), s[1 + int(radius.argmin())],
                radius.min() - deck["half"]))
        high, _, _ = ground_under(xy, deck["half"], h, cell)
        # (its points by a tunnel's mouth: the portal's rock beside its rims there)
        for m in mouths:
            high = np.where(np.hypot(xy[:, 0] - m[0], xy[:, 1] - m[1]) < MOUTH_NEAR,
                            -np.inf, high)
        if (high - z).max() > THROUGH:
            k = int((high - z).argmax())
            faults.append("%s: the ground %.1f px through it at (%d, %d)" % (
                name, (high - z)[k], xy[k, 0], xy[k, 1]))
        # Its piers: on the ground, off the roads and the deep water, none through
        # another deck; no long span without one
        stations = []
        for pier in deck["piers"]:
            stations.append(float(s[int(np.argmin(np.hypot(xy[:, 0] - pier[0],
                                                           xy[:, 1] - pier[1])))]))
            for k in (3, 6):
                fx, fy, fz = pier[k:k + 3]
                flag = _flag(attrs, cell, fx, fy)
                if abs(height_at(h, cell, fx, fy) - fz) > FOOT_OFF:
                    faults.append("%s: a pier's foot off the ground at (%d, %d)" % (
                        name, fx, fy))
                if flag & (A_ROAD | A_BRIDGE):
                    faults.append("%s: a pier on a road at (%d, %d)" % (name, fx, fy))
                if (flag & A_LAVA and not deck.get("poison")) or \
                        (flag & A_WATER and not flag & A_WADE and
                         not deck.get("river")):
                    faults.append("%s: a pier in deep water at (%d, %d)" % (name, fx, fy))
                for other in decks:
                    under = None if other is deck else deck_at(other, fx, fy)
                    if under is not None and fz < under[0] < pier[2] - PLATFORM_STEP:
                        faults.append("%s: a pier through %s at (%d, %d)" % (
                            name, other["id"], fx, fy))
        over = z - high >= PIER_MIN + 6
        for a, b in deck.get("bare", []):
            a, b = (v if v >= 0 else s[-1] + v for v in (a, b))
            over &= ~((s >= a) & (s <= b))
        marks = sorted(stations + [float(v) for v in s[~over]])
        gaps = np.diff(marks) if len(marks) > 1 else np.array([s[-1]])
        if len(gaps) and gaps.max() > MAX_SPAN and \
                deck["style"] not in SUSPENDED + HELIX:
            faults.append("%s: %d px without a pier at %d px" % (
                name, gaps.max(), marks[int(gaps.argmax())]))
        # A helix's columns: never under its roadway; its mast on the ground, off the
        # roads, the lava and the deep water
        if deck["style"] in HELIX:
            for pier in deck["piers"]:
                for k in (3, 6):
                    if deck_at(deck, pier[k], pier[k + 1]) is not None:
                        faults.append("%s: a column under its roadway at (%d, %d)" % (
                            name, pier[k], pier[k + 1]))
            mx, my, _, mz, _ = deck.get("mast", (0, 0, 0, 0, 0))
            flag = _flag(attrs, cell, mx, my)
            if "mast" not in deck or abs(height_at(h, cell, mx, my) - mz) > FOOT_OFF:
                faults.append("%s: its mast is not on the ground" % name)
            elif flag & (A_ROAD | A_BRIDGE | A_LAVA) or \
                    (flag & A_WATER and not flag & A_WADE):
                faults.append("%s: its mast on a road or in the water at (%d, %d)" % (
                    name, mx, my))
        # A lip's flight
        if deck.get("lip"):
            faults += lip_faults(deck, decks, h, attrs, cell)
        # The room under it: over a road, over another deck
        for x, y, top, k in footprint(deck):
            ground = height_at(h, cell, x, y)
            if _flag(attrs, cell, x, y) & A_ROAD and \
                    PLATFORM_STEP < top - ground < ROAD_CLEAR and \
                    min(s[k], s[-1] - s[k]) > 2 * STEP:
                faults.append("%s: %d px over a road at (%d, %d)" % (
                    name, top - ground, x, y))
                break
        for other in decks:
            if other is deck:
                continue
            for x, y, top, k in footprint(deck):
                under = deck_at(other, x, y)
                if under is not None and PLATFORM_STEP < top - under[0] < DECK_CLEAR:
                    faults.append("%s: %d px over %s at (%d, %d)" % (
                        name, top - under[0], other["id"], x, y))
                    break
        # (its own line never crossing itself too close under it)
        for x, y, top, k in footprint(deck, step=16.0):
            for j in range(0, len(xy), 4):
                if abs(s[j] - s[k]) > 4 * deck["half"] and \
                        math.hypot(xy[j, 0] - x, xy[j, 1] - y) < deck["half"] and \
                        abs(z[j] - top) < DECK_CLEAR:
                    faults.append("%s: crosses itself %d px apart at (%d, %d)" % (
                        name, abs(z[j] - top), x, y))
                    break
            else:
                continue
            break
    # Their belts; their piers off the other decks' gauge
    for deck in decks:
        faults.extend(belt_faults(deck))
    faults.extend(gauge_faults(decks))
    # A reception: reached by a lip at full speed (through no ring)
    for deck in decks:
        if deck.get("catch") and not any(
                lip_landing(other, decks, h, attrs, cell, v, False)[1] == deck["id"]
                for other in decks if other.get("lip") for v in LIP_FULL):
            faults.append("%s: no lip lands on its reception" % deck["id"])
    # Nothing standing through them
    for prop in props:
        name = prop_types[prop[0]]
        if name in IGNORED:
            continue
        # (a hedge, a parked car: under a viaduct, as in any town)
        low = name == "hedge" or name == "homeprop" and prop[5] in PARKED
        for deck in decks:
            at = _near(deck, prop[1], prop[2], 0.0)
            if at is None:
                continue
            gap = at - height_at(h, cell, prop[1], prop[2])
            if 0 < gap < (LOW_CLEAR if low else TALL / 2):
                faults.append("a %s under %s at (%d, %d)" % (name, deck["id"], prop[1],
                                                             prop[2]))
    return faults


def lay_belts(belts, s):
    """A deck's conveyor belts (see the module) on its points (`s`: their distance
    along it, px): [{"from", "to", "first", "cycle", "notice", "phase", "fast",
    "slow"}]"""
    out = []
    for a, b, first, phase in belts:
        a = a if a >= 0 else s[-1] + a
        b = b if b >= 0 else s[-1] + b
        out.append({"from": int(np.abs(s - a).argmin()),
                    "to": int(np.abs(s - b).argmin()),
                    "first": {"left": 1, "right": 2}[first], "cycle": BELT_CYCLE,
                    "notice": BELT_NOTICE, "phase": float(phase), "fast": BELT_FAST,
                    "slow": BELT_SLOW})
    return out


def belt_faults(deck):
    """An exported deck's belts' faults: [why] (on its line, long enough, off its lip,
    apart, their swap told within a cycle, their factors either side of 1)"""
    faults = []
    line = np.asarray(deck["line"], float)
    s = _along(line[:, :2])
    last = len(line) - 1
    spans = []
    for belt in deck.get("belts", []):
        a, b = belt["from"], belt["to"]
        what = "%s: its belt %d-%d" % (deck["id"], a, b)
        if not 0 <= a < b <= last:
            faults.append("%s is off its line" % what)
            continue
        if s[b] - s[a] < BELT_MIN:
            faults.append("%s is %d px long" % (what, s[b] - s[a]))
        lip = deck.get("lip")
        if (lip == "start" and s[a] < BELT_LIP_KEEP) or \
                (lip == "end" and s[-1] - s[b] < BELT_LIP_KEEP):
            faults.append("%s runs onto its lip's ramp" % what)
        if any(a < y and x < b for x, y in spans):
            faults.append("%s overlaps another" % what)
        spans.append((a, b))
        if not 0 < belt["notice"] < belt["cycle"] or belt["fast"] <= 1 or \
                not 0 < belt["slow"] < 1 or belt["first"] not in (1, 2):
            faults.append("%s: its cycle or its speeds are wrong" % what)
    return faults


def _lip_strip(deck, speed):
    """A lip's last segment as platforms.py simulate's strip: its vertical speed the
    grade's at its last segment, as racer.service.ts updateHeight leaves a deck"""
    line = np.asarray(deck["line"], float)
    e, b = (0, 1) if deck["lip"] == "start" else (len(line) - 1, len(line) - 2)
    run = math.hypot(*(line[e, :2] - line[b, :2]))
    grade = (line[e, 2] - line[b, 2]) / (run or 1.0)
    return {"a": list(line[b]), "b": list(line[e]),
            "launch": min(grade * speed, MAX_RISE)}


def lay_rings(deck, rings, h, attrs, cell):
    """A lip's rings (see the module): each centred on the flight at RING_SPEED, as
    boosted by the rings before it, at its distance from the lip; [[x, y, z, radius,
    way, colour], ...]"""
    from platforms import RING_KART, simulate
    strip = _lip_strip(deck, RING_SPEED)
    lip = strip["b"]
    way = math.degrees(math.atan2(lip[1] - strip["a"][1], lip[0] - strip["a"][0]))
    out = []
    for far, radius, colour in rings:
        path = [tuple(lip)]

        def floor(x, y, z):
            path.append((x, y, z))
            # (on to the ring's distance, whatever lies under the flight)
            return -1e9 if math.hypot(x - lip[0], y - lip[1]) < far + 8 else 1e9

        simulate(strip, h, attrs, cell, RING_SPEED, floor, out)
        apart = np.hypot(*(np.asarray(path)[:, :2] - lip[:2]).T)
        pts = np.asarray(path)
        x, y, z = (float(np.interp(far, apart, pts[:, k])) for k in range(3))
        out.append([round(x, 1), round(y, 1), round(z + RING_KART, 1), radius,
                    round(way, 2), colour])
    return out


def lip_landing(deck, decks, h, attrs, cell, speed, rings=True, passed=None):
    """A kart leaving a deck's lip at `speed` (px per tick), the engine's rules
    (platforms.py simulate: its vertical speed the grade's at its last segment, as
    racer.service.ts updateHeight leaves a deck; through its rings, boosted, unless
    `rings` is False: the indexes of those it goes through appended to `passed`):
    (what it lands on: "deck" (a deck's lane), "rim" (a deck's rail), "ground",
    "water", "lava" or "off" (beyond the island), the deck's id or None, how far from
    the lip (px), its ticks in the air)"""
    from platforms import simulate
    strip = _lip_strip(deck, speed)
    hit = {}

    def floor(x, y, z):
        # (the highest of the ground and the decks there the kart can step onto)
        best = height_at(h, cell, x, y)
        hit["on"] = None
        for other in decks:
            at = deck_at(other, x, y)
            if at is not None and at[0] <= z + PLATFORM_STEP and at[0] > best:
                best = at[0]
                hit["on"] = (other["id"], abs(at[1]) > other["half"])
        return best

    x, y, far, ticks, flag = simulate(strip, h, attrs, cell, speed, floor,
                                      deck.get("rings", ()) if rings else (), passed)
    if not (0 <= x <= (h.shape[1] - 1) * cell and 0 <= y <= (h.shape[0] - 1) * cell) \
            or ticks >= 2000:
        return "off", None, far, ticks
    if hit.get("on"):
        name, rim = hit["on"]
        return ("rim" if rim else "deck"), name, far, ticks
    if flag & A_LAVA:
        return "lava", None, far, ticks
    if flag & A_WATER:
        return "water", None, far, ticks
    return "ground", None, far, ticks


def lip_faults(deck, decks, h, attrs, cell):
    """A lip's flight (see the module): at full speed (LIP_FULL) on its `land`, else on
    a deck's lane or dry ground; at every speed (platforms.py FLIGHT_SPEEDS) never on a
    rail nor off the island: [why]"""
    from platforms import FLIGHT_SPEEDS
    faults = []
    speeds = sorted(set(LIP_FULL) | {round(float(v), 2) for v in FLIGHT_SPEEDS})
    rings = deck.get("rings", ())
    if rings and deck.get("land"):
        # (from the slowest reaching its landing without the rings to full speed:
        # through those it meets, still on it, never beyond)
        made = [v for v in speeds if v <= max(LIP_FULL) and lip_landing(
            deck, decks, h, attrs, cell, v, False)[1] == deck["land"]]
        for v in speeds if made else ():
            if min(made) <= v <= max(LIP_FULL):
                passed = []
                what, name, far, _ = lip_landing(deck, decks, h, attrs, cell, v,
                                                 passed=passed)
                if name != deck["land"] or what != "deck":
                    faults.append("%s: at %.1f px a tick through %d of its rings its "
                                  "lip's flight ends %d px off in %s, not on %s" % (
                                      deck["id"], v, len(passed), far, name or what,
                                      deck["land"]))
    for v in sorted(set(LIP_FULL) | {round(float(v), 2) for v in FLIGHT_SPEEDS}):
        what, name, far, _ = lip_landing(deck, decks, h, attrs, cell, v)
        if v in LIP_FULL:
            passed = []
            for ringed in ((True, False) if rings else (True,)):
                what, name, far, _ = lip_landing(deck, decks, h, attrs, cell, v,
                                                 ringed, passed if ringed else None)
                if deck.get("land") and name != deck["land"] or what not in (
                        "deck", "ground"):
                    faults.append("%s: at full speed (%.1f px a tick%s) its lip's "
                                  "flight ends %d px off in %s, not on %s" % (
                                      deck["id"], v, "" if ringed else ", no ring",
                                      far, name or what,
                                      deck.get("land", "a deck or dry ground")))
            if len(passed) != len(rings):
                faults.append("%s: at full speed (%.1f px a tick) its lip's flight "
                              "goes through %d of its %d rings" % (
                                  deck["id"], v, len(passed), len(rings)))
        elif what in ("rim", "off"):
            faults.append("%s: at %.1f px a tick its lip's flight ends %d px off %s" % (
                deck["id"], v, far, "on a rail" if what == "rim" else
                "beyond the island"))
    return faults


def views(info, heights, attrs, out_dir):
    """The decks drawn from an exported island: etape3-dessus.png (the relief shaded,
    the decks' roadway, rails and piers over it) and etape3-profil.png (each deck's
    long section: the deck, the ground under its axis, its piers)"""
    from PIL import Image, ImageDraw, ImageFont
    from scipy import ndimage
    from gorge import _shade
    decks = info.get("decks", [])
    cell = info["cell"]
    h = np.asarray(heights, float)
    pts = np.concatenate([np.asarray(d["line"])[:, :2] for d in decks])
    x0, y0 = (pts.min(axis=0) // 64 * 64 - 256).astype(int)
    x1, y1 = (pts.max(axis=0) // 64 * 64 + 320).astype(int)
    k = 1  # (px of the island per pixel)
    gx, gy = np.meshgrid(np.arange(x0, x1, k) / cell, np.arange(y0, y1, k) / cell)
    z = ndimage.map_coordinates(h, [gy, gx], order=1, mode="nearest")
    b = ndimage.map_coordinates(np.asarray(attrs), [gy, gx], order=0, mode="nearest")
    rgb = np.empty(z.shape + (3,))
    rgb[:] = (124, 152, 84)
    rgb[np.hypot(*np.gradient(z, k)) > 0.9] = (176, 104, 70)
    rgb *= (0.45 + 0.75 * _shade(z, k))[..., None]
    rgb[(b & A_WATER) > 0] = (64, 170, 200)
    for level in range(25, 400, 25):
        line = (z >= level) ^ ndimage.binary_erosion(z >= level)
        rgb[line] *= 0.8
    img = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))
    draw = ImageDraw.Draw(img, "RGBA")
    try:
        font = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial Bold.ttf", 15)
        small = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial.ttf", 12)
    except OSError:
        font = small = ImageFont.load_default()

    def at(x, y):
        return ((x - x0) / k, (y - y0) / k)

    for deck in decks:
        line = np.asarray(deck["line"], float)
        xy = line[:, :2]
        _, normal = _frame(xy)
        left, right = xy + normal * deck["half"], xy - normal * deck["half"]
        wood = (186, 140, 86, 255) if deck["style"] == "trestle" else (176, 172, 160, 255)
        for i in range(len(xy) - 1):
            draw.polygon([at(*left[i]), at(*left[i + 1]), at(*right[i + 1]),
                          at(*right[i])], fill=wood,
                         outline=(120, 86, 50, 255) if i % 2 else None)
        for i0, i1, sides in deck["rails"]:
            for bit, edge in ((1, left), (2, right)):
                if sides & bit:
                    draw.line([at(*p) for p in edge[i0:i1 + 1]], fill=(70, 44, 24, 255),
                              width=4)
        for p in deck["piers"]:
            draw.line([at(p[3], p[4]), at(p[6], p[7])], fill=(40, 26, 14, 255), width=5)
            for q in (p[3:5], p[6:8]):
                c = at(*q)
                draw.ellipse([c[0] - 5, c[1] - 5, c[0] + 5, c[1] + 5],
                             fill=(40, 26, 14, 255))
        s = _along(xy)
        for d in range(0, int(s[-1]), 200):
            i = int(np.argmin(np.abs(s - d)))
            draw.text(at(xy[i, 0] - 16, xy[i, 1] - 8), "%d" % line[i, 2], fill="white",
                      font=small, stroke_width=2, stroke_fill="black")
        draw.text(at(xy[0, 0] + 60, xy[0, 1] - 10), "%s : %d px, %d -> %d px" % (
            deck["id"], s[-1], line[0, 2], line[-1, 2]), fill="white", font=font,
            stroke_width=2, stroke_fill="black")
    draw.text((12, img.height - 26), "Gorge rouage — étape 3 : les tabliers courbes sur "
              "le relief (cotes du tablier en px, piles en brun foncé, garde-corps en "
              "brun)", fill="white", font=font, stroke_width=2, stroke_fill="black")
    os.makedirs(out_dir, exist_ok=True)
    img.save(os.path.join(out_dir, "etape3-dessus.png"))

    # The long sections
    wide, tall, pad = 1500, 360, 60
    img = Image.new("RGB", (wide, tall * len(decks)), (250, 248, 240))
    draw = ImageDraw.Draw(img)
    for n, deck in enumerate(decks):
        line = np.asarray(deck["line"], float)
        xy, zz = line[:, :2], line[:, 2]
        s = _along(xy)
        high, low, axis = ground_under(xy, deck["half"], h, cell)
        top = n * tall
        zmax = max(zz.max(), axis.max()) + 30
        kx = (wide - 2 * pad) / s[-1]
        kz = min(kx, (tall - 2 * pad) / zmax)

        def to(d, v):
            return (pad + d * kx, top + tall - pad - v * kz)

        draw.polygon([to(0, 0)] + [to(d, v) for d, v in zip(s, axis)] + [to(s[-1], 0)],
                     fill=(190, 166, 130))
        draw.line([to(d, v) for d, v in zip(s, low)], fill=(150, 120, 90), width=1)
        for level in range(0, int(zmax), 50):
            draw.line([to(0, level), to(s[-1], level)], fill=(210, 205, 195))
            draw.text((8, to(0, level)[1] - 7), "%d" % level, fill="black", font=small)
        for d in range(0, int(s[-1]), 200):
            draw.text((to(d, 0)[0] - 10, top + tall - pad + 6), "%d" % d, fill="black",
                      font=small)
        for p in deck["piers"]:
            d = s[int(np.argmin(np.hypot(xy[:, 0] - p[0], xy[:, 1] - p[1])))]
            draw.line([to(d, p[2]), to(d, min(p[5], p[8]))], fill=(90, 60, 34), width=3)
        draw.line([to(d, v) for d, v in zip(s, zz)], fill=(200, 60, 40), width=4)
        grade = np.abs(np.diff(zz) / np.diff(s))
        draw.text((pad, top + 10), "%s — profil en long (échelle des hauteurs = celle "
                  "des longueurs) : %d px, %d -> %d px, pente %.1f %% au plus, %d "
                  "piles, jusqu'à %d px au-dessus du sol" % (
                      deck["id"], s[-1], zz[0], zz[-1], 100 * grade.max(),
                      len(deck["piers"]), (zz - low).max()), fill="black", font=font)
    img.save(os.path.join(out_dir, "etape3-profil.png"))


#: The test decks (selftest; none of them on the island). A helix of 2.5 turns round
#: (2000, 2000), its centre line's radius 150 px, from the ground (100) up to 320, its
#: last 200 px level, so that the rope bridge leaving its top end north, tangent to
#: it, never lies a few px over its last turn (DECK_CLEAR), down onto a plateau at
#: 320; the same helix too tight (30 px between floors); a lip 160 px high, 10 % up,
#: over a lava pool, three rings over its flight, a conveyor belt before its ramp, and
#: its reception 40 px beyond, 150 px high, over the pool too;
#: a road's point under the helix's first outer column (its station turned off it)
TEST_HELIX = {"id": "test-helix", "style": "helix", "half": 52.0,
              "helix": {"centre": (2000, 2000), "radius": 150.0, "from": 0.0,
                        "turns": 2.5, "way": 1},
              "profile": [(0, "ground"), (8, "ground"), (-200, 320.2), (-1, 320.2)]}
TEST_HELIX_OUT = {"id": "test-helix-out", "style": "suspended", "half": 52.0,
                  "line": [(1850, 2000), (1850, 1600)],
                  "profile": [(0, "deck"), (-1, "ground")], "ease": 24.0}
TEST_TIGHT = {"id": "test-tight", "style": "helix", "half": 52.0,
              "helix": {"centre": (1000, 3800), "radius": 150.0, "from": 0.0,
                        "turns": 2.5, "way": -1},
              "profile": [(0, "ground"), (8, "ground"), (-1, 175.2)]}
TEST_LIP = {"id": "test-lip", "style": "iron", "half": 52.0,
            "line": [(3000, 3500), (3600, 3500)],
            "profile": [(0, "ground"), (8, "ground"), (-120, 148.0), (-1, 160.0)],
            "lip": "end", "land": "test-catch",
            "rings": [(12, 24, "#3aa8ff"), (30, 24, "#b45cff"), (48, 24, "#ffc23a")],
            "belts": [(40, 300, "left", 0.0)]}
TEST_CATCH = {"id": "test-catch", "style": "iron", "half": 52.0,
              "line": [(3640, 3500), (4160, 3500)],
              "profile": [(0, 150.0), (-8, "ground"), (-1, "ground")],
              "catch": "start"}


TEST_ROAD = (2209.6, 2056.2)


def test_island():
    """The made-up island of the test decks: 300 x 300 points of 16 px, level at 100,
    a plateau at 320 north of the helix, a lava pool under the lip's flight"""
    cell = 16.0
    h = np.full((300, 300), 100.0)
    attrs = np.zeros((300, 300), np.uint8)
    h[:int(1640 / cell) + 1, int(1760 / cell):int(1940 / cell) + 1] = 320.0
    attrs[int(3420 / cell):int(3580 / cell) + 1,
          int(3606 / cell + 0.5):int(3700 / cell + 0.5) + 1] = A_LAVA
    # (a road's point under the helix's first outer column: TEST_ROAD)
    attrs[int(TEST_ROAD[1] / cell + 0.5), int(TEST_ROAD[0] / cell + 0.5)] = A_ROAD
    return h, attrs, cell


def selftest(out=None):
    """The test decks laid on the test island, checked: the helix and its way off
    without a fault, the tight helix crossing itself, the lip's flight reaching its
    reception at full speed, falling in the lava slowly (`out`: the laid decks
    written there, JSON)"""
    h, attrs, cell = test_island()
    ok = True

    def expect(what, cond):
        nonlocal ok
        print("%s: %s" % ("ok" if cond else "FAILED", what))
        ok = ok and cond

    _, good = lay_decks([], [], h, attrs, cell, 1, [TEST_HELIX, TEST_HELIX_OUT])
    faults = deck_faults(good, h, attrs, [], [], cell)
    for fault in faults:
        print("  " + fault)
    expect("a helix and its way off: no fault", not faults)
    helix = good[0]
    line = np.asarray(helix["line"])
    expect("its columns: %d pairs, its mast" % len(helix["piers"]),
           len(helix["piers"]) == HELIX_STATIONS and len(helix["mast"]) == 5)
    radii = sorted({round(math.hypot(p[k] - 2000, p[k + 1] - 2000))
                    for p in helix["piers"] for k in (3, 6)})
    expect("its columns outside its rims: at %s px from its centre" % radii,
           radii == [83, 217])
    turned = min(math.hypot(p[k] - TEST_ROAD[0], p[k + 1] - TEST_ROAD[1])
                 for p in helix["piers"] for k in (3, 6))
    expect("its column turned off the road (%d px off)" % turned, turned > 12)
    bank = np.asarray(helix["bank"])
    expect("banked toward its centre (%.2f)" % bank.max(), bank.max() == HELIX_BANK)
    s = _along(line[:, :2])
    floors = np.interp(s[(s > 300) & (s < s[-1] - 942)] + 2 * math.pi * 150, s,
                       line[:, 2]) - line[(s > 300) & (s < s[-1] - 942), 2]
    expect("its floors %d to %d px apart" % (floors.min(), floors.max()),
           floors.min() >= 75)
    # (a deck high over the helix, a bent of it straddling its floors: its frame
    # across their roadway)
    over = {"id": "test-over", "style": "iron", "half": 52.0,
            "line": [[2150.0, 1800.0, 400.0], [2150.0, 2200.0, 400.0]],
            "piers": [[2150.0, 2000.0, 400.0, 2080.0, 2000.0, 100.0,
                       2220.0, 2000.0, 100.0]]}
    expect("a bent straddling a helix's floors: told", any(
        "test-over: a pier drawn across test-helix" in f
        for f in gauge_faults(good + [over])))
    expect("...not once off it", not gauge_faults(good + [dict(over, piers=[
        [2150.0, 1700.0, 400.0, 2080.0, 1700.0, 100.0, 2220.0, 1700.0, 100.0]])]))
    tight = lay_decks([], [], h, attrs, cell, 1, [TEST_TIGHT])[1]
    faults = deck_faults(tight, h, attrs, [], [], cell)
    expect("a helix too tight: crosses itself", any("crosses itself" in f
                                                     for f in faults))
    _, jump = lay_decks([], [], h, attrs, cell, 1, [TEST_LIP, TEST_CATCH])
    faults = deck_faults(jump, h, attrs, [], [], cell)
    for fault in faults:
        print("  " + fault)
    expect("a lip and its reception: no fault", not faults)
    for v in (0.6, 1.0) + LIP_FULL:
        what, name, far, ticks = lip_landing(jump[0], jump, h, attrs, cell, v)
        print("  at %.1f px a tick: %s %s, %d px off, %d ticks" % (
            v, what, name or "", far, ticks))
    expect("slowly in the lava", lip_landing(jump[0], jump, h, attrs, cell, 0.6)[0]
           == "lava")
    expect("at full speed on its reception",
           all(lip_landing(jump[0], jump, h, attrs, cell, v)[1] == "test-catch"
               for v in LIP_FULL))
    rings = jump[0].get("rings", [])
    expect("its three rings laid over its flight, going down (%s)" % [
        r[2] for r in rings], len(rings) == 3 and rings[0][2] > rings[2][2])
    for v in LIP_FULL:
        passed = []
        plain = lip_landing(jump[0], jump, h, attrs, cell, v, False)[2]
        far = lip_landing(jump[0], jump, h, attrs, cell, v, passed=passed)[2]
        expect("at %.1f px a tick through its %d rings: %d px flown, %d without" % (
            v, len(passed), far, plain), len(passed) == 3 and far > plain)
    high = dict(jump[0], rings=[r[:2] + [r[2] + 40] + r[3:] for r in rings])
    faults = deck_faults([high, jump[1]], h, attrs, [], [], cell)
    expect("its rings off its flight: told", any("of its 3 rings" in f
                                                 for f in faults))
    belts = jump[0].get("belts", [])
    line = np.asarray(jump[0]["line"])
    expect("its belt laid on its points 40 to 300 px along it (%s)" % [
        (b["from"], b["to"]) for b in belts],
        len(belts) == 1 and abs(line[belts[0]["from"], 0] - 3040) <= 8 and
        abs(line[belts[0]["to"], 0] - 3300) <= 8 and belts[0]["first"] == 1)
    onto = dict(jump[0], belts=[dict(belts[0], to=len(line) - 3)])
    expect("a belt onto the lip's ramp: told", any(
        "lip's ramp" in f for f in belt_faults(onto)))
    # (beyond the flight at 200cc's full speed: 3.0 px a tick lands ~250 px off)
    short = dict(jump[1], line=[[x + 400, y, z] for x, y, z in jump[1]["line"]])
    faults = deck_faults([jump[0], short], h, attrs, [], [], cell)
    expect("a reception too far: its lip's flight told", any(
        "full speed" in f for f in faults) and any("no lip lands" in f for f in faults))
    if out:
        with open(out, "w") as f:
            json.dump(good + jump, f)
    return ok


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    sys.path.insert(0, here)
    argv = sys.argv[1:]
    if argv and argv[0] == "--selftest":
        sys.exit(0 if selftest(argv[1] if len(argv) > 1 else None) else 1)
    from check_island import load
    out_dir = None
    if "--views" in argv:
        k = argv.index("--views")
        out_dir = argv[k + 1]
        del argv[k:k + 2]
    base = argv[0] if argv else os.path.join(here, "..", "..", "src", "assets", "hub",
                                             "island1")
    info, heights, attrs, _, props = load(base)
    decks = info.get("decks", [])
    faults = deck_faults(decks, heights, attrs, props, info["propTypes"], info["cell"],
                         info.get("tunnels", []))
    for deck in decks:
        line = np.asarray(deck["line"])
        print("%s: %d points, %d piers, %d -> %d px" % (
            deck["id"], len(line), len(deck["piers"]), line[0, 2], line[-1, 2]))
    if out_dir and decks:
        views(info, heights, attrs, out_dir)
        print("views: %s" % out_dir)
    for fault in faults:
        print("PROBLEM: %s" % fault)
    sys.exit(1 if faults else 0)


if __name__ == "__main__":
    main()
