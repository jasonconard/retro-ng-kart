"""
Lava Works in the volcano, step 2 (docs/nuit/lava-works/plan-etape2.md, sub-tasks 1
and 2): the track's line, fixed, and its parts on the ground. The plans' lap
(docs/nuit/lava-works/plans.py SECTIONS, 1-trace.png, 2-profil.png) fitted to the
crater as laid at step 1 (volcano_crater.py: its floor flat at FLOOR_H, its lava at
LAVA_H), anticlockwise on the map, the start heading east:

    1 the stands' straight (south floor) -> 2 the S-bends on trestles up the east side
    -> 3 the tunnel under the rock arch (level) -> 4 the foundry's high deck along the
    north -> 5 the rings' jump over the lava ravine -> its landing -> 6 the spiral, three
    levels down round its mast -> 7 the twisted ribbons by the west wall (two lanes, a
    low wall between: the left one 4 px over the lava, the right one for the
    anti-gravity of a later step) -> 8 the furnace tower's anti-gravity wall -> 9 the
    grated deck down to the line

The plans' heights are over the lava (0: the lava): here LAVA_H + theirs (map px, the
engine's: island.json heightUnit turns the Int16 heights into px, one px up as one px
across). Their corrections (plan-etape2.md): the tunnel 3 level (~200), the lacets 40 ->
200, the high deck 200 -> 280, the section 9 down from the wall's top at 130 (the
floor stands 25 over the lava, so 9 needs ~900 px at 16 % at most: its top a little
lower than the plan's 140, its line longer). The floor itself is the plans' 40 of the
start straight (FLOOR_H, 25 over the lava: not raised for it).

- The line (`lap`: every leg in its order, a point every 2 px, its height): the
  ground's pieces (PIECES), the decks (DECK_SPECS, decks.py DECKS' format: their line,
  profile, half, style; laid by decks.py island_decks), the tunnel (TUNNEL), the
  jump's flight (FLIGHT: no ground, the kart in the air), the tower's wall (WALL: its
  lane's line seen from above). The high deck and the grates carry a conveyor belt
  each (BELT_DECK, BELT_GRATES: decks.py `belts`, two lanes swapping, hub-lanes.ts).
- On the ground (this step: `lay_bed`, island1_map.py lay_lava_track): the road's flag
  over each piece's half width, its bed (the ground brought to the piece's profile
  across its width, eased into the floor beside it; over the lava: the lava taken out
  under it, the lava round it as it is, level at LAVA_H), its ribbon (island.json's
  roads) and its stone (`decal`: basalt setts, hazard kerbs in the bends, the start
  line's chequers and the grid's eight boxes; the grated stretch at the foot of 9 an
  iron grating with yellow bands; one decal of DECAL_TEXELS texels over SQUARE).
- The twisted ribbons (7): one road off the spiral's foot (`lw-rubans-entree`), then two
  lanes side by side (`lw-rubans-basse` on the left of the way: LOW_LANE, 4 px over the
  lava, which a rising lava will cover; `lw-rubans-droite`: the plans' 30 -> 12, on
  the wall's side, to be twisted up it by the anti-gravity), a low stone wall between
  them (`low_walls`: the mountain roads' `parapet`), one road again
  (`lw-rubans-sortie`) to the tower's foot. The lava round them: volcano_crater.py
  POOLS' west pool, laid along them.

island1_map.py's export: `lay_bed` (the bed and the flags, after Gorge rouage's track),
`low_walls`, `decal` (with the circuits'); check_island.py runs `check` (the line's
rules, the pieces on the island). `check_line` checks the fixed line alone (grades
GRADE_MAX, the inner edges' radii MIN_INNER, DECK_CLEAR between two levels, no pier in
the lava, the legs unbroken).

Its random numbers: the island's SEED + 8000 (the setts' sites and shades).

`python tools/hub/lava_track.py [island dir] [--views DIR]` checks the line and an
exported island's track; `--views` draws etape2-trace.png (the line over the crater)
and etape2-profil.png (the lap's long section).
"""

import json
import math
import os
import sys

import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

from decks import BATTER, RIM, _along, _eased, _frame, centre_line, line_of, radius_at
from decks import LEG_INSET as BENT_INSET
from volcano_crater import BANK, CENTRE, FLOOR_H, FLOOR_R, LAVA_H, POOLS, lava_mask

#: Its random numbers' seed: the island's (island1_map.py SEED, 1987) + 8000
SEED = 1987 + 8000

#: Half the track's width (px), half a lane's of the twisted ribbons, a lane's centre
#: off the road's line (px: a 12 px gap between the two, the low wall in it)
HALF = 52.0
LANE_HALF = 40.0
LANE_OFF = 46.0
#: ...where the two lanes are joined (the road's single width over them)
LANE_JOIN = HALF - LANE_HALF
#: The low lane over the lava (px)
LOW_LANE = 4.0


def plan(z):
    """A plans' height (over the lava) in map px"""
    return LAVA_H + z


def _abs(points):
    """Points relative to the crater's middle (x, y[, radius]) -> map px"""
    return [(CENTRE[0] + p[0], CENTRE[1] + p[1]) + tuple(p[2:]) for p in points]


# --- The line, relative to the crater's middle (px; volcano_crater.py CENTRE)
#: The jump's way (its unit vector), the spiral's middle, its radius (BULGE: none, the
#: helix's radius one all round, decks.py helix_line), its entry (degrees round its
#: middle, 0 east, 90 south) and its turns (down, anticlockwise on the map). Its
#: radius 200 (150 at first: too tight at 200cc, the player's word): its middle
#: moved ~54 px south, its entry 20 px further along the jump's way (the landing 20 px
#: longer, LANDING), the jump where it was; no flight off the lip up to 4.45 px a
#: tick (200cc and a boost) lands on the spiral's rail (its curve away from the
#: flight's line: other radii and places did)
JUMP_WAY = (-0.951, 0.309)
SPIRAL = (-603.6, -466.3)
SPIRAL_R = 200.0
BULGE = 0.0
SPIRAL_IN = 252.0
TURNS = 2.2
#: The jump: the landing's length before the spiral (px: its first point over the
#: ravine's far bank, its piers off the lava), the flight's (px across: the lip over
#: the ravine's near bank; the engine's flight, decks.py lip_landing: 120 px from a
#: lip 90 px over the landing at 1.4 to 1.6 px a tick), the ramp's length before it
LANDING = 305.0
FLIGHT_RUN = 120.0
RAMP = 200.0


def _spiral_points(step=4.0):
    """The spiral's centre line (relative px) from its entry down to its foot"""
    turn = math.radians(360.0 * TURNS)
    n = 2000
    t = np.linspace(0, 1, n + 1)
    a = math.radians(SPIRAL_IN) - turn * t
    r = SPIRAL_R + BULGE * np.sin(np.pi * t)
    pts = np.c_[SPIRAL[0] + r * np.cos(a), SPIRAL[1] + r * np.sin(a)]
    s = _along(pts)
    at = np.linspace(0, s[-1], int(s[-1] // step) + 1)
    return np.c_[np.interp(at, s, pts[:, 0]), np.interp(at, s, pts[:, 1])]


_SP = _spiral_points()
SPIRAL_ENTRY = tuple(_SP[0])
SPIRAL_FOOT = tuple(_SP[-1])
_W = np.array(JUMP_WAY) / np.hypot(*JUMP_WAY)
LANDING_START = tuple(np.array(SPIRAL_ENTRY) - _W * LANDING)
TAKE_OFF = tuple(np.array(LANDING_START) - _W * FLIGHT_RUN)
RAMP_START = tuple(np.array(TAKE_OFF) - _W * RAMP)

#: The sections' lines (relative px; a control point's third value: its corner's
#: radius, decks.py centre_line)
S1 = [(-300, 960), (360, 960)]
#: (2 enters the tunnel in its axis: its last corner on the tunnel's line)
S2 = [(360, 960), (740, 900, 220), (960, 730, 110), (640, 530, 110), (960, 330, 110),
      (640, 130, 110), (942.6, -30, 140), (950, -130)]
S3 = [(950, -130), (970, -400)]
#: (4 leaves the tunnel in its axis, ~65 px straight: its first corner on the
#: tunnel's line, 180 px off the plunge)
S4 = [(970, -400), (981.8, -559.6, 130), (380, -905, 520), RAMP_START]
S7 = [SPIRAL_FOOT, (-770, -200, 500), (-1110, 300)]
S8 = [(-1110, 300), (-1105, 450, 500), (-1050, 590)]
S9 = [(-1050, 590), (-930, 830, 500), (-640, 960, 520), (-300, 960)]
#: The tunnel's floor (px: the plans' ~200), the deck's top before the ramp, the
#: ramp's top (the plans' 280, 300: raised 30 and 40, the lip 90 px over the
#: landing, its flight long enough to clear the ravine), the landing's (the plans' 250), the wall's top
#: (the plans' 130), the twisted ribbons' right lane (the plans' 30 -> 12), the
#: twisted ribbons' entry
TUNNEL_Z = plan(200.0)
DECK_TOP = plan(310.0)
RAMP_TOP = plan(340.0)
LANDING_Z = plan(250.0)
WALL_TOP = plan(130.0)
#: (its start 19, not 20: the lane 55 px shorter since the spiral's radius grew, its
#: grade kept, the anti-gravity zone level across it, circuit_features.py)
RIGHT_LANE = (plan(19.0), plan(12.0))
#: The twisted ribbons: the entry's length (one road), the lanes' parting and joining
#: (px along them), the low lane's ramps down and up (px)
RIBBON_ENTRY = 90.0
PART = 140.0
LANE_RAMP = 150.0
#: The foot of 9 on the ground (px before the straight): the deck ends there
NINE_FOOT = 100.0
#: The lava rising over the low lane (section 7: `lava_rise`, hub-lava-rise.ts): its
#: level high (px: 5 over the low lane, under the right lane, 2 px where they join), its
#: cycle (ms: low, the warning (the lava boiling, the lamps flashing), high, going
#: down; the lane covered while it is high and through the first half of its going
#: down), the warning's last ms rising; the right lane's ground this far over it at
#: least (px)
RISE_HIGH = LAVA_H + 9.0
RISE_TIMES = (20000, 3000, 8000, 2000)
RISE_UP = 1000.0
RISE_DRY = 1.0
#: What it floods: the low lane's strip (px from its line) and the west pool
#: (volcano_crater.py POOLS[RISE_POOL]) grown by its bank, where the ground is under
#: its high level; its polygons' smallest part (cells), their simplification (px)
RISE_LANE = LANE_HALF + 16.0
RISE_POOL = 3
RISE_MIN = 12
RISE_SIMPLIFY = 4.0
#: Its warning lamps over the low wall's ends (px over the lanes), its spouts' sites
#: along the low lane
RISE_LAMP = 14.0
RISE_SPOUTS = 12


def _dense(control, step=2.0, rel=True):
    """A control polygon's line (relative px; `rel` False: map px) every `step` px (map
    px) and the distance along it"""
    xy = centre_line(_abs(control) if rel else control)
    s = _along(xy)
    at = np.arange(0, s[-1] + step / 2, step)
    at[-1] = s[-1]
    return np.stack([np.interp(at, s, xy[:, 0]), np.interp(at, s, xy[:, 1])], 1), at


def _cut(control, start=None, end=None):
    """A control polygon's line from `start` to `end` px along it (map px points,
    every 16 px or a little less, the ends kept)"""
    xy, s = _dense(control)
    a = 0.0 if start is None else start
    b = s[-1] if end is None else (end if end >= 0 else s[-1] + end)
    n = max(1, int(math.ceil((b - a) / 16.0)))
    at = np.linspace(a, b, n + 1)
    return [(float(np.interp(v, s, xy[:, 0])), float(np.interp(v, s, xy[:, 1])))
            for v in at]


def _length(control):
    return float(_dense(control)[1][-1])


#: The pieces on the ground, in the lap's order: their centre line's control points
#: (map px; the lanes: their road's line and their offset to its left, px, at the
#: distances along it), half their width, their profile ((distance, height): a negative
#: distance from their end, straight between, eased over EASE px)
_L7 = _length(S7)
_L9 = _length(S9)
_PART_END = RIBBON_ENTRY + PART
_JOIN_AT = _L7 - RIBBON_ENTRY
PIECES = [
    {"id": "lw-rubans-entree", "section": 7, "line": _abs(S7), "to": RIBBON_ENTRY,
     "profile": [(0, FLOOR_H), (-1, RIGHT_LANE[0])]},
    {"id": "lw-rubans-basse", "section": 7, "line": _abs(S7), "from": RIBBON_ENTRY,
     "to": _JOIN_AT, "half": LANE_HALF,
     "offset": [(0, LANE_JOIN), (PART, LANE_OFF), (-PART, LANE_OFF), (-1, LANE_JOIN)],
     "profile": [(0, RIGHT_LANE[0]), (PART, RIGHT_LANE[0] - 2.0),
                 (PART + LANE_RAMP, LAVA_H + LOW_LANE),
                 (-PART - LANE_RAMP, LAVA_H + LOW_LANE),
                 (-PART, RIGHT_LANE[1] - 1.0), (-1, RIGHT_LANE[1])]},
    {"id": "lw-rubans-droite", "section": 7, "line": _abs(S7), "from": RIBBON_ENTRY,
     "to": _JOIN_AT, "half": LANE_HALF,
     "offset": [(0, -LANE_JOIN), (PART, -LANE_OFF), (-PART, -LANE_OFF),
                (-1, -LANE_JOIN)],
     "profile": [(0, RIGHT_LANE[0]), (-1, RIGHT_LANE[1])]},
    {"id": "lw-rubans-sortie", "section": 7, "line": _abs(S7), "from": _JOIN_AT,
     "profile": [(0, RIGHT_LANE[1]), (-1, RIGHT_LANE[1])]},
    {"id": "lw-grilles-bas", "section": 9, "line": _abs(S9), "from": _L9 - NINE_FOOT,
     "profile": [(0, FLOOR_H), (-1, FLOOR_H)], "grate": True},
    {"id": "lw-tribunes", "section": 1, "line": _abs(S1),
     "profile": [(0, FLOOR_H), (-1, FLOOR_H)]},
]
#: The tunnel 3 (its two ends, map px: its floor level at TUNNEL_Z; its arch and its
#: rock: tunnels.py, a later step)
TUNNEL = tuple(_abs(S3))
#: The jump's flight: from the ramp's lip to the landing's first point (map px; its
#: rings over it: RINGS)
FLIGHT = (_abs([TAKE_OFF])[0], _abs([LANDING_START])[0])
#: The rings over the flight (the plans' three, the reference's neon blue, violet and
#: gold): (px from the lip across the map, radius px, colour), decks.py `rings` (each
#: centred on the flight at full speed, boosted by those before it: lay_rings; a
#: kart through one boosted, hub-rings.ts). Wide enough to go through without aiming:
#: a kart up to RING_R px off the deck's axis, a little faster or slower
RING_R = 30.0
RINGS = [(28.0, RING_R, "#3aa8ff"), (68.0, RING_R, "#b45cff"),
         (108.0, RING_R, "#ffc23a")]
#: The tower's wall: its lane seen from above, from its foot to its top (roughly: the
#: fold, its S up the face and the roof's road are lava_tower.py's)
WALL = _abs(S8)
#: The decks (decks.py DECKS' format, laid by decks.py lay_decks after its own:
#: island_decks): the lacets on trestles, the foundry's high deck and its ramp (its end
#: the jump's lip, `land`: the landing at full speed), the landing (wider, its start
#: the reception: `catch`; no pier over the spiral's floors, HELIX_BARE), the spiral
#: (`helix`: no pier under its roadway, a mast; its
#: top level over HELIX_LEVEL px where the landing meets it, tangent: no wall for the
#: floor under it), the grated deck down to the line. Their ends: on the ground, on
#: the tunnel's floor, the wall's top (LANDINGS until they are laid), another deck's end
HELIX_LEVEL = 220.0
RECEPTION_HALF = 64.0
#: The conveyor belts' two stretches (decks.py `belts`: two lanes side by side, one
#: fast, one slow, swapping): on the high deck between the plans' two ladles (their
#: places, ~35 % and ~65 % of section 4: none under them), its middle stretch, well
#: before its ramp (the jump's speed its own); on the grates' slope, past the wall's
#: seam and before its foot. (from px, to px along the deck, the lane fast first, the
#: phase s: the grates' swap half a cycle after the deck's)
BELT_DECK = (600.0, 880.0, "left", 0.0)
BELT_GRATES = (200.0, 600.0, "right", 3.0)
#: The landing's end without a pier (px before its end): where a bent's frame (its
#: legs RECEPTION_HALF - LEG_INSET px off its axis, leaning out BATTER px a px down to
#: the floor) would reach the spiral's walls (SPIRAL_R + its half and rim), and
#: BARE_MARGIN px more. Its end rests on the spiral's top floor (no bent across the
#: lower floors: a frame drawn through a roadway reads as an obstacle, the player's
#: word; decks.py deck_faults tells one)
BARE_MARGIN = 16.0
HELIX_BARE = math.sqrt(
    (SPIRAL_R + RECEPTION_HALF + RIM) ** 2 -
    (SPIRAL_R - (RECEPTION_HALF - BENT_INSET + BATTER * (LANDING_Z - FLOOR_H))) ** 2) + \
    BARE_MARGIN
DECK_SPECS = [
    # (the lacets and the high deck level over their last and first 150 px: over the
    # arch's ledges at the tunnel's floor, lava_arch.py)
    {"id": "lw-lacets", "section": 2, "style": "trestle", "half": HALF,
     "line": _abs(S2),
     "profile": [(0, "ground"), (60, "ground"), (200, FLOOR_H + 12.0),
                 (-150, TUNNEL_Z), (-1, TUNNEL_Z)]},
    {"id": "lw-pont", "section": 4, "style": "iron", "half": HALF, "span": 120.0,
     "line": _abs(S4[:-1]) + _abs([RAMP_START]) + _abs([TAKE_OFF]),
     "profile": [(0, TUNNEL_Z), (150, TUNNEL_Z), (-RAMP - 40, DECK_TOP),
                 (-RAMP, DECK_TOP), (-1, RAMP_TOP)],
     "lip": "end", "land": "lw-reception", "rings": RINGS, "belts": [BELT_DECK]},
    {"id": "lw-reception", "section": 5, "style": "iron", "half": RECEPTION_HALF,
     "line": _abs([LANDING_START, SPIRAL_ENTRY]),
     "profile": [(0, LANDING_Z), (-1, LANDING_Z)], "catch": "start",
     # (no pier over the spiral's lower floors, from HELIX_BARE px before its end to
     # its end: a bent on the ravine's far bank, its end on the spiral's top floor)
     "bare": [(-HELIX_BARE, 99999)]},
    # (its walls reaching as far out as the landing's rails (RECEPTION_HALF): a kart
    # along the landing's rail runs on into the spiral's wall, never off its edge)
    {"id": "lw-spirale", "section": 6, "style": "helix", "half": HALF,
     "rim": RECEPTION_HALF + RIM - HALF,
     "helix": {"centre": _abs([SPIRAL])[0], "radius": SPIRAL_R, "from": SPIRAL_IN,
               "turns": TURNS, "way": -1},
     # (its bank: decks.py's, toward its middle, its right edge raised)
     "profile": [(0, LANDING_Z), (HELIX_LEVEL, LANDING_Z), (-60, FLOOR_H + 1.0),
                 (-8, "ground"), (-1, "ground")]},
    {"id": "lw-grilles", "section": 9, "style": "iron", "half": HALF,
     "line": _cut(S9, None, _L9 - NINE_FOOT),
     "profile": [(0, WALL_TOP), (60, WALL_TOP), (-60, "ground"), (-1, "ground")],
     "belts": [BELT_GRATES]},
]
#: TEMPORARY landings, until the tower's wall (gorge_wall.py's way) is laid by its own
#: sub-task: a level pad of ground under a deck's end left in the air there
#: (deck_faults: an end on the ground at its height), from `a` to `b` (map px) and PAD
#: px beyond each, `half` px across, at `z`, its sides sloping down to the ground over
#: PAD_SIDE px (no spike): the wall's top under the grated deck's start. Replaced by
#: the wall's top (remove it then; the tunnel 3's mouths: lava_arch.py's ground)
PAD = 40.0
PAD_SIDE = 64.0
#: (none now: the wall's top, its first 60 px at WALL_TOP, the tower's roof,
#: lava_tower.py)
LANDINGS = []
#: The lap's order: (id, kind)
LAP = [("lw-tribunes", "ground"), ("lw-lacets", "deck"), ("tunnel", "tunnel"),
       ("lw-pont", "deck"), ("flight", "flight"), ("lw-reception", "deck"),
       ("lw-spirale", "deck"), ("lw-rubans-entree", "ground"),
       ("lw-rubans-basse", "ground"), ("lw-rubans-sortie", "ground"), ("wall", "wall"),
       ("lw-grilles", "deck"), ("lw-grilles-bas", "ground")]
#: The sections' names (the plans')
NAMES = {1: "Ligne droite des tribunes", 2: "Lacets en S sur tréteaux",
         3: "Tunnel sous l'arche de roche", 4: "Pont haut de la fonderie",
         5: "Saut des anneaux", 6: "Spirale à 3 étages",
         7: "Rubans tordus (la lave monte)", 8: "Mur anti-gravité de la tour",
         9: "Descente sur grilles"}
SECTION_OF = {"lw-tribunes": 1, "lw-lacets": 2, "tunnel": 3, "lw-pont": 4, "flight": 5,
              "lw-reception": 5, "lw-spirale": 6, "lw-rubans-entree": 7,
              "lw-rubans-basse": 7, "lw-rubans-droite": 7, "lw-rubans-sortie": 7,
              "wall": 8, "lw-grilles": 9, "lw-grilles-bas": 9}

#: The bed: the ground brought to the piece's profile over its width + BED px, eased
#: out over EASE px more (the lava left as it is); the props removed this far beyond
#: its edge (px)
BED = 8.0
EASE = 32.0
CLEAR_EDGE = 20.0
#: A profile's breaks eased over this (px along)
PROFILE_EASE = 120.0
#: The start line (px along the straight from its west end) and the grid behind it, as
#: gorge_track.py's (heading east: the pole on the left, the north side)
START = 230.0
GRID_FIRST = 16.0
GRID_ROW = 20.0
GRID_OFFSET = 10.0
GRID_SIDE = 22.0
GRID_BOX = (11.0, 10.0, 10.0, 2.0)
#: The low wall between the two lanes (the mountain roads' `parapet`, a section's
#: length), from and to (px along the lanes, from their parting's end)
WALL_SECTION = 30.0
#: The decals: one square over each group of sections' pieces (DECAL_GROUPS: the
#: twisted ribbons; the straight and the foot of 9), their margin round them (px), a
#: texel a px, a side a multiple of 64 (decal_atlas.py), at most DECAL_MAX; the setts (px), their jitter, joint;
#: the border, its blocks; the kerbs in the bends (under KERB_RADIUS px); the start
#: line's chequers; the grating's bars and their pitch (px), its yellow bands
DECAL_GROUPS = [(7,), (1, 9)]
DECAL_MARGIN = 8.0
DECAL_MAX = 2048
SETT = 12.0
SETT_JITTER = 0.26
JOINT = 1.0
BORDER = 4.0
BLOCK = 10.0
KERB_RADIUS = 400.0
KERB_WIDE = 7.0
KERB = 12.0
CHEQUER = 4.0
GRATE_PITCH = 6.0
GRATE_BAR = 2.0
BAND = 8.0
# (2026-12-23: the setts greyer and a little lighter than the walls and the haze, the
# edges pale, the kerbs cream and ember as the decks' (tsl/hub-deck.tsl.ts): the
# audit's word, the road, the walls and the sky all one brown)
SETT_SHADES = [(92, 86, 86), (78, 73, 74), (104, 97, 95), (70, 66, 67), (98, 91, 90)]
JOINT_SHADE = (30, 24, 23)
BORDER_SHADES = [(186, 172, 150), (170, 157, 137), (198, 184, 160)]
KERB_SHADES = [(242, 220, 174), (184, 64, 28)]
GRATE_SHADE = (118, 116, 112)
GRATE_HOLE = (36, 30, 28)
PAINT = (240, 236, 226)

#: The rules: the steepest grade (ground and decks), the smallest radius of an inner
#: edge (px), the room between two levels (px), a joint's gap and step (px); a pier's
#: legs (decks.py LEG_INSET, SPAN, MAX_SPAN): the longest stretch over the lava a deck
#: may have between two piers
GRADE_MAX = 0.16
MIN_INNER = 40.0
DECK_CLEAR = 40.0
JOINT_GAP = 2.0
JOINT_STEP = 2.0
#: A piece's ground off its profile (px: the two lanes side by side, a cell across their
#: gap, the roads' evening); its last px before the tower's wall left out (none: the
#: tower's forecourt at its level beyond its end, lava_tower.py)
PROFILE_OFF = 3.0
WALL_END = 0.0
LEG_INSET = 8.0
MAX_SPAN = 150.0
#: The ways in kept clear (px from the track's line, across): the plunge from the
#: belvedere (volcano_crater.py plunge_line, its half 34 px), the forges' tunnel's inner
#: approach (its mouth on the floor, as laid at step 1, and APPROACH px back out of it)
PLUNGE_CLEAR = 180.0
TUNNEL_EXIT = (24085.0, 6489.0)
APPROACH = 240.0
TUNNEL_CLEAR = 130.0
#: The island's flags (island1_map.py A_*)
A_WATER, A_ROAD, A_LAVA = 0x10, 0x20, 0x80


def _profile(points, s, ease=PROFILE_EASE):
    """A (distance, value) list read at `s` (decks.py _eased), held level over half its
    easing at each end: its ends exactly their values"""
    length = s[-1]
    ease = min(ease, length / 3)
    nodes = sorted(((d if d >= 0 else length + d + 1), v) for d, v in points)
    held = [nodes[0], (ease / 2, nodes[0][1])] + \
        [n for n in nodes[1:-1] if ease / 2 < n[0] < length - ease / 2] + \
        [(length - ease / 2, nodes[-1][1]), nodes[-1]]
    return _eased(held, s, ease)


def pieces():
    """The pieces on the ground: id, half width, line (a point every 2 px, map px),
    the distance along it, its height at each point, its road's line (the lanes')"""
    out = []
    for piece in PIECES:
        xy, s = _dense(piece["line"], rel=False)
        a = piece.get("from", 0.0)
        b = piece.get("to", s[-1])
        keep = (s >= a - 1e-6) & (s <= b + 1e-6)
        xy, s = xy[keep], s[keep] - a
        if "offset" in piece:
            _, normal = _frame(xy)
            off = _profile(piece["offset"], s, 60.0)
            xy = xy + normal * off[:, None]
            s2 = _along(xy)
        else:
            s2 = s
        z = _profile(piece["profile"], s2)
        out.append({"id": piece["id"], "half": piece.get("half", HALF), "xy": xy,
                    "s": s2, "z": z, "grate": piece.get("grate", False)})
    return out


def _deck_line(spec):
    """A deck spec's line as decks.py samples it (map px, every 16 px), its heights
    (its "ground" ends: FLOOR_H), its bank"""
    xy = line_of(spec)
    s = _along(xy)
    prof = [(d, FLOOR_H if isinstance(v, str) else v) for d, v in spec["profile"]]
    z = _eased(prof, s, spec.get("ease", 120.0), spec.get("lip"))
    # (its "ground" ends exactly the ground's, as decks.py sample has them)
    for k, d in ((0, 0), (-1, -1)):
        if any(dist == d and isinstance(v, str) for dist, v in spec["profile"]):
            z[k] = FLOOR_H
    return xy, z, s


def lap():
    """The lap in its order: [(id, kind, xy, z, half)] (map px, every 16 px or less)"""
    by_piece = {p["id"]: p for p in pieces()}
    by_deck = {d["id"]: d for d in DECK_SPECS}
    out = []
    for name, kind in LAP:
        if kind == "ground":
            p = by_piece[name]
            out.append((name, kind, p["xy"][::8], p["z"][::8], p["half"]))
            if not np.allclose(out[-1][2][-1], p["xy"][-1]):
                out[-1] = (name, kind, np.vstack([out[-1][2], p["xy"][-1]]),
                           np.r_[out[-1][3], p["z"][-1]], p["half"])
        elif kind == "deck":
            xy, z, _ = _deck_line(by_deck[name])
            out.append((name, kind, xy, z, by_deck[name]["half"]))
        elif kind == "tunnel":
            out.append((name, kind, np.array(TUNNEL, float),
                        np.array([TUNNEL_Z, TUNNEL_Z]), HALF))
        elif kind == "flight":
            out.append((name, kind, np.array(FLIGHT, float),
                        np.array([RAMP_TOP, LANDING_Z]), HALF))
        elif kind == "wall":
            xy = centre_line(WALL)
            s = _along(xy)
            out.append((name, kind, xy, RIGHT_LANE[1] + (WALL_TOP - RIGHT_LANE[1]) *
                        s / s[-1], HALF))
    return out


def _lava_at(xy):
    """The crater's lava at map px points (bool)"""
    xy = np.atleast_2d(xy)
    return lava_mask(xy[:, 0], xy[:, 1])[0]


def _helix_columns_wet(spec):
    """A helix's columns in the lava (decks.py _columns: at each station, its outer
    and inner column COLUMN_GAP px beyond its rims, the station turned by up to
    COLUMN_TURN degrees off the lava): [problem]"""
    from decks import COLUMN, COLUMN_GAP, COLUMN_TURN, HELIX_STATIONS
    helix = spec["helix"]
    cx, cy = helix["centre"]
    reach = spec["half"] + spec.get("rim", RIM) + COLUMN_GAP + COLUMN / 2
    out = []
    for m in range(HELIX_STATIONS):
        for turn_by in COLUMN_TURN:
            a = math.radians(helix.get("from", 0.0) + turn_by) + \
                2 * math.pi * (m + 0.5) / HELIX_STATIONS
            feet = [(cx + math.cos(a) * r, cy + math.sin(a) * r)
                    for r in (helix["radius"] + reach, helix["radius"] - reach)]
            if not _lava_at(np.array(feet)).any():
                break
        else:
            out.append("lava track: %s's column in the lava at (%d, %d)" % (
                spec["id"], *feet[0]))
    return out


def check_line():
    """The fixed line's rules: (problems, report). Its legs unbroken (each ends where
    the next begins, JOINT_GAP px, JOINT_STEP px in height; the flight and the wall
    aside); the grades of the pieces and decks (GRADE_MAX), their inner edges' radii
    (MIN_INNER); the room between two levels (DECK_CLEAR: any two stretches of decks or
    pieces one over the other, the spiral's turns too); no pier in the lava (a deck's
    stretch with a leg's foot in it no longer than MAX_SPAN); all of it on the
    crater's floor"""
    problems, report = [], {}
    course = lap()
    total = 0.0
    worst = 0.0
    for k, (name, kind, xy, z, half) in enumerate(course):
        s = _along(xy)
        total += s[-1]
        nxt = course[(k + 1) % len(course)]
        gap = float(np.hypot(*(nxt[2][0] - xy[-1])))
        step = abs(float(nxt[3][0] - z[-1]))
        worst = max(worst, step)
        # (the low lane off the road's line by LANE_JOIN at its ends)
        lane = LANE_JOIN if "rubans-basse" in name + nxt[0] else 0.0
        if gap > JOINT_GAP + lane or step > JOINT_STEP:
            problems.append("lava track: %s ends %.1f px from %s, %.1f px apart in "
                            "height" % (name, gap, nxt[0], step))
        if kind in ("ground", "deck"):
            grade = np.abs(np.diff(z)) / np.maximum(np.diff(s), 1e-6)
            if grade.max() > GRADE_MAX:
                at = xy[int(grade.argmax())]
                problems.append("lava track: %s at %.1f %% at (%d, %d)" % (
                    name, 100 * grade.max(), at[0], at[1]))
            radius = radius_at(xy[::4] if kind == "ground" else xy)
            if len(radius) and radius.min() - half < MIN_INNER:
                at = (xy[::4] if kind == "ground" else xy)[1 + int(radius.argmin())]
                problems.append("lava track: %s's inner edge %d px round at (%d, %d)" % (
                    name, radius.min() - half, at[0], at[1]))
        r = np.hypot(xy[:, 0] - CENTRE[0], xy[:, 1] - CENTRE[1]) + half
        if kind != "wall" and r.max() > FLOOR_R - 20:
            problems.append("lava track: %s off the floor (%d px from the middle)" % (
                name, r.max()))
    # (the ways in: the plunge, the tunnel's mouth)
    from volcano_crater import plunge_line
    plunge = cKDTree(plunge_line()[0])
    exit_ = np.array(TUNNEL_EXIT)
    out = exit_ - np.array(CENTRE)
    out /= np.hypot(*out)
    mouth = cKDTree(exit_ + np.outer(np.arange(0, APPROACH + 1, 8.0), out))
    near = {"plunge": np.inf, "tunnel": np.inf}
    for name, kind, xy, z, half in course:
        if kind in ("ground", "deck", "tunnel"):
            for way, tree, clear in (("plunge", plunge, PLUNGE_CLEAR),
                                     ("tunnel", mouth, TUNNEL_CLEAR)):
                d, k = tree.query(xy)
                near[way] = min(near[way], float(d.min()))
                if d.min() < clear:
                    problems.append("lava track: %s %d px from the %s at (%d, %d)" % (
                        name, d.min(), way, *xy[int(d.argmin())]))
    # (the room between two levels: every pair of points of the decks and pieces
    # within their halves across, farther apart along the lap than 4 halves)
    pts, zs, halves, at = [], [], [], []
    done = 0.0
    for name, kind, xy, z, half in course:
        s = _along(xy)
        if kind in ("ground", "deck"):
            fine = np.arange(0, s[-1], 8.0)
            pts.append(np.c_[np.interp(fine, s, xy[:, 0]), np.interp(fine, s, xy[:, 1])])
            zs.append(np.interp(fine, s, z))
            halves.append(np.full(len(fine), half))
            at.append(done + fine)
        done += s[-1]
    pts, zs, halves, at = (np.concatenate(v) for v in (pts, zs, halves, at))
    tree = cKDTree(pts)
    tightest = np.inf
    for i, j in tree.query_pairs(2 * HALF + 24):
        apart = abs(at[i] - at[j])
        if min(apart, done - apart) < 4 * HALF:
            continue
        if np.hypot(*(pts[i] - pts[j])) > halves[i] + halves[j]:
            continue
        room = abs(zs[i] - zs[j])
        tightest = min(tightest, room)
        if room < DECK_CLEAR:
            problems.append("lava track: %.0f px between two levels at (%d, %d)" % (
                room, pts[i][0], pts[i][1]))
            break
    # (no pier in the lava: a deck's feet, either side; the helix's columns at their
    # stations, each turned off the lava as decks.py _columns turns it)
    longest = 0.0
    for spec in DECK_SPECS:
        if spec["style"] == "helix":
            problems += _helix_columns_wet(spec)
            continue
        xy, z, s = _deck_line(spec)
        fine = np.arange(0, s[-1], 4.0)
        line = np.c_[np.interp(fine, s, xy[:, 0]), np.interp(fine, s, xy[:, 1])]
        _, normal = _frame(line)
        reach = spec["half"] - LEG_INSET
        wet = _lava_at(line + normal * reach) | _lava_at(line - normal * reach)
        run = 0.0
        for k in range(len(fine)):
            run = run + 4.0 if wet[k] else 0.0
            longest = max(longest, run)
            if run > MAX_SPAN - 2 * 16.0:
                problems.append("lava track: %s over the lava %d px without a pier at "
                                "(%d, %d)" % (spec["id"], run, *line[k]))
                break
    report["line"] = ("%d px round; %d legs; joints %.1f px apart in height at most; "
                      "%.0f px between two levels at least; %.0f px over the lava "
                      "between two piers at most; %.0f px from the plunge, %.0f from "
                      "the tunnel's mouth" % (total, len(course), worst, tightest,
                                              longest, near["plunge"], near["tunnel"]))
    return problems, report


def lay_bed(h, attrs, lava, cell):
    """The pieces' bed in the heights `h` (px, changed), the lava taken out under them
    (`lava`, `attrs`: changed): returns the points of the road (bool), the points its
    props are removed from, and its pieces (island1_map.py lay_lava_track)"""
    rows, cols = h.shape
    road = np.zeros((rows, cols), bool)
    gone = np.zeros((rows, cols), bool)
    laid = pieces()
    # (each point the nearest piece's, by its edge: the two lanes side by side)
    best = np.full((rows, cols), -np.inf)
    target = np.zeros((rows, cols))
    reach_all = np.zeros((rows, cols), bool)
    moved = 0.0
    for piece in laid:
        xy, half, z = piece["xy"], piece["half"], piece["z"]
        reach = half + BED + EASE
        j0 = max(0, int((xy[:, 1].min() - reach) // cell))
        j1 = min(rows, int((xy[:, 1].max() + reach) // cell) + 2)
        i0 = max(0, int((xy[:, 0].min() - reach) // cell))
        i1 = min(cols, int((xy[:, 0].max() + reach) // cell) + 2)
        jj, ii = np.mgrid[j0:j1, i0:i1]
        d, k = cKDTree(xy).query(np.stack([ii.ravel() * cell, jj.ravel() * cell], 1))
        d, k = d.reshape(jj.shape), k.reshape(jj.shape)
        # (beyond a piece's end: the next piece's, a deck's, the wall's)
        ends = ((k == 0) | (k == len(xy) - 1)) & (d > 1.0)
        tangent = np.where((k == 0)[..., None], xy[1] - xy[0], xy[-1] - xy[-2])
        beyond = ends & (((ii * cell - xy[k][..., 0]) * tangent[..., 0] +
                          (jj * cell - xy[k][..., 1]) * tangent[..., 1]) *
                         np.where(k == 0, -1, 1) > 0.5)
        edge = np.where(beyond, -np.inf, half - d)
        nearer = edge > best[j0:j1, i0:i1]
        best[j0:j1, i0:i1] = np.where(nearer, edge, best[j0:j1, i0:i1])
        target[j0:j1, i0:i1] = np.where(nearer, z[k], target[j0:j1, i0:i1])
        reach_all[j0:j1, i0:i1] |= ~beyond & (d <= reach)
        road[j0:j1, i0:i1] |= ~beyond & (d <= half)
        gone[j0:j1, i0:i1] |= ~beyond & (d <= half + CLEAR_EDGE)
    bed = best >= -BED
    share = np.clip((best + BED + EASE) / EASE, 0, 1)
    share = share * share * (3 - 2 * share)
    # (the lava out of the bed; round it, as it is: level)
    hot = lava & ~bed
    new = np.where(bed, target, np.where(reach_all & ~hot, h + (target - h) * share, h))
    moved = float(np.abs(new - h).max())
    taken = lava & bed
    h[:] = new
    lava &= ~bed
    attrs &= np.where(bed, ~A_LAVA & 0xff, 0xff).astype(attrs.dtype)
    print("lava track: %d pieces on the ground, %d px, %d road points, the ground "
          "moved %.1f px at most, %d lava points under the bed" % (
              len(laid), sum(p["s"][-1] for p in laid), int(road.sum()), moved,
              int(taken.sum())))
    return road, gone, laid


def lay_landings(h, cell):
    """The TEMPORARY landings (LANDINGS) in the heights `h` (px, changed): returns the
    points raised (bool: their props removed)"""
    rows, cols = h.shape
    jj, ii = np.mgrid[0:rows, 0:cols]
    raised = np.zeros((rows, cols), bool)
    for pad in LANDINGS:
        a, b = np.array(pad["a"], float), np.array(pad["b"], float)
        way = (b - a) / np.hypot(*(b - a))
        px, py = ii * cell - a[0], jj * cell - a[1]
        along = px * way[0] + py * way[1]
        across = np.abs(px * way[1] - py * way[0])
        out = np.hypot(np.maximum(0, np.maximum(-PAD - along,
                                                along - np.hypot(*(b - a)) - PAD)),
                       np.maximum(0, across - pad["half"]))
        on = out < PAD_SIDE
        share = np.clip(out / PAD_SIDE, 0, 1)
        h[on] = np.maximum(h[on], pad["z"] + (h[on] - pad["z"]) * share[on])
        raised |= on
        print("lava track: TEMPORARY landing %s at %.0f px, %d points" % (
            pad["id"], pad["z"], int(on.sum())))
    return raised


def ribbon(piece):
    """A piece's ribbon for island.json's roads: its points every 24 px (int px), its
    two ends as they are"""
    xy = piece["xy"]
    pts = xy[::12]
    if not np.allclose(pts[-1], xy[-1]):
        pts = np.vstack([pts, xy[-1]])
    return [[int(round(x)), int(round(y))] for x, y in pts]


def low_walls(prop_types):
    """The low stone wall between the twisted ribbons' two lanes (where they are
    parted): the mountain roads' `parapet` sections, [type, x, y, scale, turn, 0]"""
    kind = prop_types.index("parapet")
    by_id = {p["id"]: p for p in pieces()}
    left, right = by_id["lw-rubans-basse"], by_id["lw-rubans-droite"]
    n = min(len(left["xy"]), len(right["xy"]))
    mid = (left["xy"][:n] + right["xy"][:n]) / 2
    apart = np.hypot(*(left["xy"][:n] - right["xy"][:n]).T)
    s = _along(mid)
    tangent, _ = _frame(mid)
    out = []
    for at in np.arange(WALL_SECTION / 2, s[-1], WALL_SECTION):
        k = int(np.argmin(np.abs(s - at)))
        # (where the two lanes stand apart: their gap at least half the wall's)
        if apart[k] < 2 * LANE_HALF + 8.0:
            continue
        turn = math.degrees(math.atan2(-tangent[k][0], -tangent[k][1]))
        out.append([kind, int(round(mid[k][0])), int(round(mid[k][1])), 100,
                    int(round(turn)) % 360, 0])
    return out


def _rise_outlines(mask, x0, y0, cell):
    """The outlines of a mask's parts (map px, closed, simplified), the biggest
    first, the small ones (RISE_MIN cells) left out"""
    from circuit_races import _outline, _simplify
    lab, count = ndimage.label(mask)
    sizes = ndimage.sum(mask, lab, range(1, count + 1))
    out = []
    for k in np.argsort(-sizes):
        if sizes[k] < RISE_MIN:
            break
        part = ndimage.binary_fill_holes(lab == k + 1)
        # (no pinch: a cell touching the rest by a corner only)
        part = ndimage.binary_opening(np.pad(part, 1), np.ones((3, 3), bool))
        loop = (_outline(part) - 1) * cell - cell / 2 + (x0, y0)
        out.append([[round(float(x), 1), round(float(y), 1)]
                    for x, y in _simplify(loop, RISE_SIMPLIFY)])
    return out


def lava_rise(h, cell):
    """The lava rising over the low lane (features.json's `lavaRise`, the group of
    lava_tower.py; hub-lava-rise.ts): the ground it floods at its high level (the
    low lane's strip and the west pool round it, where the ground is under
    RISE_HIGH: never the right lane) as polygons (map px, a cell over their edge:
    the sheet's border under the ground beside), its levels, its cycle, the low
    lane's line (the karts on it: covered), its warning lamps (on the low wall's
    ends, between the lanes), its spouts' sites"""
    by_id = {p["id"]: p for p in pieces()}
    low, right = by_id["lw-rubans-basse"], by_id["lw-rubans-droite"]
    pool = POOLS[RISE_POOL]
    px, py = CENTRE[0] + pool[0], CENTRE[1] + pool[1]
    reach = max(pool[2], pool[3]) + BANK + RISE_LANE
    x0 = math.floor((min(low["xy"][:, 0].min(), px - reach)) / cell) * cell
    y0 = math.floor((min(low["xy"][:, 1].min(), py - reach)) / cell) * cell
    x1 = math.ceil((max(low["xy"][:, 0].max(), px + reach)) / cell) * cell
    y1 = math.ceil((max(low["xy"][:, 1].max(), py + reach)) / cell) * cell
    jj, ii = np.mgrid[int(y0 // cell):int(y1 // cell) + 1,
                      int(x0 // cell):int(x1 // cell) + 1]
    xx, yy = ii * cell, jj * cell
    near, _ = cKDTree(low["xy"]).query(np.stack([xx.ravel(), yy.ravel()], 1))
    strip = near.reshape(xx.shape) <= RISE_LANE
    c, s = math.cos(math.radians(pool[4])), math.sin(math.radians(pool[4]))
    dx, dy = xx - px, yy - py
    e = np.hypot((dx * c + dy * s) / pool[2], (-dx * s + dy * c) / pool[3])
    basin = (e - 1) * min(pool[2], pool[3]) < BANK
    ground = h[jj.clip(0, h.shape[0] - 1), ii.clip(0, h.shape[1] - 1)]
    wet = (strip | basin) & (ground < RISE_HIGH)
    # (the right lane never: its strip kept out, whatever its ground)
    near_r, _ = cKDTree(right["xy"]).query(np.stack([xx.ravel(), yy.ravel()], 1))
    wet &= near_r.reshape(xx.shape) > LANE_HALF
    # (a cell over the edge: under the ground beside it, no gap)
    wet = ndimage.binary_dilation(wet) & (strip | basin)
    polygons = _rise_outlines(wet, x0, y0, cell)
    # The low lane: its line where it is under the high level (its ramps' tops dry)
    under = low["z"] < RISE_HIGH
    k0, k1 = np.flatnonzero(under)[[0, -1]]
    lane = low["xy"][k0:k1 + 1:8]
    # The lamps: on the low wall's ends (between the lanes, where they part and join)
    n = min(len(low["xy"]), len(right["xy"]))
    mid = (low["xy"][:n] + right["xy"][:n]) / 2
    apart = np.hypot(*(low["xy"][:n] - right["xy"][:n]).T)
    parted = np.flatnonzero(apart >= 2 * LANE_HALF + 8.0)
    lamps = []
    for k in (parted[0], parted[-1]):
        z = max(low["z"][k], right["z"][k])
        lamps.append([round(float(mid[k][0]), 1), round(float(mid[k][1]), 1),
                      round(float(z + RISE_LAMP), 1)])
    # The spouts: along the low lane, either side of its line
    rng = np.random.default_rng(SEED + 1)
    spouts = []
    tangent, normal = _frame(low["xy"])
    for at in np.linspace(0.08, 0.92, RISE_SPOUTS):
        k = int(at * (len(low["xy"]) - 1))
        side = rng.uniform(-LANE_HALF * 0.8, LANE_HALF * 0.8)
        p = low["xy"][k] + normal[k] * side
        spouts.append([round(float(p[0]), 1), round(float(p[1]), 1)])
    return {"polygons": polygons, "low": float(LAVA_H), "high": float(RISE_HIGH),
            "times": list(RISE_TIMES), "up": float(RISE_UP),
            "lane": [[round(float(x), 1), round(float(y), 1)] for x, y in lane],
            "laneHalf": LANE_HALF, "lamps": lamps, "spouts": spouts}


def check_rise(h, cell, groups):
    """The rising lava as features.json has it (`lavaRise` in the circuit's group):
    this module's, over the whole low lane under its high level, never on the right
    lane (its ground RISE_DRY px over it at least): (problems, report)"""
    from check_island import height_at
    problems = []
    rise = next((g.get("lavaRise") for g in groups or () if g.get("id") == "lava-works"),
                None)
    if rise is None:
        return ["lava rise: no lavaRise in features.json's lava-works group"], {}
    if rise != json.loads(json.dumps(lava_rise(h, cell))):
        problems.append("lava rise: features.json's is not this module's (export again)")
    from circuit_races import inside
    by_id = {p["id"]: p for p in pieces()}
    polys = [np.asarray(p, float) for p in rise["polygons"]]

    def covered(x, y):
        return any(inside(p, x, y) for p in polys)

    low = by_id["lw-rubans-basse"]
    lane_pts = low["xy"][low["z"] < RISE_HIGH - 1.0][::6]
    dry = [p for p in lane_pts if not covered(*p)]
    if dry:
        problems.append("lava rise: %d points of the low lane out of its polygons, first "
                        "(%.0f, %.0f)" % (len(dry), *dry[0]))
    right = by_id["lw-rubans-droite"]
    margin = min(height_at(h, cell, x, y) for x, y in right["xy"][::6]) - RISE_HIGH
    if margin < RISE_DRY:
        problems.append("lava rise: the right lane only %.1f px over the high lava" %
                        margin)
    wet = [p for p in right["xy"][::6] if covered(*p)]
    if wet:
        problems.append("lava rise: the right lane in its polygons at (%.0f, %.0f)" %
                        tuple(wet[0]))
    return problems, {"rise": "%d polygons (%d points), the lava %.0f -> %.0f px, the "
                      "right lane %.1f px over it at least; %d lamps, %d spouts" % (
                          len(polys), sum(len(p) for p in polys), rise["low"],
                          rise["high"], margin, len(rise["lamps"]),
                          len(rise["spouts"]))}


def grid_boxes():
    """The start line's place and the grid's 8 places on the straight: (the line's
    x, y, [(x, y)] the karts' places), the karts heading east (the pole on the left:
    the north side)"""
    (x0, y), _ = _abs(S1)
    lx = x0 + START
    return (lx, y), [
        (lx - GRID_FIRST - (k // 2) * GRID_ROW - (k % 2) * GRID_OFFSET,
         y + (-GRID_SIDE if k % 2 == 0 else GRID_SIDE)) for k in range(8)]


def squares():
    """The decals' squares (map px: x, y, side), one over each group of sections'
    pieces (DECAL_GROUPS)"""
    out = []
    for group in DECAL_GROUPS:
        xy = np.vstack([p["xy"] for p in pieces()
                        if SECTION_OF[p["id"]] in group])
        reach = HALF + DECAL_MARGIN
        lo, hi = xy.min(axis=0) - reach, xy.max(axis=0) + reach
        side = int(math.ceil(max(hi - lo) / 64.0)) * 64
        if side > DECAL_MAX:
            raise ValueError("lava track: a decal of %d texels" % side)
        mid = (lo + hi) / 2
        out.append((int(round(mid[0] - side / 2)), int(round(mid[1] - side / 2)), side))
    return out


def decals(seed):
    """The track's stone on the ground: [(image, entry)], a decal over each square"""
    return [decal(seed + k, square) for k, square in enumerate(squares())]


def decal(seed, square):
    """The track's stone on the ground (see the module) over a square (map px: x, y,
    side): (its image, RGBA, a texel a px; its decal entry)"""
    from PIL import Image
    rng = np.random.default_rng(seed)
    x0, y0, size = square
    n = size
    px = size / n
    yy, xx = np.mgrid[0:n, 0:n]
    x, y = x0 + (xx + 0.5) * px, y0 + (yy + 0.5) * px
    pts = np.stack([x.ravel(), y.ravel()], 1)
    best = np.full(n * n, np.inf)
    edge = np.full(n * n, -np.inf)
    along = np.zeros(n * n)
    bend = np.zeros(n * n, bool)
    grate = np.zeros(n * n, bool)
    offset = 0.0
    for piece in pieces():
        xy, s, half = piece["xy"], piece["s"], piece["half"]
        box = (pts[:, 0] > xy[:, 0].min() - half - 4) & \
            (pts[:, 0] < xy[:, 0].max() + half + 4) & \
            (pts[:, 1] > xy[:, 1].min() - half - 4) & \
            (pts[:, 1] < xy[:, 1].max() + half + 4)
        idx = np.nonzero(box)[0]
        d, k = cKDTree(xy).query(pts[idx], distance_upper_bound=half + 4)
        ok = np.isfinite(d)
        idx, d, k = idx[ok], d[ok], k[ok]
        tangent, _ = _frame(xy)
        t = (pts[idx, 0] - xy[k, 0]) * tangent[k, 0] + (pts[idx, 1] - xy[k, 1]) * \
            tangent[k, 1]
        inside = ~(((k == 0) & (t < -0.5)) | ((k == len(xy) - 1) & (t > 0.5)))
        idx, d, k = idx[inside], d[inside], k[inside]
        nearer = (half - d) > edge[idx]
        idx, d, k = idx[nearer], d[nearer], k[nearer]
        best[idx] = d
        edge[idx] = half - d
        along[idx] = offset + s[k]
        radius = np.r_[np.inf, radius_at(xy[::8]), np.inf]
        curved = np.repeat(radius < KERB_RADIUS, 8)[:len(xy)]
        curved = np.r_[curved, np.zeros(len(xy) - len(curved), bool)]
        curved = ndimage.binary_dilation(curved, iterations=12)
        bend[idx] = curved[k]
        grate[idx] = piece["grate"]
        offset += s[-1] + 1000.0
    on = np.isfinite(best).reshape(n, n)
    inner = edge.reshape(n, n)
    along = along.reshape(n, n)
    bend = bend.reshape(n, n)
    grate = grate.reshape(n, n)
    # The setts: the cells of a jittered grid of sites, a joint between two
    gi, gj = np.floor(x / SETT).astype(int), np.floor(y / SETT).astype(int)
    cols, rows = int(size / SETT) + 4, int(size / SETT) + 4
    i0, j0 = int(x0 / SETT) - 2, int(y0 / SETT) - 2
    jitter = rng.uniform(0.5 - SETT_JITTER, 0.5 + SETT_JITTER, (rows, cols, 2))
    shade = rng.integers(0, len(SETT_SHADES), (rows, cols))
    wear = rng.uniform(-1, 1, (rows, cols))
    first = np.full((n, n), np.inf)
    second = np.full((n, n), np.inf)
    site = np.zeros((n, n), int)
    for dj in (-1, 0, 1):
        for di in (-1, 0, 1):
            # (a square's far edge a site past the grid at worst: its last one)
            cj = np.minimum(gj + dj - j0, rows - 1)
            ci = np.minimum(gi + di - i0, cols - 1)
            sx = (gi + di + jitter[cj, ci, 0] + 0.5 * ((gj + dj) % 2)) * SETT
            sy = (gj + dj + jitter[cj, ci, 1]) * SETT
            d = np.hypot(x - sx, y - sy)
            nearer = d < first
            second = np.where(nearer, first, np.minimum(second, d))
            site = np.where(nearer, cj * cols + ci, site)
            first = np.where(nearer, d, first)
    rgb = np.array(SETT_SHADES, float)[shade.ravel()[site]]
    rgb *= (1 + 0.06 * wear.ravel()[site])[..., None]
    joint = np.clip(((second - first) / 2 - JOINT) / px + 0.5, 0, 1)
    rgb = rgb * joint[..., None] + np.array(JOINT_SHADE, float) * (1 - joint[..., None])
    # The grating (the foot of 9): bars across and along, dark holes, yellow bands
    # across every so often
    holes = ((np.abs((along % GRATE_PITCH) - GRATE_PITCH / 2) < GRATE_PITCH / 2 -
              GRATE_BAR / 2) &
             (np.abs((inner % GRATE_PITCH) - GRATE_PITCH / 2) < GRATE_PITCH / 2 -
              GRATE_BAR / 2))
    iron = np.where(holes[..., None], np.array(GRATE_HOLE, float),
                    np.array(GRATE_SHADE, float))
    band = (along % 64.0) < BAND
    iron = np.where(band[..., None], np.array(KERB_SHADES[0], float), iron)
    rgb = np.where(grate[..., None], iron, rgb)
    # The border: dressed blocks along the edge; hazard kerbs in the bends
    border = on & (inner <= np.where(bend, KERB_WIDE, BORDER))
    block = np.floor(along / BLOCK).astype(int)
    kerb = np.floor(along / KERB).astype(int)
    stone = np.array(BORDER_SHADES, float)[block % len(BORDER_SHADES)]
    paint = np.array(KERB_SHADES, float)[kerb % 2]
    edge_rgb = np.where(bend[..., None], paint, stone)
    gap = np.abs((along / BLOCK) % 1 - 0.5)
    lines = ~bend & ((gap > 0.5 - 0.5 / BLOCK) | (np.abs(inner - BORDER) < 0.5))
    edge_rgb = np.where(lines[..., None], np.array(JOINT_SHADE, float), edge_rgb)
    rgb = np.where(border[..., None], edge_rgb, rgb)
    # The start line (two rows of chequers across the road) and the grid's boxes
    (lx, ly), boxes = grid_boxes()
    across = y - ly
    line = on & (np.abs(x - lx) <= CHEQUER) & (np.abs(across) <= HALF - BORDER)
    chequer = ((np.floor((x - lx + CHEQUER) / CHEQUER) +
                np.floor((across + 400) / CHEQUER)) % 2) > 0
    rgb = np.where(line[..., None], np.where(chequer[..., None], 236.0, 28.0), rgb)
    half, ahead, back, wide = GRID_BOX
    for bx, by in boxes:
        # (a bar across ahead of the kart, to the east, its two sides going back)
        inside = np.abs(y - by) <= half
        front = inside & (x <= bx + ahead) & (x > bx + ahead - wide)
        sides = inside & (np.abs(y - by) > half - wide) & (x <= bx + ahead) & \
            (x > bx + ahead - back)
        rgb = np.where((on & (front | sides))[..., None], np.array(PAINT, float), rgb)
    alpha = np.where(on, np.clip(inner / px + 0.5, 0, 1), 0.0) * 255
    out = np.concatenate([rgb, alpha[..., None]], 2)
    image = Image.fromarray(np.clip(np.round(out), 0, 255).astype(np.uint8), "RGBA")
    return image, {"x": x0, "y": y0, "size": size, "fade": 0, "bare": True,
                   "smooth": True, "crisp": True}


def check(info, h, attrs):
    """An exported island's track: (problems, report). The line's rules (check_line);
    the pieces on the island: the road's flag all along them, their ground at their
    profile (STEP px at most off), no lava under them, the lava beside the low lane"""
    problems, report = check_line()
    from check_island import height_at
    cell = info["cell"]
    worst = 0.0
    lava_beside = 0
    for piece in pieces():
        keep = piece["s"] <= piece["s"][-1] - (WALL_END if piece["id"] ==
                                               "lw-rubans-sortie" else -1.0)
        xy, z = piece["xy"][keep][::8], piece["z"][keep][::8]
        ground = np.array([height_at(h, cell, x, y) for x, y in xy])
        off = np.abs(ground - z)
        worst = max(worst, float(off.max()))
        if off.max() > PROFILE_OFF:
            k = int(off.argmax())
            problems.append("lava track: %s %.1f px off its profile at (%d, %d)" % (
                piece["id"], ground[k] - z[k], xy[k][0], xy[k][1]))
        flags = np.array([attrs[int(round(y / cell)), int(round(x / cell))]
                          for x, y in xy[1:-1]])
        if (flags & A_ROAD == 0).any() or (flags & A_LAVA).any():
            k = int(np.argmax((flags & A_ROAD == 0) | (flags & A_LAVA > 0)))
            problems.append("lava track: %s off the road or on the lava at (%d, %d)" % (
                piece["id"], *xy[1 + k]))
        if piece["id"] == "lw-rubans-basse":
            _, normal = _frame(xy)
            beside = xy + normal * (piece["half"] + 2 * cell)
            lava_beside = int(sum(attrs[int(round(y / cell)), int(round(x / cell))] &
                                  A_LAVA > 0 for x, y in beside))
            low = z.min() - LAVA_H
            report["low lane"] = "%.1f px over the lava at its lowest, the lava " \
                "beside it at %d of its %d points" % (low, lava_beside, len(xy))
    report["pieces"] = "%d on the ground, %.1f px off their profiles at most" % (
        len(PIECES), worst)
    return problems, report


def views(out_dir, info=None, heights=None, attrs=None):
    """The line drawn over the crater: etape2-trace.png (the relief: an exported
    island's, else volcano_crater.py's own; the lava; the legs by kind, their heights)
    and etape2-profil.png (the lap's long section over the floor and the lava)"""
    from PIL import Image, ImageDraw, ImageFont
    k = 2
    x0, y0 = CENTRE[0] - 1400, CENTRE[1] - 1400
    x1, y1 = CENTRE[0] + 1400, CENTRE[1] + 1400
    gx, gy = np.meshgrid(np.arange(x0, x1, k), np.arange(y0, y1, k))
    if heights is not None:
        cell = info["cell"]
        h = np.asarray(heights, float)
        z = ndimage.map_coordinates(h, [gy / cell, gx / cell], order=1, mode="nearest")
        flags = ndimage.map_coordinates(np.asarray(attrs), [gy / cell, gx / cell],
                                        order=0, mode="nearest")
        hot = (flags & A_LAVA) > 0
        on_road = (flags & A_ROAD) > 0
    else:
        from volcano_crater import relief
        zero = np.zeros(gx.shape)
        z, _ = relief(gx, gy, zero, zero, zero)
        hot, depth = lava_mask(gx, gy)
        z = z - depth
        on_road = np.zeros(gx.shape, bool)
    shade = np.clip(0.75 + 0.6 * (np.gradient(z, k, axis=1) - np.gradient(z, k, axis=0))
                    / 2, 0.35, 1.3)
    rgb = np.empty(z.shape + (3,))
    rgb[:] = (88, 76, 70)
    rgb[z > FLOOR_H + 20] = (110, 92, 82)
    rgb *= shade[..., None]
    rgb[on_road] = (128, 120, 112)
    rgb[hot] = (236, 96, 24)
    img = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))
    draw = ImageDraw.Draw(img, "RGBA")
    try:
        font = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial Bold.ttf", 16)
        small = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial.ttf", 13)
    except OSError:
        font = small = ImageFont.load_default()

    def at(x, y):
        return ((x - x0) / k, (y - y0) / k)

    colours = {"ground": (60, 50, 44), "deck": (225, 170, 90), "tunnel": (20, 20, 24),
               "flight": (255, 255, 255), "wall": (0, 210, 240)}
    course = lap()
    by_deck = {d["id"]: d for d in DECK_SPECS}
    for name, kind, xy, zz, half in course:
        if kind in ("deck", "ground", "tunnel"):
            _, normal = _frame(xy)
            left, right = xy + normal * half, xy - normal * half
            fill = {"deck": (200, 150, 96, 200), "ground": (70, 62, 58, 230),
                    "tunnel": (24, 22, 24, 230)}[kind]
            if kind == "deck" and by_deck[name]["style"] == "helix":
                fill = (170, 170, 186, 150)
            draw.polygon([at(*p) for p in left] + [at(*p) for p in right[::-1]],
                         fill=fill)
    for name, kind, xy, zz, half in course:
        width = 3 if kind != "flight" else 2
        draw.line([at(*p) for p in xy], fill=colours[kind], width=width)
    # (the lanes of 7, the other one too)
    for piece in pieces():
        if piece["id"] == "lw-rubans-droite":
            xy = piece["xy"]
            _, normal = _frame(xy)
            left, right = xy + normal * piece["half"], xy - normal * piece["half"]
            draw.polygon([at(*p) for p in left] + [at(*p) for p in right[::-1]],
                         fill=(0, 150, 190, 200))
            draw.line([at(*p) for p in xy], fill=(0, 210, 240), width=2)
    (lx, ly), boxes = grid_boxes()
    draw.line([at(lx, ly - 52), at(lx, ly + 52)], fill="white", width=3)
    for bx, by in boxes:
        draw.rectangle([at(bx - 10, by - 11), at(bx, by + 11)], outline="white")
    # (the section numbers, their heights)
    done = {}
    for name, kind, xy, zz, half in course:
        n = SECTION_OF[name]
        if n in done:
            continue
        done[n] = True
        mid = xy[len(xy) // 2] if kind != "flight" else (xy[0] + xy[1]) / 2
        a, b = at(*mid)
        draw.ellipse([a - 13, b - 13, a + 13, b + 13], fill=(255, 200, 61),
                     outline=(20, 20, 20), width=2)
        draw.text((a, b), str(n), fill=(20, 20, 20), font=font, anchor="mm")
    total = sum(_along(c[2])[-1] for c in course)
    draw.text((12, 10), "Lava Works — étape 2 : le tracé figé (%d px le tour). Brun : au "
              "sol (posé), ocre : tabliers (à poser), gris : spirale, noir : tunnel, "
              "blanc : vol, cyan : mur et voie de droite" % total, fill="white",
              font=font, stroke_width=2, stroke_fill="black")
    y = 36
    for n in range(1, 10):
        legs = [c for c in course if SECTION_OF[c[0]] == n]
        length = sum(_along(c[2])[-1] for c in legs)
        z_from, z_to = legs[0][3][0], legs[-1][3][-1]
        p = legs[0][2][0]
        draw.text((12, y), "%d %s : %d px, %d -> %d (plans %d -> %d), de (%d, %d)" % (
            n, NAMES[n], length, z_from, z_to, z_from - LAVA_H, z_to - LAVA_H, p[0],
            p[1]), fill="white", font=small, stroke_width=2, stroke_fill="black")
        y += 17
    os.makedirs(out_dir, exist_ok=True)
    img.save(os.path.join(out_dir, "etape2-trace.png"))

    # The long section
    wide, tall, pad = 1700, 460, 60
    img = Image.new("RGB", (wide, tall), (250, 248, 240))
    draw = ImageDraw.Draw(img)
    kx = (wide - 2 * pad) / total
    kz = (tall - 2 * pad) / 340.0

    def to(d, v):
        return (pad + d * kx, tall - pad - (v - LAVA_H + 20) * kz)

    for level in range(0, 321, 50):
        draw.line([to(0, plan(level)), to(total, plan(level))], fill=(214, 208, 198))
        draw.text((6, to(0, plan(level))[1] - 7), "%d" % level, fill="black", font=small)
    draw.rectangle([to(0, LAVA_H), (wide - pad, tall - pad + 20 * kz)],
                   fill=(236, 120, 50))
    draw.line([to(0, FLOOR_H), to(total, FLOOR_H)], fill=(120, 100, 90), width=2)
    shades = {"ground": (90, 70, 60), "deck": (200, 110, 40), "tunnel": (30, 30, 36),
              "flight": (120, 120, 120), "wall": (0, 170, 210)}
    done = 0.0
    last = None
    for name, kind, xy, zz, half in course:
        s = done + _along(xy)
        draw.line([to(d, v) for d, v in zip(s, zz)], fill=shades[kind], width=4)
        n = SECTION_OF[name]
        if n != last:
            draw.line([to(s[0], LAVA_H - 20), to(s[0], plan(320))], fill=(170, 165, 155))
            draw.text((to(s[0], 0)[0] + 4, pad - 30), str(n), fill="black", font=font)
            last = n
        done = s[-1]
    for d in range(0, int(total), 500):
        draw.text((to(d, 0)[0] - 10, tall - pad + 24), "%d" % d, fill="black",
                  font=small)
    draw.text((pad, 6), "Lava Works — profil en long du tour depuis la ligne : %d px "
              "(hauteurs au-dessus de la lave, échelle x %.1f ; trait brun : le fond du "
              "cratère)" % (total, kz / kx), fill="black", font=font)
    img.save(os.path.join(out_dir, "etape2-profil.png"))


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    sys.path.insert(0, here)
    argv = sys.argv[1:]
    out_dir = None
    if "--views" in argv:
        k = argv.index("--views")
        out_dir = argv[k + 1]
        del argv[k:k + 2]
    island = "--plan" not in argv
    argv = [a for a in argv if a != "--plan"]
    base = argv[0] if argv else os.path.join(here, "..", "..", "src", "assets", "hub",
                                             "island1")
    if island:
        from check_island import load
        info, heights, attrs, _, _ = load(base)
        problems, report = check(info, np.asarray(heights, float), attrs)
    else:
        info = heights = attrs = None
        problems, report = check_line()
    for key, value in report.items():
        print("%s: %s" % (key, value))
    for name, kind, xy, z, half in lap():
        print("  %-18s %-6s %5d px  (%d, %d, %.0f) -> (%d, %d, %.0f)" % (
            name, kind, _along(xy)[-1], xy[0][0], xy[0][1], z[0], xy[-1][0], xy[-1][1],
            z[-1]))
    if out_dir:
        views(out_dir, info, heights, attrs)
        print("views: %s" % out_dir)
    for problem in problems:
        print("PROBLEM: %s" % problem)
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()
