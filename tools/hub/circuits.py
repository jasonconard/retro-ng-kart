"""
The circuits laid into the island, to drive around them in the hub: a circuit's own
relief (its heightmap), grounds (its road), lava, water and props, stamped once into
the island's grid (island1_map.py --export calls stamp_circuits after finalize), the
island's ground blended into it around its square, and its road as a wide ribbon.

A circuit built by tools/build_circuits.py (`built`: its spec in tools/circuit_specs.py)
has no module of its own: its centerline is the spec's straight segments, its map has
no light baked in and no relief (no heightmap: flat) but its void's (Lava Works: its
lava a little under its track; Valhalla: the void under its track, its water here;
their heightmaps', laid as the other circuits'). A flat circuit on a slope
(`tilt`) is laid on the plane fitted to the island's ground round its square (a gentle
incline instead of a cut and a fill); `keep_roads`: the island's roads near its square
keep their ground where it is eased into the island's (fin["roads_kept"]); `spill`: its
biome spilt round its square, a noisy edge; `swept`: no weather's cover (snow) on its
ground (its decal's `swept`); `sprites`:
its own sprites' hub types (as SPRITE_TYPES, for this circuit only), `facing`: those
of its sprites turned toward the track; `lake`: its water (a void's) rounded and
made uneven into a lake, its ground left round it.

A circuit drawn by its own script with no light baked into its map (`unlit`: Neon
Harbour's tiles, tools/harbour_map.py, its centerline that script's `centerline`): its
ground as it is. A circuit at the sea (`sea`): set at `base` px (its water, WATER_SURFACE
under it, at the sea's level), its water kept up to its square's sides (none filled in:
its open water joins the island's sea) and flagged the sea's; `deck`: its bridge over its
own water, the water going on under it (the island's bridges' decks: both bits, the kart
rolls on the deck, the engine draws the water under it), its spans as the island's
`bridgedeck`, level, its ramps up to it on its relief's band; `headings`: its models
turned the way their `rotation` says (map degrees: 0 east, 90 north) as hub types and
variants; `boxes`: its buildings (boxes, by their facade's name) as hub types at their
size, cut into pieces along their long side; `kit`: its race's own pieces
(HARBOUR_KIT: Neon Harbour's containers the road goes through, its bridge over its
deck in place of the island's spans, its exit gantry, its booths and its roundabout's
anchor, its race's models at the map's size), its parked cars Toit Néon's
(VARIANT_TYPES).

An arena (`arena`: no track, its floor all drivable) keeps the island's roads through
its square: its own relief cut down along them (a gate through its rim), their ribbons
laid on it.

A circuit's map is turned by `turns` quarter turns clockwise and its top-left corner
put at (x0, y0) island px (multiples of the 16 px cell). Its heights are relative to
its own borders (ZERO_LEVEL: 0), set on the island's ground there (the median of the
island's heights around the square).
"""

import json
import math
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree

from footings import facet_heights
from forest_relief import dig_share, forest_hills
from valhalla_crater import crater, lay_crater, on_ledges
from valhalla_gate import shape_gate
from valhalla_slabs import slab_ground
from frost_run import RUN_TYPES, flatten_turns, lay_run
from local_random import local_uniform
from ninja_castle import (CASTLE_TYPES, castle, lay_castle, off_spur, relief,
                          ribbon_on_floors, spin)

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
ASSETS = os.path.join(ROOT, "src", "assets")

#: The circuits' heightmaps: grey 128 is 0 (src/app/engine/world/terrain.ts)
ZERO_LEVEL = 128
#: The island's ground blends into the circuit over this many cells around its square
BLEND = 20
#: A circuit's bridge (`deck`): its deck level this far beyond its spans' ends (px: a
#: cell, the grid's interpolation never tilting the ground under a span's end), its
#: ramps beyond (no step onto it, check_island.py DECK_STEP)
DECK_LEVEL_PAD = 16
#: A circuit's biome spilt round its square (`spill`): its noisy edge's features (cells)
SPILL_FEATURE = 6
#: Water and lava this close to the square's sides (cells) are filled in (they would
#: stop at the side)
EDGE_FILL = 8
#: Below the circuit's water's bed (its relative height): its surface (px)
WATER_SURFACE = -5.0
#: Props: the circuit's types -> the hub's (its sprites as low-poly props too)
MODEL_TYPES = {"palm": "palm", "tree": "oak", "bush": "bush", "rock": "rock",
               "boulder": "boulder", "basalt": "basalt", "spire": "spire",
               "temple": "temple", "hut": "hut", "torch": "torch",
               # (Cratère's: its cover, its banners as torches)
               "cactus": "cactus", "crate": "crate", "barrel": "barrel",
               "banner": "torch",
               # (Patinoire Glacier's: frozen pines, snowy boulders, its ice-block
               # pillars as pale boulders, its crystals as spires, its chalet; its
               # boards as fence sections, its walls, string lights and goals left out)
               "ice-pine": "snowpine", "ice-boulder": "boulder", "ice-block": "boulder",
               "ice-crystal": "spire", "ice-cabin": "cottage", "ice-igloo": "igloo",
               "ice-snowman": "snowman",
               # (Dojo Sakura's: its cherry trees; its halls, gate, bell pavilion,
               # pagoda, torii and stone lanterns: VARIANT_TYPES; its walls and bamboo
               # fences as sections: WALL_TYPES; its strings of lanterns, the skirts
               # of its stage and decks, its bridge left out: the relief carries them)
               "dojo-sakura": "sakura",
               # (Dédale Ninja's: its cherry trees and pines; its stone lanterns:
               # VARIANT_TYPES; its walls, gates, galleries, keep and banners laid by
               # ninja_castle.py)
               "castle-sakura": "sakura", "castle-pine": "pine"}
#: The hub's types built from an arena's own models (world/props/, their front at the
#: hub's +y): the map's rotation (the way they face: 0 east, 90 south) turned into the
#: hub's (0: their front to the north); a circuit's type too (VARIANT_TYPES)
FACING_TYPES = {"igloo", "snowman", "dojo-hall", "rooftop-stairwell"}
#: The circuit's types whose model runs along the map's rotation (the hub model's x)
ALONG_TYPES = {"dojo-torii"}
#: The hub's types drawn in variants (PARTS in hub-props.ts: a bit of the instance's
#: hue per variant): the circuit's type -> (hub type, its variant, or a function of
#: the map's model giving it)
VARIANT_TYPES = {
    # (Dojo Sakura's dojo hall, side halls, gate, bell pavilion, pagoda and torii)
    "dojo-hall": ("dojohall", lambda m: 8 if m.get("bell") else 4 if m.get("gate")
                  else 1 if m["size"][0] >= 200 else 2),
    "dojo-pagoda": ("dojohall", 16),
    "dojo-torii": ("dojohall", 32),
    # (its stone lanterns; its walls' and bamboo fences' sections: WALL_TYPES)
    "dojo-toro": ("dojowall", 2),
    # (Dédale Ninja's castle's stone lanterns: Dojo Sakura's)
    "castle-toro": ("dojowall", 2),
    # (Toit Néon's parked cars (pink for the warm paints, teal for the others), its
    # concrete barriers, AC units and neon lamp posts: neon_rooftop.py's `roofprop`
    # variants, at the map's size (VARIANT_SCALES); its vents and cones left out, its
    # walls the relief's)
    "rooftop-car": ("roofprop", lambda m: 2 if _warm(m.get("color", "#7a1f3a")) else 4),
    "rooftop-barrier": ("roofprop", 8),
    "rooftop-ac": ("roofprop", 16),
    "rooftop-lamp": ("roofprop", 32),
    # (its stairwell (its door the map's front: FACING_TYPES), water tower and radio
    # masts on its deck: `roofgear`'s variants; those off its deck left out, _roof)
    "rooftop-stairwell": ("roofgear", 1),
    "rooftop-water-tower": ("roofgear", 2),
    "rooftop-antenna": ("roofgear", 4),
    # (Neon Harbour's parked cars: Toit Néon's, pink for the warm paints, teal for the
    # others; on its parking's asphalt, check_island.py ON_ROAD_VARIANTS)
    "parked-car": ("roofprop", lambda m: 2 if _warm(m.get("color", "#7a1f3a")) else 4),
}
#: The hub's scale (%) of a VARIANT_TYPES model at the map's size (the hub's model
#: smaller than the circuit's), else 100 / HUB_PROP_SCALE: the car 22 px long, the
#: barrier 20, the AC unit 17, the lamp post 22 px high; the stairwell 40 px long, the
#: water tower 35 px high, the radio mast 55 px
VARIANT_SCALES = {"rooftop-car": 131, "rooftop-barrier": 111, "rooftop-ac": 110,
                  "rooftop-lamp": 95, "rooftop-stairwell": 110,
                  "rooftop-water-tower": 115, "rooftop-antenna": 110,
                  "parked-car": 131}
#: Neon Harbour's circuit pieces (`kit`): its race's own models (world/props/harbour.ts)
#: as `harbourkit`'s variants, at the map's size (100 / HUB_PROP_SCALE %), along their
#: model's x: its containers the road goes through by their paint (`harbourtunnel`'s
#: variants, their length the model's, hub-props.ts HARBOUR_TUNNELS: a type of their
#: own, the heaviest pieces), its bridge over the level of its deck (in
#: place of the island's `bridgedeck` spans: its length hub-props.ts HARBOUR_BRIDGE),
#: its exit gantry (its span HARBOUR_GATE_SPAN), its gate booths, its roundabout's
#: anchor (island.ts SOLID_VARIANTS: their walls, railings, feet)
HARBOUR_KIT = {"container-tunnel": {"#c0392b": (1, 180), "#2471a3": (2, 160),
                                    "#d35400": (4, 170), "#1e8449": (8, 160)},
               "harbour-bridge": (16, 226), "exit-gate": (32, 220), "gate-booth": 64,
               "roundabout-monument": 128}
#: Neon Harbour's stacks of containers (its boxes of a `container-<paint>` facade, all
#: 128 x 52 px, 32 high as its race draws them): `harbourbox`, in its race's own
#: facade textures (hub-props.ts HARBOUR_BOX), the variant by its paint, along the
#: box's long side
HARBOUR_BOXES = {"red": 1, "blue": 2, "green": 4, "orange": 8}
#: Its container ship (`harbourship`, hub-props.ts HARBOUR_SHIP): its race's model at
#: `scale` times its size (a hull 1 560 x 270 px, its deck 72 px over the sea, its
#: containers 120 x 30 x 30 px, about the race's stacks), moored along its west quay:
#: its middle at race x `x`, its hull's quay side `gap` px off the quay's edge (race
#: y `quay`; its bridge's wings, 9 px wider, clear of it too), its hull `beam` model
#: units either side of its axis; in the island's sea west of the square, its bow
#: south (check_island.py SHIPS: all of it on the water). Its gantry cranes (`harbourcrane`, hub-props.ts HARBOUR_CRANE):
#: its race's model at its place and rotation (the boom's way), its legs on the rails
#: painted 60 px apart on its quays, stretched up and out over the ship (its trolley and
#: container not: hub-props.ts HARBOUR_CRANE load, over the quay); its stern raised
#: over its highest containers (HARBOUR_SHIP raise)
HARBOUR_SHIP = {"scale": 3.0, "beam": 45, "x": 720, "quay": 1424, "gap": 22}
#: A raised arena's building (`roof`): its façades, `roofshell`'s variants
#: (hub-props.ts roofShellParts, front +y outward, its top at the deck's edge, its face
#: carried down under the ground): its sections (two patterns of lit windows, drawn
#: by position: local_random) along each side, a pillar on each corner; a section's
#: length (px, scale 100) and the façade's reach out from the deck's last ring of
#: points (px: past the ring of ground points beyond it, the walls' one cell of slope
#: hidden behind); no section across its ramp (out to its walls' inner face either
#: side, ROOF_RAMP_WALL). Each side laid in runs of one level (the deck's at its
#: ring's points, a step's one cell of slope given to the higher level: its top over
#: the step, no slope seen): whole sections centred on a point of their level, a half
#: section (`half`, 16 px) where a run's length is odd
ROOF_SHELL = {"type": "roofshell", "sections": (1, 2), "corner": 4, "half": 8,
              "length": 32, "reach": 19.5}
#: A raised arena's tower (`roof` with a `door`): `roofspire`'s variants (hub-props.ts
#: roofSpireParts): its body under the façades (at its middle: its faces at the
#: façades' less a little, from under their face down past the ground; a landmark),
#: its main door (on the façade, its front +y outward, at the ground's level); the door
#: taking the kart up within `trigger` px in front of it, put back `out` px in front of
#: it coming down; on the deck (the arena's map px), where it arrives (by the
#: stairwell, facing the deck's middle) and the stairwell's door taking it down
ROOF_SPIRE = {"type": "roofspire", "body": 1, "door": 2, "trigger": 22, "out": 72,
              "arrival": (816, 856), "exit": (876, 920)}
#: A raised arena's ramp's walls (`roofshell` 16, hub-props.ts roofShellParts): along
#: each side of its ramp, sections `length` px long leaning with it (island.ts
#: SLOPED_PROPS: the grade and a lift in their hue over `span`), their origin on the
#: ramp `origin` px from its centreline (its ground the ramp's there), a concrete
#: parapet from `inner` px, the wall's top and face out to `outer` px, its face
#: carried down under the ground: the ramp raised level to them (every point of a
#: facet reaching within `inner` px), its one facet of slope down to the ground
#: behind their face (the 16 px grid's facets ~19 px across the ramp's way, twice)
ROOF_RAMP_WALL = {"bit": 16, "span": 32, "length": 32, "origin": 34, "inner": 37,
                  "outer": 77.5}
#: A sloped prop's hue codes (island.ts, mountain_roads.py): its grade (hundredths)
#: plus SLOPE_ZERO, plus SLOPE_CODES times its lift (tenths of px) plus LIFT_ZERO
SLOPE_ZERO, SLOPE_CODES, LIFT_ZERO = 64, 128, 32


def _warm(color):
    """A paint more red than blue"""
    return int(color[1:3], 16) > int(color[5:7], 16)
#: Walls: the circuit's types laid as sections of a hub type along their points ->
#: (hub type, its variant, a section's length: model units)
WALL_TYPES = {"dojo-wall": ("dojowall", 1, 24), "dojo-bamboo": ("dojowall", 4, 16)}
#: Fences: the circuit's types laid along their points as sections (FENCE_SECTION) of
#: the hub's types: a wooden fence; the rink's boards, thicker for the karts than they
#: look, so that none drives its body into them
FENCE_TYPES = {"fence": "fence", "ice-boards": "rinkboard"}
#: sprite -> (hub type, hub scale %[, its variant])
SPRITE_TYPES = {"fern": ("fern", 70), "hibiscus": ("flowers", 90),
                "bamboo": ("bamboo", 70), "tiki": ("tiki", 67), "lantern": ("torch", 67),
                # (Forêt Potage's giant carrots and broccoli trees: soup_forest.py's
                # `soupprop` variants, its red toadstools the forest's `mushroom`; at
                # its sprites' height, 24 and 28 px)
                "carrot": ("soupprop", 60, 2), "broccoli": ("soupprop", 50, 4),
                "mushroom": ("mushroom", 72),
                # (Circuit Tina's chequered flags and tyre stacks: tina_ring.py's
                # `tinaprop` variants, at its sprites' size, 20 and 12 px)
                "flag": ("tinaprop", 89, 4), "tires": ("tinaprop", 67, 2)}
#: A fence section's length (model units: the hub's "fence" model)
FENCE_SECTION = 16
#: An arena's gates: its relief cut down to its floor's level within this of the
#: island's roads (px, from their centre), rising this much a px beyond
GATE_HALF = 40
#: A track's props kept this far from the island's roads crossing its square (px from
#: their centre: their half and a margin)
ISLAND_ROAD_CLEAR = 36
GATE_SLOPE = 0.7
#: The props drawn HUB_PROP_SCALE bigger in the hub: the circuit's at their own size
HUB_PROP_SCALE = 1.5

CIRCUITS = [
    {
        "id": "volcano-jungle",
        "x0": 23760, "y0": 8704, "turns": 1,
        # The road's half width (map px: the circuit's HALF + CURB)
        "road_half": 52,
        # Biomes: within `volcano_radius` of the volcano (circuit px) the volcano's
        "volcano_radius": 520,
        # (raced on the island, under a dome: circuit_races.py; its volcano's crater
        # and lava streams the island's lava, its eruptions left to its map apart)
        "island_race": {"margin": 72},
    },
    {
        # Cratère: its start on the east of its floor, a spur road east out of the bowl
        # through a gate in its rim to the desert's junction (island1_map.py)
        "id": "crater-arena",
        "x0": 14960, "y0": 14272, "turns": 3,
        "road_half": 26,
        "arena": True,
        "biome": "desert",
        # Its rim's crest (from its centre, map px), eased down into the island's
        # ground over `apron` px around; its ground drawn up to the crest
        "rim": 360, "apron": 480,
        # Its red rocks and spires: the hub's red sandstone tints (PROP_TINTS,
        # hub-props.ts)
        "tints": {"rock": 2, "boulder": 2, "spire": 1},
        # (its Bataille played on the island, under a dome on its rim's crest, its
        # inner slopes in play: arena_battles.py)
        "island_battle": {"dome_radius": 360},
    },
    {
        # Patinoire Glacier: its rink at the foot of the snowy mountains south of
        # their frozen lake, half turned (its start north-east of its middle); a spur
        # road from the north gap in its boards up through a gate in the glacier's
        # walls to the mountain road's end (island1_map.py)
        "id": "ice-arena",
        "x0": 18576, "y0": 6064, "turns": 2,
        "road_half": 26,
        "arena": True,
        "biome": "snow",
        # Its glacier's crest (the walls' top, from its centre), eased into the
        # mountain's ground over `apron` px (short of the river to the east)
        "rim": 380, "apron": 360,
        # Its snowy boulders and ice blocks: the hub's pale bluish white (PROP_TINTS),
        # its ice crystals (spires) ice blue, all of them (`tint_all`: not only the
        # coloured ones)
        "tints": {"boulder": 1, "spire": 2},
        "tint_all": True,
        # Its rink's red centre line taken off its ground, from board to board along
        # the spur road's way in (a bright red band up the middle of the road and the
        # centre's ramps otherwise; its goal creases' orange kept); decal px, once
        # turned (x0, y0, x1, y1)
        "erase_red": [(372, 200, 396, 568)],
        # (its Bataille played on the island, under a dome on its glacier's crest, the
        # walls' top: arena_battles.py; its respawn ring inside its boards, 179 px from
        # its middle at the nearest: on them, a kart put back stood in the fence)
        "island_battle": {"dome_radius": 380, "ring": 0.55},
    },
    {
        # Dojo Sakura: its walled temple courtyard in the sakura hills, between the
        # road from the city and the river, a quarter turned (its gate west, facing
        # the road; its dojo hall east); a spur road from the road to the gate
        # (island1_map.py)
        "id": "dojo-arena",
        "x0": 5008, "y0": 5696, "turns": 1,
        "road_half": 26,
        "arena": True,
        "biome": "sakura",
        # Its flat courtyard: no crest, the island's ground eased to it over `apron`
        "rim": 380, "apron": 300,
        # Its ground drawn up to its walls (`yard`: half its courtyard's square, from
        # its centre, map px), the island's beyond
        "yard": 292,
        # (no wild grass of the sakura hills on its raked gravel and paving)
        "bare": True,
        # (its pond's koi, lily pads and petals are water too: no lava)
        "water_all": True,
        # (its Bataille played on the island, under a square dome on its walls (286 px
        # from its middle), out to its yard's edge: its gate shut, arena_battles.py)
        "island_battle": {"dome_square": 292},
    },
    {
        # Forêt Potage: its forest track north-west of its soup kitchen (its former
        # site, the crossroads of the roads to Valhalla and to Frost Peak, where
        # soup_forest.py dresses it: the great pot just off the square's south-east
        # corner), half turned (its start on its east side, heading south); a spur
        # road from the road to Valhalla west to the track just before its start
        # (island1_map.py). Its map flat (no heightmap), set on the forest floor; its
        # relief here drawn for the island only (`hills`, forest_relief.py: map px
        # before it is turned): level on its starting grid, a first rise up its north
        # side, a dip in the notch, up the knoll of its north-east corner, down its
        # east side to the dell of its south side, back up to its start; a wooded
        # knoll in its middle, the knoll's top and the dell's bottom off the track
        "id": "soup-forest",
        "x0": 8720, "y0": 6416, "turns": 2,
        # (the circuit's half and its edge's 4 px)
        "road_half": 50,
        "built": True,
        "biome": "forest",
        "hills": {
            # (x, y on the centerline, the track's height px there)
            "profile": [(170, 800, 0), (190, 640, 0), (215, 480, 0), (250, 350, 4),
                        (450, 165, 24), (715, 235, 24), (990, 180, 52), (1070, 190, 54),
                        (1135, 400, 30), (950, 630, 6), (1110, 870, -17),
                        (950, 1100, -24), (700, 1075, -34), (440, 1130, -20),
                        (200, 1000, -6), (150, 900, 0)],
            # (x, y, height px, radius px)
            "mounds": [(930, 350, 62, 130), (690, 960, -14, 100)],
            # (x, y, height px, its flat top's radius, its foot's radius px: the
            # knoll in the loop's middle, the great soup pot on its level top,
            # potage_forest.py)
            "plateaus": [(590, 580, 42, 105, 250)],
            # (the track dug this far under its verges, px: the grass a little over
            # the road all round the lap)
            "dig": 9.0,
        },
        # Its anti-gravity corner, the island's own (its race's map has none): the
        # corner of its dell (map px: the centerline's vertex), rounded by an arc of
        # `radius` px between `lead` px of its two straights, banked on its outer side
        # (island_zones; painted on its decal, level, no prop on it)
        "anti_gravity": [{"corner": (896, 1152), "radius": 120, "lead": 90,
                          "half": 46, "curb": 4, "angle": 85, "flat": 0.3}],
        # (thick grass all over its square and round it: hub-grass.ts, the least
        # share of the clumps kept)
        "lush": 1.0,
        # (a striped curb, green and cream, painted along the inner edge of these
        # corners, map px: the centerline's vertices; _paint_kerbs)
        "kerbs": [(1024, 160), (1152, 448), (1120, 896)],
        # (raced on the island itself, under a dome, not on its map apart:
        # circuit_races.py writes its race to races.json; `margin`: the dome's wall
        # this far beyond its road's edge, px)
        "island_race": {"margin": 72},
    },
    {
        # Circuit Tina: its racetrack in the meadow north of the crossroads where the
        # roads from the village, Retro City and the Soirée de Gala meet (its former
        # site, its flags, tyre walls and billboards still there), half turned (its
        # start straight along its south side, heading west, seen from the road); a
        # spur road from the road to the village north to the track just before its
        # start (island1_map.py); its grandstand, timing tower and pits along that
        # straight (tina_ring.py). Flat (no heightmap): set on the meadow. Drawn by
        # its own script (tools/tina_map.py: its centerline its spline's; its three
        # anti-gravity sections, curled walls in the race, lie flat here: their blue
        # road and neon painted on its map, the hub drives them flat)
        "id": "tina",
        "x0": 5888, "y0": 10976, "turns": 2,
        # (the circuit's half and its edge's 4 px)
        "road_half": 60,
        "built": True,
        "biome": "meadow",
        # Its walled stands (the map's buildings: boxes) as the hub's grandstands: hub
        # type, variant, model length (matched to the box's long side), facing the track
        # (its start straight's stands and its pits' box left out: tina_ring.py lays
        # the venue's covered grandstand and pits there)
        "buildings": ("tinastand", 1, 76),
        "skip_facades": ("stand", "pits"),
        # (raced on the island, under a dome: circuit_races.py; its curled walls the
        # island's own, features.json)
        "island_race": {"margin": 72},
    },
    {
        # Frost Peak: its mountain run on the slope below the pass (its former site,
        # where frost_pass.py dresses its high-altitude station: the observatory up the
        # bowl north of the pass), not turned (its start on its col in the north-west,
        # heading east, the pass up behind its northern ridge; its hairpins down the
        # east, its fir forest, tunnel and cliff in the south, its torrent in the gorge
        # along its south-east, the gallery back up its west side); a spur road from
        # the pass straight down to the col, ~130 px before its start, cut through the
        # ridge (`cut`, island1_map.py). Drawn by its own script (tools/frost_peak_map.py:
        # its centerline its CONTROL points' spline, its light baked into its map), its
        # relief laid with it (its precise heightmap), fitted to the slope (`fit`). Its
        # square's east side where the former one's was (128 px further west than its
        # site's square: its bigger map, the hamlet east of it and its ground kept)
        "id": "frost-peak",
        "x0": 15808, "y0": 5344, "turns": 0,
        # (the circuit's HALF and CURB)
        "road_half": 45,
        # (its road: the grounds' full speed, red 255, its ice patches included; the
        # green is its grip)
        "road_red": True,
        # Its relief set on the island's ground round its square: its border's heights
        # fitted to the island's there (least squares: a level and a tilt north to
        # south), this share of the tilt kept (the climb back up the gallery gentler,
        # its lacets across the slope as they are), the rest eased by the ring
        "fit": 0.5,
        # (its lowest point, its torrent's floor, this high over the sea at least, px)
        "floor": 12,
        # (its border's ridges and gullies blurred out into the ring: cells)
        "smooth": 5,
        # (its torrent at the gorge's floor, sloping with the tilt: its water at its
        # own height, not levelled; cut short of the square's sides, EDGE_FILL)
        "torrent": True,
        # (the sheer drop of its cliff into the gorge: its lone corner points eased)
        "despike": 50,
        # (the road up to the pass and on to Patinoire Glacier, round its north-west and
        # north-east corners, keeps its ground: island1_map.py's roads_kept)
        "keep_roads": True,
        "biome": "snow",
        # (its snow spilt round its square, a noisy edge, on the bare rock of the slope)
        "spill": 16,
        # (its piste seen when it snows: no cover of snow on its ground, hub-decals.ts)
        "swept": True,
        # Its spur road cut into its relief and the ring (the ground along it set to a
        # straight grade from the road at the pass to the track: within `half` px of
        # its centreline, its sides sloping `side` px per px back to the ground; the
        # profile eased into the road it leaves over `join` px)
        "cut": {"half": 40, "side": 1.2, "join": 96},
        # Its models as the hub's: its chalets the mountain's (`chalet`, snowed roof),
        # its piste poles Frost Peak's snow poles (`frostprop` 2), its grey spires the
        # hub's; scale %, variant (frost_run.py lays its tunnels, nets, banners, finish
        # banner and chairlift)
        "models": {"ice-cabin": ("chalet", 100, 1), "frost-pole": ("frostprop", 90, 2)},
        # (its firs marked as its own, `snowpine` 1: those of its forest standing on its
        # piste, dodged as in its race)
        "marks": {"snowpine": 1},
        "run": True,
        # (raced on the island, under a dome: circuit_races.py; its banks features.json
        # `walls`, its tunnels open cuttings under their vaults; its racing line moved
        # toward the inside of its tight bends, the AIs' lanes closed there, `hug`:
        # (x, y), reach, px: its three hairpins down the east, the hairpin west of the
        # gorge and the bend after it along the forest's edge, the hairpin over the
        # gorge and its way out, the bend into the gallery; at 200cc a kart took them
        # wide, off the road, up a bank, into the firs or down into the gorge, and was
        # carried back; a kart not drifting them, slow to turn, ran out of its
        # hairpins in the east into the bank outside, into the firs out of the bend)
        "island_race": {"margin": 72,
                        "hug": [((1146, 351), 110, 16), ((774, 495), 110, 16),
                                ((1133, 644), 110, 16),
                                ((424, 975), 150, 14), ((466, 1070), 120, 16),
                                ((785, 1245), 110, 16),
                                ((735, 1295), 110, 16), ((225, 1215), 150, 12)]},
    },
    {
        # Dédale Ninja: its Japanese castle in relief (tools/ninja_castle_map.py: a stone
        # base in its moat, four floors, the keep's pavilion on top) south of its hidden
        # village (its former site, on the road from Dojo Sakura's bend to Valhalla,
        # where ninja_village.py dresses it: the training yard and the koi pond's
        # garden just north of the square), between the road from the city (west),
        # Dojo Sakura (south) and the river (east), in the old maze's square; turned
        # half round (its court and start in the north, toward the village, heading
        # west; its chute of roof tiles down its north-east face); a spur road from the
        # village's crossroads down between the yard and the garden, over the moat on a
        # causeway into the court (island1_map.py), on to the track beside its start
        # (`link`). Its relief laid with it (its precise heightmap), its floors
        # terraces on the island's points, its moat the island's water, its walls,
        # roofs, galleries, gates, keep and banners as the hub's (ninja_castle.py)
        "id": "ninja-maze",
        "module": "ninja_castle_map",
        "x0": 5584, "y0": 4224, "turns": 2,
        # (the circuit's HALF and CURB, its court's wider)
        "road_half": 35,
        # (its ribbon its lane only, HALF: the facets under it are its road's own
        # floor, ninja_castle.py relief; its curb's would reach a facet up a wall or
        # down a floor's face where its lane runs along them)
        "ribbon_half": 30,
        # (its road: the grounds' full speed, red 255; the green is its grip)
        "road_red": True,
        "biome": "sakura",
        # (eased into the island over `blend` cells only: short of the road from the
        # city)
        "blend": 9,
        # (its spur road's way down from the village to its court eased over longer:
        # map px, as island1_map.py's NINJA_ROAD, NINJA_STREET, NINJA_GATE; its half
        # width px (the road's meanders), cells)
        "ramp": ([(5985, 3637), (6287, 4030), (6287, 4352)], 90, 38),
        # (its spur road on from its end in the court down to the track, 70 px past its
        # start (the race heads west): map px, its half the island's roads')
        "link": ([(6318, 4396), (6372, 4436)], 26),
        # (its moat 3 cells from the square's sides: its water kept up to 2)
        "edge_fill": 2,
        # (no wild grass of the sakura hills on its roofs, gravel and paving: its
        # lawns painted on its map)
        "bare": True,
        "castle": True,
        # (raced on the island, under a dome: circuit_races.py; its floors the island's
        # terraces)
        "island_race": {"margin": 72},
    },
    # (Lava Works: no longer laid into the island, its causeway over a lava lake at
    # the volcano's eastern foot gone; its race goes into the volcano's crater, its
    # terrain laid first: volcano_crater.py; its map apart stays the game's)
    {
        # Valhalla: its track of rune slabs in the taiga's valley south-west of the hall
        # of the fallen (its former site, the corner of the roads from Dédale Ninja and
        # from the Forêt Potage, where valhalla_hall.py dresses it: the hall up the
        # slope north of the corner, the longship between the corner and the square),
        # a quarter turned (its spectral forest east, toward the road; its void west,
        # down the valley; its start at its north-east corner, heading south); a spur
        # road from the road down to the Forêt Potage west to the track's corner, just
        # before its start (island1_map.py). Its relief laid with it (its heightmap:
        # the void 4 px under the slabs, the karts fall into it), set on the valley's
        # median: its void the island's water (its colours blue: a lake, a kart falling
        # in fished out as in the race), its slabs a causeway across it
        "id": "valhalla",
        "x0": 9984, "y0": 4160, "turns": 1,
        # (the circuit's half and its edge's 4 px)
        "road_half": 50,
        "built": True,
        # (its crater's dark rock, a biome of its own: its ground's look, its mist)
        "biome": "helcrater",
        # (its spectral trees as the hall's (nordprop 32), its runestone lamps as its
        # runestones (nordprop 1): at its sprites' size, 24 and 14 px)
        "sprites": {"tree": ("nordprop", 65, 32), "lamp": ("nordprop", 78, 1)},
        # Its crater (valhalla_crater.py; map px before it is turned): the track's
        # height along its lap (level on its starting grid and at the gate, up its
        # east side to the high causeway of its first notch, down and up again round
        # the peak), the rock peak in the loop's middle (x, y, height px, its level
        # top's radius, its foot's radius px), lone rocks in the lake (x, y, height
        # px, radius px); its lake, its cliffs and its wall drawn there
        "crater": {
            # (the island's own lap's, `detour`, along its figure of eight: its
            # grid and its east corner level, the high level from there over the
            # first bridges to the north side, down the north-west arc to the low
            # level, level over the low bridges, up the last ramp to the grid)
            "profile": [(205, 300, -2), (184, 250, 0), (192, 192, 0), (300, 176, 0),
                        (640, 128, 38), (790, 171, 62), (840, 185, 64),
                        (960, 220, 64), (1088, 256, 64), (960, 576, 64),
                        (128, 640, 65.5), (143, 692, 65.5), (170, 790, 54),
                        (226, 985, 20), (256, 1088, 16), (308, 1090, 16),
                        (360, 1091, 12), (600, 1096, -24), (738, 945, -24),
                        (476, 298, -25.3), (430, 302, -25.3)],
            # (a sheer piton in the lake's middle: the lap's two tunnels bored through
            # it, one over the other under the hall; its level top high over the upper
            # one: the hall's stone footing, 87 px deep under it, clear of its vault)
            "peak": (600, 604, 206, 108, 140),
            # (its lake's tint, sRGB: a spectral green, island.json's waterTints)
            "lake_tint": (64, 214, 146),
            # (its spur road bored under its wall: the tunnel of the underworld,
            # valhalla_gate.py; without it, the wall cut down along the road)
            "tunnel": True,
            "stacks": [(860, 760, 60, 70), (420, 760, 38, 55), (806, 352, 46, 56)],
        },
        # (the crater's height: the island's ground where its spur road leaves the
        # road down to the Forêt Potage, island px: the gate through its wall level)
        "base_at": (11694, 4320),
        # The island's own lap (a player's drawing; its race keeps its ring): a
        # figure of eight on two levels (valhalla_detour.py). `lap`: its vertices (map
        # px, a closed loop in the lap's direction; a third number: the corner there
        # rounded by an arc of that radius, px); `passages`: its two straight ways
        # across the lake and through the peak (a wooden bridge, a tunnel, a second
        # bridge), each from one vertex (`leave`) to the next (`back`), level at
        # `floor` px over the circuit's 0 (its lap's height at both ends, its
        # `profile`), the ground under it `abutment` px from each end before its
        # bridge starts: the high one from the south side to the north side, the low
        # one from the west side to the east, under the first in the peak. The
        # stretches of its race's ring the lap leaves (north-east, south-west) are
        # the lake: no road round the crater but the lap
        "detour": {
            "lap": [(192, 192), (640, 128, 300), (1088, 256), (960, 576), (128, 640),
                    (256, 1088), (800.4, 1100, 110), (737.9, 945.2), (476.4, 298),
                    (171, 339, 60)],
            # (a low wall of rune blocks between the last ramp and the grid's
            # straight, side by side there: valhalla_decor.py; map px)
            "divider": [(252, 255), (300, 249), (450, 228), (505, 222), (544, 221)],
            # (a checkpoint of its own across the last ramp: map px)
            "checkpoints": [((330, 255), (334, 385))],
            "passages": [
                # (`spur`: its portals at the end of a spur of rock out of the peak's
                # foot, as high as their headwalls, this far from the peak's middle
                # (px: from, to): the peak's top, far over its floor, left whole)
                {"leave": (960, 576), "back": (128, 640), "floor": 64,
                 "abutment": (40, 40), "spur": (96, 150)},
                {"leave": (737.9, 945.2), "back": (476.4, 298), "floor": -24,
                 "abutment": (40, 20), "spur": (96, 150)}],
        },
        # Its anti-gravity corner, the island's own (its race's map has none), as
        # Forêt Potage's: its east corner (map px: the centerline's vertex), rounded
        # and banked on its outer side, on the crater's wall itself (`wall`: the rock
        # rises from the curled road's top, valhalla_crater.py; island_zones; painted
        # on its decal, level, no prop on it), its paint the runes' blue (`zone_neon`
        # its lines, `zone_paint` its road's shades, its dimmer line, its curbs' dark)
        "anti_gravity": [{"corner": (1088, 256), "radius": 90, "lead": 50,
                          "half": 56, "curb": 4, "angle": 82, "flat": 0.25,
                          "wall": True}],
        "zone_neon": (138, 208, 255),
        "zone_paint": {"road": [(20, 30, 50), (23, 35, 56), (26, 39, 62),
                                (30, 44, 68)],
                       "dim": (70, 112, 150), "kerb": (14, 20, 36)},
        # (raced on the island itself, in its crater, under a dome: circuit_races.py;
        # the dome's wall just behind its crater's crest, 320 px beyond its ring's
        # edge (the wall's foot 58 px, its face 160, its level top 30: a player's
        # request, all but out of sight from the track); its item boxes' rows at
        # these shares of its lap: the start's straight, the high passage's north
        # bridge, the way down the west side, the last ramp)
        "island_race": {"margin": 320, "rows": (0.10, 0.42, 0.63, 0.905)},
        # (its slabs seen when it snows on the taiga: no cover of snow on its ground)
        "swept": True,
    },
    {
        # Toit Néon: its rooftop car park on top of an immense tower on the hillside
        # east of the road leaving Retro City for the sakura hills, across that road from
        # its neon block (its former site, where neon_rooftop.py dresses its tower, its
        # lower blocks, cars and signs round the arch it had on the road), a quarter
        # turned (its start on its west side, its upper deck east, against the hill); a
        # spur road from that road (where its arch stood) east to the tower's main door
        # at its foot, which takes the kart up onto the deck (`door`; the stairwell's
        # door on the deck takes it back down: island.json's site `doors`, hub-doors.ts)
        # (island1_map.py). Laid late (LATE_CIRCUITS: the city's buildings are placed
        # over the whole city, a square there before them would move them all). Its map
        # wider than its square (the void round the tower and « La Façade »'s road down
        # its south face, rooftop_arena_map.py): its middle `square` px only laid
        # (its corner x0, y0: the map's)
        # (no snow lying on a city's roof, whatever the biome under it)
        "swept": True,
        "id": "rooftop-arena",
        "x0": 4416, "y0": 9760, "turns": 1, "square": 768,
        "road_half": 26,
        "arena": True,
        # (its deck the mountain's rock under its ground, not the city's: the sites in
        # the city are signed apart, signposts.py; its tower's walls the crystal waste's
        # dark violet grey, `walls`: as its body's glass, the island's near relief
        # drawing them over its body afar, hub-landmarks.ts)
        "biome": "rock",
        # Its deck (its relief kept: the upper deck, the helipad, the kickers) raised
        # `height` px over the island's ground round the square, out to `edge` px from
        # its middle (a square: the deck and its parapet), its walls falling to the
        # ground over `fall` px (one cell: from the deck's last ring of points straight
        # to the ground's, a sheer drop) behind its building's façades (ROOF_SHELL: the
        # kart drives off the roof over their kerb), the tower's body under them (ROOF_SPIRE, a
        # landmark); its spur road ending at its main door (`door`: ROOF_SPIRE, where
        # the road meets the façades; or a ramp up onto the deck, `ramp`: its last px
        # along the road, its half width, between concrete walls, ROOF_RAMP_WALL);
        # nothing changed in the square beyond the façades (the island's ground, biome
        # and props: the city's lots near its south-west corner). « La Façade » (the
        # race's anti-gravity road down the tower's south face) is on the island as two
        # climbing lanes up the door's face (`climb`, facade_climb.py: the island's
        # west face; `lanes`: their middles px along the face from the tower's middle,
        # either side of the door (halfway between them, its spur road straight in
        # there), through gaps in the façades; `corridors`: where each
        # lane's unfolded road lies on the map, its start's middle px off the tower's
        # middle, in the meadow north of the tower)
        "roof": {"height": 520, "edge": 328, "fall": 8, "door": True,
                 "walls": "crystalwaste",
                 "climb": {"face": "W", "lanes": [-64, 64],
                           "corridors": [[-256, -528], [-256, -400]]}},
        # Its ground drawn up to its parapet
        "yard": 324,
        # (its Bataille played on the island, on its deck: a square dome on its parapet,
        # 316 px from its square's middle, on the deck's flat top (its last point 320
        # px out on the island's 16 px points, its walls falling from there: a dome
        # further out stood on their slope, the karts sliding down against it); the
        # climbing lanes' gaps shut while it is played, the kart come up by the main
        # door: arena_battles.py)
        "island_battle": {"dome_square": 316},
        # Its map's light is the night's (the lamps' pools, the neon): taken off by
        # colour, its albedo drawn this bright, and the lamps' and the neon's light on
        # the island's glow map at night (night_glow)
        "night": 0.9,
    },
    {
        # Neon Harbour: its night port on the west coast just north of the bay, across
        # the river's mouth from its container port (its former site, the end of the
        # road from the south, where neon_harbour.py dresses it: the quay, the cranes,
        # the ship and the yard unchanged), a quarter turned (its sea, the map's south,
        # on the island's sea to the west; its canal, the map's east, along its south
        # side; its start on its east side heading north, along its warehouses); a spur
        # road from the road north of the river's bridge down the river's west bank to
        # the stub off its roundabout's east side (island1_map.py, laid on its eased
        # ground). Hand drawn (tools/harbour_map.py: its tiles, no light baked in), its
        # relief kept, relative: its quays `base` px over the sea, its water (its sea,
        # its canal, its basin and the channel under its bridge) at the sea's level,
        # its bridge's deck 12 px up (its heightmap's), level, on ramps
        "id": "harbour",
        "x0": 1344, "y0": 8192, "turns": 1,
        # (the circuit's HALF)
        "road_half": 52,
        "unlit": True,
        "biome": "city",
        "bare": True,
        "sea": True,
        "base": 5,
        # Its bridge over the channel (map px, before it is turned): the water under it
        # (x0, y0, x1, y1: the channel's banks, the bridge's painted sides), the road's
        # axis across it (y), its spans (x from, to, how many: `bridgedeck`, its 60 px
        # at 100 % stretched to fit, its rails at the road's half), its ramps up to the
        # deck (px along the road) on the band of its relief (px either side of the axis)
        "deck": {"water": (1042, 1190, 1200, 1312), "axis": 1250,
                 "spans": (1016, 1226, 2), "ramp": 70, "band": 70},
        # (its race's own pieces, `harbourkit`: its containers the road goes through,
        # its bridge (over its deck, in place of the island's spans), its exit gantry
        # and booths, its roundabout's anchor; its parked cars Toit Néon's, VARIANT_TYPES)
        "kit": True,
        # (its cranes, its ship, its bollards: Neon Harbour's own in the port, scale %,
        # variant; their front, the hub model's +y, the way their rotation says)
        "headings": {"bollard": ("portprop", 115, 8)},
        # Its boxes by their facade: hub type, its variants (drawn in turn by their own
        # random numbers), the model's extents (model units: x along the box's long
        # side), the way it faces (`track`: its front toward the track; `along`: along
        # the box; `away`: its back to the track), cut into pieces along the box's long
        # side about as long as the model's ratio; a fixed scale % instead of extents
        # (the lighthouse: the coast's own)
        "boxes": {"container": ("harbourbox", HARBOUR_BOXES, None, "race"),
                  "warehouse": ("portcrane", (4,), (42, 28), "track"),
                  "office": ("portcrane", (4,), (42, 28), "track"),
                  "lighthouse": ("lighthouse", None, 115, "away")},
        # (its pink street lamps as the city's lampposts, at their sprites' height (28
        # px); its floodlights as the port's masts, facing the track)
        "sprites": {"lamp": ("lamppost", 67), "light": ("portprop", 120, 16)},
        "facing": {"light"},
        # (raced on the island, under a dome: circuit_races.py; its containers the road
        # goes through open, their walls solid; its sea, canal and channel the island's
        # water, a kart falling in fished out; its line hugs the inside of the bend out
        # of its car park, `hug`: at 200cc a kart sped up out of it before it was round,
        # ran wide onto the quay past its 5th checkpoint's end, carried back)
        "island_race": {"margin": 72, "hug": [((563, 1234), 130, 30)]},
    },
]


def _lap_vertices(spec):
    """A circuit's own lap on the island (`detour`): its vertices (circuit px, a
    closed loop in the lap's direction), its rounded corners their arcs' points
    (~6 px apart, tangent to the two straights)"""
    raw = [tuple(v) for v in spec["detour"]["lap"]]
    n = len(raw)
    out = []
    for k, v in enumerate(raw):
        p = np.array(v[:2], float)
        if len(v) < 3:
            out.append(p)
            continue
        a = np.array(raw[k - 1][:2], float)
        b = np.array(raw[(k + 1) % n][:2], float)
        t1, t2 = (p - a) / np.hypot(*(p - a)), (b - p) / np.hypot(*(b - p))
        cross = float(t1[0] * t2[1] - t1[1] * t2[0])
        theta = abs(math.atan2(cross, float(t1 @ t2)))
        radius = float(v[2])
        tangent = radius * math.tan(theta / 2)
        assert tangent <= np.hypot(*(p - a)) + 1 and tangent <= np.hypot(*(b - p)) + 1, \
            "%s: its lap's rounded corner %d longer than its straights" % (spec["id"], k)
        side = 1.0 if cross > 0 else -1.0
        p0 = p - t1 * tangent
        centre = p0 + side * np.array([-t1[1], t1[0]]) * radius
        a0 = math.atan2(p0[1] - centre[1], p0[0] - centre[0])
        for t in np.linspace(0, 1, max(2, int(radius * theta / 6.0)) + 1):
            ang = a0 + side * theta * t
            out.append(centre + radius * np.array([math.cos(ang), math.sin(ang)]))
    clean = [out[0]]
    for q in out[1:]:
        if np.hypot(*(q - clean[-1])) > 1.0:
            clean.append(q)
    if np.hypot(*(clean[0] - clean[-1])) <= 1.0:
        clean.pop()
    return np.array(clean)


def _centerline(spec):
    """The circuit's centerline on the island (circuit px, a closed loop, ~3 px
    apart): its race's, or the island's own lap (`detour`: Valhalla's figure of
    eight, over its bridges and through its peak)"""
    if "detour" in spec:
        return _densify_loop(_lap_vertices(spec))
    return race_line(spec)


def race_line(spec):
    """The circuit's centerline as its race has it (circuit px, a closed loop): its
    module's curve, or a built circuit's straight segments (tools/circuit_specs.py, in
    tiles), ~3 px apart (a built one drawn by its own script since: its module's)"""
    tools = os.path.join(ROOT, "tools")
    if tools not in sys.path:
        sys.path.insert(0, tools)
    if spec.get("built"):
        from circuit_specs import SPECS, T
        built = next(s for s in SPECS if s["id"] == spec["id"])
        if "centerline" in built:
            return _densify_loop(np.array(built["centerline"], float) * T)
        # (built by its own script since, its map as flat as a built one's: Circuit
        # Tina's, tools/tina_map.py, its curve's samples ~8 px apart)
    mod = _circuit_module(spec["id"])
    if hasattr(mod, "centerline"):
        # (its script's polyline, its straights' ends only: ~3 px apart)
        return _densify_loop(np.array(mod.centerline(), float))
    # (its spline through its control points: a function's, or Frost Peak's list)
    xy, _ = mod.catmull(mod.control_points() if hasattr(mod, "control_points")
                        else mod.CONTROL)
    return xy


def _densify_loop(pts):
    """A closed polyline's points ~3 px apart"""
    pts = np.concatenate([pts, pts[:1]])
    out = []
    for a, b in zip(pts[:-1], pts[1:]):
        n = max(1, int(math.ceil(np.hypot(*(b - a)) / 3)))
        out += [a + (b - a) * k / n for k in range(n)]
    return np.array(out)


def track_px(spec):
    """The circuit's centerline in the island (px, a closed loop, in its driving
    order)"""
    size = Image.open(os.path.join(ASSETS, "img", "maps", spec["id"] + ".png")).size[0]
    xy = _centerline(spec)
    tx, ty = turn(xy[:, 0], xy[:, 1], size, spec["turns"])
    return np.stack([tx + spec["x0"], ty + spec["y0"]], axis=1)


#: A circuit's own lap on the island (`detour`): its passages' courses sampled on a
#: grid of this many px (where their bridges' decks are), its road's half on its
#: bridges (px: between their railings) and in its tunnels (tunnels.py DRIVE_HALF), no
#: road nor ground of its own from this far before a tunnel's first portal to as far
#: past the other (px: tunnels.py RIBBON_STOP, the portals' aprons)
COURSE_STEP = 4
DECK_LANE = 46
BORE_LANE = 30
BORE_STOP = 26
#: Its bridges' spans (valhalla_detour.py): a span's length (px: the model's 32 units
#: drawn x1.5), a bridge's planks this far onto the ground at its end (px: from, to;
#: its railings stop with them: no more, they stood out over the road), its spans
#: drawn at most this much longer or shorter to fit (their scale, the whole model's)
DECK_SPAN = 48
DECK_ONTO = (20, 26)
DECK_APRON = 14
DECK_FIT = 0.12
DECK_RIBBON_ONTO = (12, 20)
#: (the track's stone stops where the island's ground falls to a deck: the squares of
#: its points (DECK_CELL px) with a deck's point at a corner hold the sheer facets
#: from the ground down to the lake; the decal drawn down them, a
#: slab's rune there, was a turquoise streak down the cliff under the bridge's end.
#: DECK_EDGE px more: the decal's soft edge. The planks, DECK_ONTO px onto the ground,
#: reach the stone over them)
DECK_CELL = 16
DECK_EDGE = 2
#: (the planks reach onto the bank past the last of those squares across the lane,
#: DECK_SEAL px each side of the axis, PLANKS_OVER px more: the squares stand out of
#: the deck as the island's grid has them, up to ~14 px further than DECK_ONTO took)
DECK_SEAL = 42
PLANKS_OVER = 2
#: (its road's ribbon stops this far before a bridge's planks, px)
DECK_RIBBON = 2
#: (its map's own props this far off its island lap's road's edge at least, px)
LAP_CLEAR = 14
_COURSES = {}
_DECKS = {}


def detour_courses(spec):
    """The island's own lap's passages (valhalla_crater.py courses; map px, before the
    circuit is turned), in the lap's order, each with `decks`: its two bridges' decks
    along it (px from its start: from, to) and `spans`: each bridge's spans (px from
    its start: its first span's start, how many, each one's length px: end to end
    from its portal's apron to its last planks DECK_ONTO px onto the ground, drawn
    a little longer or shorter than DECK_SPAN to end there); [] without one"""
    if "detour" not in spec:
        return []
    if spec["id"] not in _COURSES:
        line, lap, zones = race_line(spec), _centerline(spec), island_zones(spec)
        size = map_size(spec)
        my, mx = np.mgrid[0:size:COURSE_STEP, 0:size:COURSE_STEP]
        field = crater(spec, line, mx, my, start_grid(spec)[0], zones, lap=lap)
        # (the decks' points as the island has them, DECK_CELL px apart from its
        # square's corner: lay_crater's; the squares with one at a corner)
        m = size // DECK_CELL + 1
        jj, ii = np.mgrid[0:m, 0:m] * DECK_CELL
        gx, gy = unturn(ii, jj, size, spec["turns"])
        laid = crater(spec, line, gx, gy, start_grid(spec)[0], zones, lap=lap)["deck"]
        some = laid[:-1, :-1] | laid[1:, :-1] | laid[:-1, 1:] | laid[1:, 1:]

        def bare_at(x, y):
            """No stone at the circuit's point (x, y): an island square with a deck's
            point at a corner there, DECK_EDGE px round it (detour_road)"""
            for dx in (-DECK_EDGE, 0, DECK_EDGE):
                for dy in (-DECK_EDGE, 0, DECK_EDGE):
                    ix, iy = turn(int(round(x + dx)), int(round(y + dy)), size,
                                  spec["turns"])
                    j = min(max(iy // DECK_CELL, 0), some.shape[0] - 1)
                    i = min(max(ix // DECK_CELL, 0), some.shape[1] - 1)
                    if some[j, i]:
                        return True
            return False

        def bank_reach(way, end, out):
            """How far (px) the planks must reach onto the bank from a deck's end
            `end` (px along the passage) outward (`out`: -1 back, 1 on) for the
            track's stone to meet them across the lane (DECK_SEAL px each side of the
            axis): past the last square of the stone stopped, PLANKS_OVER px more"""
            far = 0.0
            for side in np.arange(-DECK_SEAL, DECK_SEAL + 0.5, 2.0):
                for d in np.arange(0.0, 60.0, 1.0):
                    p = way["start"] + way["u"] * (end + out * d) + way["n"] * side
                    if not bare_at(p[0], p[1]):
                        far = max(far, d)
                        break
            return far + PLANKS_OVER

        ways = []
        for k, found in enumerate(field["courses"]):
            way = dict(found)
            deck = field["decks"][k]
            t = np.arange(0, way["length"], 2.0)
            q = np.round((way["start"] + np.outer(t, way["u"])) / COURSE_STEP).astype(int)
            on = deck[np.clip(q[:, 1], 0, deck.shape[0] - 1),
                      np.clip(q[:, 0], 0, deck.shape[1] - 1)]
            first, second = on & (t < way["ta"]), on & (t > way["tb"])
            assert first.any() and second.any(), \
                "%s: its passage %d without its two bridges" % (spec["id"], k)
            way["decks"] = [(float(t[m][0]), float(t[m][-1])) for m in (first, second)]
            def fit(a, b, reach):
                """A bridge's spans (its first one's start, how many, each one's
                length): its end at the portal the apron's edge, its other end
                `reach` px (from, to) onto the ground, wherever its spans are
                nearest their own length; if that is not enough, DECK_APRON px onto
                the apron"""
                best = None
                for into in np.arange(0, DECK_APRON + 0.5, 2.0):
                    for onto in np.arange(reach[0], reach[1] + 0.5, 1.0):
                        if b < way["ta"]:
                            lo = a - onto
                            hi = min(b + reach[0], way["ta"] - BORE_STOP + into)
                        else:
                            lo = max(a - reach[0], way["tb"] + BORE_STOP - into)
                            hi = b + onto
                        many = max(1, int(round((hi - lo) / DECK_SPAN)))
                        each = (hi - lo) / many
                        if best is None or \
                                abs(each - DECK_SPAN) < abs(best[2] - DECK_SPAN) - 0.5:
                            best = (lo, many, each)
                assert abs(best[2] / DECK_SPAN - 1) <= DECK_FIT, \
                    "%s: a bridge of %d px, its spans %.0f px each" % (
                        spec["id"], b - a, best[2])
                return best

            # (onto the bank: DECK_ONTO, or as far as the track's stone stops short
            # of the deck there: no strip of bare rock between the stone and the
            # planks)
            def onto(a, b):
                need = bank_reach(way, a, -1) if b < way["ta"] else \
                    bank_reach(way, b, 1)
                return (max(DECK_ONTO[0], need), max(DECK_ONTO[1], need + 4))

            way["spans"] = [fit(a, b, onto(a, b)) for a, b in way["decks"]]
            # (its road's ribbon's ends: where they were before the planks reached
            # further onto the ground, DECK_RIBBON_ONTO: the ribbon's points, a
            # sample every few px from its start, as the roads' evening had them;
            # its last px over the planks' ends)
            (r0, _, _), (r1, many, each) = [fit(a, b, DECK_RIBBON_ONTO)
                                            for a, b in way["decks"]]
            way["ribbon"] = (r0 - DECK_RIBBON, r1 + many * each + DECK_RIBBON)
            ways.append(way)
        _COURSES[spec["id"]] = ways
        _DECKS[spec["id"]] = some
    return _COURSES[spec["id"]]


def detour_field(way, size):
    """A passage over the circuit's map's pixels (map px, `size` a side): each pixel's
    distance along it and across it (px, signed), and whether it is beside it at all
    (between its two ends)"""
    yy, xx = np.mgrid[0:size, 0:size]
    t = (xx - way["start"][0]) * way["u"][0] + (yy - way["start"][1]) * way["u"][1]
    s = (xx - way["start"][0]) * way["n"][0] + (yy - way["start"][1]) * way["n"][1]
    return t, s, (t >= 0) & (t <= way["length"])


def detour_road(spec, size):
    """The pixels of the circuit's map (bool) on its island lap's road: within its
    road's half of its lap on the ground (its stretches between its passages, their
    two ends, the rock before their portals), on their bridges (between their
    railings); none in their tunnels (the peak over them), and the same without the
    bridges"""
    yy, xx = np.mgrid[0:size, 0:size]
    lap = _centerline(spec)
    crossing = np.zeros(len(lap), bool)
    road = np.zeros((size, size), bool)
    decks = np.zeros((size, size), bool)
    for way in detour_courses(spec):
        r = lap - way["start"]
        t = r[:, 0] * way["u"][0] + r[:, 1] * way["u"][1]
        across = r[:, 0] * way["n"][0] + r[:, 1] * way["n"][1]
        crossing |= (np.abs(across) < 2.0) & (t > 0) & (t < way["length"])
        t, s, on = detour_field(way, size)
        bored = (t > way["ta"] - BORE_STOP) & (t < way["tb"] + BORE_STOP)
        decked = np.zeros(t.shape, bool)
        for a, b in way["decks"]:
            decked |= (t >= a) & (t <= b)
        half = np.where(decked, DECK_LANE, spec["road_half"])
        mine = on & ~bored & (np.abs(s) <= half)
        road |= mine
        decks |= mine & decked
    # (no stone on the island's squares where the ground falls to a deck: each map
    # pixel's square on the island)
    ix, iy = turn(xx, yy, size, spec["turns"])
    falls = _DECKS[spec["id"]]
    bare = falls[np.clip(iy // DECK_CELL, 0, falls.shape[0] - 1),
                 np.clip(ix // DECK_CELL, 0, falls.shape[1] - 1)]
    bare = ndimage.binary_dilation(bare, iterations=DECK_EDGE)
    d = cKDTree(lap[~crossing]).query(
        np.stack([xx.ravel(), yy.ravel()], axis=1).astype(float),
        distance_upper_bound=spec["road_half"] + 1)[0].reshape(size, size)
    road |= d <= spec["road_half"]
    return road, road & ~decks & ~bare


def rune_spots(spec, seed):
    """The glow of the runes carved in a crater's track's stone (valhalla_slabs.py),
    for the island's glow map (as neon_rooftop.py splash_light's spots: x, y island px,
    sRGB colour, strength, spread in cells): one for each 16 px square of its decal
    holding enough of the runes' own colour, on the ground only (its stone as its
    decal has it: `seed` decal_image's)"""
    from valhalla_slabs import RUNE
    size = map_size(spec)
    stone = slab_ground(_centerline(spec), spec["road_half"], start_grid(spec), size, seed)
    _, land = detour_road(spec, size)
    lit = (np.abs(stone - np.array(RUNE, float)).max(-1) < 48) & land
    n = size // RUNE_CELL
    count = lit[:n * RUNE_CELL, :n * RUNE_CELL].reshape(n, RUNE_CELL, n, RUNE_CELL) \
        .sum((1, 3))
    spots = []
    for j, i in np.argwhere(count >= RUNE_LIT):
        x, y = to_island(spec, (i + 0.5) * RUNE_CELL, (j + 0.5) * RUNE_CELL, size)
        power = RUNE_GLOW[0] * min(1.0, count[j, i] / RUNE_FULL)
        spots.append((float(x), float(y), RUNE, power, RUNE_GLOW[1]))
    return spots


#: rune_spots: its squares (px), the runes' pixels a square needs to glow, those for
#: its full glow, the glow (strength before the exposure: the braziers' is 1.0; its
#: spread in cells: a slab's width, not the road's)
RUNE_CELL = 16
RUNE_LIT = 6
RUNE_FULL = 28
RUNE_GLOW = (0.3, 0.8)


def lap_line(spec):
    """The lap as driven on the island (circuit px, a closed loop): its centerline, its
    sections on a rock wall (`wall`) in place of the corner they round"""
    line = _centerline(spec)
    for zone in island_zones(spec):
        if zone.get("wall"):
            line = splice_zone(line, zone)
    return line


def splice_zone(line, zone):
    """The centreline with a section's own points in place of its stretch between the
    section's two ends (a corner rounded on the island)"""
    pts = np.asarray(zone["points"], float)
    n = len(line)
    a = int(np.argmin(np.hypot(*(line - pts[0]).T)))
    b = int(np.argmin(np.hypot(*(line - pts[-1]).T)))
    if (b - a) % n > n // 2:
        # (the section drawn against the lap's direction)
        a, b, pts = b, a, pts[::-1]
    keep = [line[(b + k) % n] for k in range(1, (a - b) % n)]
    return np.array(list(pts) + keep)


#: An island's own anti-gravity section (a spec's `anti_gravity`): its centreline's
#: points this far apart (px)
ZONE_STEP = 6.0
#: Its paint on the circuit's decal, as Circuit Tina's sections on its map
#: (tools/tina_map.py): the blue road's shades, the neon of its edge lines and
#: chevrons, the dimmer line where the road curls, its curbs' blocks (dark, neon; px
#: along), the chevrons' spacing (px), the paint eased in over this far at its ends (px)
ZONE_ROAD = [(30, 38, 66), (34, 44, 74), (38, 48, 80), (42, 54, 88)]
#: The circuits whose own map has the sections painted (no `anti_gravity` of their own)
SMOOTH_NEON = ("tina",)
ZONE_NEON = (56, 232, 255)
ZONE_NEON_DIM = (40, 120, 170)
ZONE_KERB = [(20, 26, 48), (56, 232, 255)]
ZONE_KERB_BLOCK = 14
ZONE_CHEVRON = 56
ZONE_PAINT_EASE = 36.0
#: A rounded corner's outer side: the race's road left beyond the section's wall, up to
#: this far past its curbs (px), given back to the circuit's own ground (its map's
#: tile, this many px a side, from its top-left corner: off its road)
ZONE_APRON = 48
ZONE_TILE = 64


def island_zones(spec):
    """The circuit's anti-gravity sections of the island's own (its spec's
    `anti_gravity`; map px, as its race's `antiGravity` zones, world/antigravity.ts):
    a corner of its centerline rounded by an arc tangent to its two straights, `lead`
    px of each before and after it (the bank eased in and out along them), banked on
    the turn's outer side"""
    zones = []
    for z in spec.get("anti_gravity", ()):
        line = _centerline(spec)
        n = len(line)
        k = int(np.argmin(np.hypot(*(line - np.array(z["corner"], float)).T)))
        # (its two straights: their ways a little off the corner, their crossing)
        t1 = line[(k - 10) % n] - line[(k - 30) % n]
        t2 = line[(k + 30) % n] - line[(k + 10) % n]
        t1, t2 = t1 / np.hypot(*t1), t2 / np.hypot(*t2)
        cross = float(t1[0] * t2[1] - t1[1] * t2[0])
        theta = abs(math.atan2(cross, float(t1 @ t2)))
        a, b = line[(k - 20) % n], line[(k + 20) % n]
        v = a + t1 * float(np.linalg.solve(np.stack([t1, -t2], axis=1), b - a)[0])
        radius, lead = float(z["radius"]), float(z["lead"])
        tangent = radius * math.tan(theta / 2)
        # (the map's y down: a turn to the right has cross > 0, its centre on the
        # right of its way, its outer side the left)
        turn_side = 1.0 if cross > 0 else -1.0
        p0, p1 = v - t1 * tangent, v + t2 * tangent
        centre = p0 + turn_side * np.array([-t1[1], t1[0]]) * radius
        pts = [p0 - t1 * d for d in np.linspace(lead, 0, max(2, int(lead / ZONE_STEP)),
                                                endpoint=False)]
        a0 = math.atan2(p0[1] - centre[1], p0[0] - centre[0])
        for t in np.linspace(0, 1, max(2, int(radius * theta / ZONE_STEP)),
                             endpoint=False):
            ang = a0 + turn_side * theta * t
            pts.append(centre + radius * np.array([math.cos(ang), math.sin(ang)]))
        pts += [p1 + t2 * d for d in np.linspace(0, lead,
                                                 max(2, int(lead / ZONE_STEP)) + 1)]
        # (its ends on the straights: on the centerline)
        for end in (pts[0], pts[-1]):
            assert np.hypot(*(line - end).T).min() < 2.5, \
                "%s: its anti-gravity section's lead off its straight" % spec["id"]
        zones.append({"points": [[round(float(x), 1), round(float(y), 1)]
                                 for x, y in pts],
                      "half": z["half"], "curb": z.get("curb", 0),
                      "side": -1 if cross > 0 else 1, "angle": z["angle"],
                      "flat": z["flat"], "ramp": lead})
        if z.get("wall"):
            # (on a rock wall: the ground rises under its curled half, the karts'
            # ground its centreline's, hub-antigravity.ts; its lines' colour)
            zones[-1]["wall"] = True
            zones[-1]["neon"] = "#%02x%02x%02x" % tuple(spec.get("zone_neon", ZONE_NEON))
    return zones


#: A section on a rock wall (`wall`): the rock's foot this far (px, across) inside the
#: curled road's top edge for each px the top stands over ZONE_WALL_GAP (its slope,
#: px per px: the rock stays under the sheet), never nearer the centreline than this
#: beyond the road's flat part; past the section's two ends, the foot drawn away from
#: the road this much per px along
ZONE_WALL_GAP = 9.0
ZONE_WALL_SLOPE = 3.0
ZONE_WALL_FLAT = 6.0
ZONE_WALL_AWAY = 1.2
#: The lap's ribbon left out where the rock's foot is this close to its edge (px)
ZONE_RIBBON = 8.0


def zone_wall_foot(zone, s):
    """A section on a rock wall: how far toward its rising side (px from its
    centreline, across) the ground stays level under it, at `s` px along it (an
    array; before 0 and past its length: beyond its ends). Its sheet's cross-section
    (world/antigravity.ts crossSection): flat up to u0, a quarter pipe up to its
    half, its curb straight on; the rock starts under its top edge, low enough to
    stay under it"""
    s = np.asarray(s, float)
    pts = np.asarray(zone["points"], float)
    length = float(np.hypot(*np.diff(pts, axis=0).T).sum())
    half, curb = zone["half"], zone.get("curb", 0)
    t = np.clip(np.minimum(s, length - s) / max(zone["ramp"], 1e-9), 0, 1)
    theta = np.maximum(math.radians(min(90, zone["angle"])) * t * t * (3 - 2 * t), 1e-4)
    u0 = -half + zone["flat"] * 2 * half
    radius = (half - u0) / theta
    across = u0 + radius * np.sin(theta) + curb * np.cos(theta)
    top = radius * (1 - np.cos(theta)) + curb * np.sin(theta)
    foot = np.maximum(across - np.maximum(0, top - ZONE_WALL_GAP) / ZONE_WALL_SLOPE,
                      u0 + ZONE_WALL_FLAT)
    # (level out to its curbs and a little more where it is still flat)
    foot = np.maximum(foot, half + curb + ZONE_WALL_GAP - top * 4)
    return foot + np.maximum(0, np.maximum(-s, s - length)) * ZONE_WALL_AWAY


def zone_frame(zone, x, y):
    """Points (arrays, the zone's own px) in a section's frame: (their distance to its
    centreline, how far along it (px: under 0 before its start, over its length past
    its end, along its end's way), their offset toward its rising side)"""
    pts = np.asarray(zone["points"], float)
    seg = np.hypot(*np.diff(pts, axis=0).T)
    arc = np.r_[0, np.cumsum(seg)]
    s_fine = np.arange(0, arc[-1] + 0.5, 1.0)
    fine = np.stack([np.interp(s_fine, arc, pts[:, 0]),
                     np.interp(s_fine, arc, pts[:, 1])], axis=1)
    way = np.gradient(fine, axis=0)
    way /= np.maximum(np.hypot(*way.T), 1e-9)[:, None]
    shape = np.shape(x)
    q = np.stack([np.ravel(x), np.ravel(y)], axis=1).astype(float)
    dist, at = cKDTree(fine).query(q)
    dx, dy = q[:, 0] - fine[at, 0], q[:, 1] - fine[at, 1]
    along = dx * way[at, 0] + dy * way[at, 1]
    end = (at == 0) | (at == len(fine) - 1)
    s = s_fine[at] + np.where(end, along, 0)
    u = zone["side"] * (dx * -way[at, 1] + dy * way[at, 0])
    return dist.reshape(shape), s.reshape(shape), u.reshape(shape)


def zone_field(zone, size, reach):
    """A section's frame over its map's pixels (map px, `size` a side) within `reach`
    px of its centreline: (the box's slices, inside it: the pixels on it (not past its
    ends), their distance along it, their offset toward its rising side)"""
    pts = np.asarray(zone["points"], float)
    seg = np.hypot(*np.diff(pts, axis=0).T)
    arc = np.r_[0, np.cumsum(seg)]
    s_fine = np.arange(0, arc[-1] + 0.5, 1.0)
    fine = np.stack([np.interp(s_fine, arc, pts[:, 0]),
                     np.interp(s_fine, arc, pts[:, 1])], axis=1)
    way = np.gradient(fine, axis=0)
    way /= np.maximum(np.hypot(*way.T), 1e-9)[:, None]
    x0 = max(0, int(pts[:, 0].min() - reach))
    x1 = min(size, int(pts[:, 0].max() + reach) + 2)
    y0 = max(0, int(pts[:, 1].min() - reach))
    y1 = min(size, int(pts[:, 1].max() + reach) + 2)
    yy, xx = np.mgrid[y0:y1, x0:x1]
    dist, at = cKDTree(fine).query(np.stack([xx.ravel(), yy.ravel()], axis=1)
                                   .astype(float))
    dist, at = dist.reshape(xx.shape), at.reshape(xx.shape)
    dx, dy = xx - fine[at, 0], yy - fine[at, 1]
    along = dx * way[at, 0] + dy * way[at, 1]
    on = (dist <= reach) & ~((at == 0) & (along < 0)) & \
        ~((at == len(fine) - 1) & (along > 0))
    # (the driving direction's right, the map's y down: (-way y, way x))
    u = zone["side"] * (dx * -way[at, 1] + dy * way[at, 0])
    return (slice(y0, y1), slice(x0, x1)), on, s_fine[at], u


def _zone_apron(zone, on, s, u):
    """A section's pixels (zone_field's, ZONE_APRON px beyond its curbs) past its
    wall's top round its arc: the race's road left outside the rounded corner"""
    length = float(s.max())
    return on & (u > zone["half"] + zone["curb"]) & (s > zone["ramp"] - 8) & \
        (s < length - zone["ramp"] + 8)


def zone_road(spec, size):
    """The pixels of the circuit's map (bool) on its island sections' road and curbs:
    road on the island (a rounded corner's inner side: off its race's road), and
    those of its race's road left past their wall (a rounded corner's outer side: no
    road on the island)"""
    road = np.zeros((size, size), bool)
    apron = np.zeros((size, size), bool)
    for zone in island_zones(spec):
        reach = zone["half"] + zone["curb"]
        box, on, s, u = zone_field(zone, size, reach + ZONE_APRON)
        road[box] |= on & (np.abs(u) <= reach)
        apron[box] |= _zone_apron(zone, on, s, u)
        if zone.get("wall"):
            # (the rock behind it: the race's road round its corner, under the wall)
            apron[box] |= zone_rock(zone, *np.mgrid[box][::-1], reach + ZONE_APRON)
    return road, apron


def zone_rock(zone, x, y, reach):
    """A section on a rock wall: the points (arrays, the zone's own px) on its rising
    side within `reach` px of its centreline where the rock stands (past its wall's
    foot: zone_wall_foot), from ZONE_APRON px before it to as far past it"""
    pts = np.asarray(zone["points"], float)
    length = float(np.hypot(*np.diff(pts, axis=0).T).sum())
    dist, s, u = zone_frame(zone, x, y)
    return (dist <= reach) & (s > -ZONE_APRON) & (s < length + ZONE_APRON) & \
        (u > zone_wall_foot(zone, s))


def _paint_zones(rgba, spec):
    """The island's own anti-gravity sections painted on the circuit's ground (map px,
    before it is turned), as Circuit Tina's on its map: a blue road, neon edge lines,
    a dimmer line where the road curls, chevrons on its curled part, dark and neon
    curbs; eased in from the track's own ground at its two ends (a dither of its
    pixels; on a ground read between its texels, a crater's track's stone,
    valhalla_slabs.py: a smooth mix, its road's shades a slow noise's, no blocks)"""
    smooth = "crater" in spec
    size = rgba.shape[0]
    rng = np.random.default_rng(len(spec["id"]) * 983)
    # (chunky noise: 4 px blocks, as the map's own textures)
    noise = np.kron(rng.uniform(0, 1, (size // 4 + 1, size // 4 + 1)),
                    np.ones((4, 4)))[:size, :size]
    dither = np.kron(rng.uniform(0, 1, (size // 2 + 1, size // 2 + 1)),
                     np.ones((2, 2)))[:size, :size]
    rgba = np.ascontiguousarray(rgba)
    # (the circuit's own ground off its road: its map's tile)
    tile = rgba[:ZONE_TILE, :ZONE_TILE].copy()
    yy, xx = np.mgrid[0:size, 0:size]
    ground = tile[yy % ZONE_TILE, xx % ZONE_TILE]
    # (its neon: Circuit Tina's, or the circuit's own, `zone_neon`)
    neon = spec.get("zone_neon", ZONE_NEON)
    look = spec.get("zone_paint", {})
    kerbs = [look.get("kerb", ZONE_KERB[0]), neon]
    for zone in island_zones(spec):
        half, curb, flat = zone["half"], zone["curb"], zone["flat"]
        # (past its wall round its arc: the race's road left there, the forest's
        # ground again)
        box, on, s, u = zone_field(zone, size, half + curb + ZONE_APRON)
        apron = _zone_apron(zone, on, s, u)
        rgba[box][apron] = ground[box][apron]
        box, on, s, u = zone_field(zone, size, half + curb)
        length = float(s.max())
        au = np.abs(u)
        road = on & (au <= half)
        kerb = on & (au > half)
        shades = np.array(look.get("road", ZONE_ROAD), np.uint8)
        paint = shades[np.clip((noise[box] * len(shades)).astype(int), 0,
                               len(shades) - 1)]
        if smooth:
            slow = ndimage.gaussian_filter(noise, 5)[box]
            slow = np.clip((slow - slow.mean()) / (4 * slow.std() + 1e-9) + 0.5, 0, 1)
            paint = np.round(shades[0] + (shades[-1].astype(float) - shades[0]) *
                             slow[..., None]).astype(np.uint8)
        block = np.floor(s / ZONE_KERB_BLOCK).astype(int) % 2
        paint[kerb] = np.array(kerbs, np.uint8)[block][kerb]
        paint[road & (au > half - 4) & (au <= half - 2)] = neon
        u0 = -half + flat * 2 * half
        paint[road & (np.abs(u - u0) < 1.2)] = look.get("dim", ZONE_NEON_DIM)
        mid = (u0 + half) / 2
        across = np.abs(u - mid)
        phase = s % ZONE_CHEVRON
        paint[road & (across < 16) &
              (np.abs(phase - 30 + across * 0.6) < 2.5)] = neon
        # (eased in at its ends: a dither of its pixels, 2 px blocks)
        ease = np.clip(np.minimum(s, length - s) / ZONE_PAINT_EASE, 0, 1)
        ease = ease * ease * (3 - 2 * ease)
        view = rgba[box]
        if smooth:
            k = np.where(on, ease, 0)[..., None]
            view[..., :3] = np.round(view[..., :3] * (1 - k) + paint * k)
            view[..., 3] = np.maximum(view[..., 3], np.round(k[..., 0] * 255))
            continue
        put = on & (dither[box] < ease)
        view[put, :3] = paint[put]
        view[put, 3] = 255
    return rgba


#: A dug track's banks painted on its decal (_paint_banks): the bank's flank where
#: its facets carry this share of the dig (from, to), its earth's shades (the darkest
#: at its foot), the shoulder's soil at its foot (shades, the share of its pixels
#: painted: the forest's ground shows between them), a line of lit grass at its top
BANK_FLANK = (0.04, 0.97)
BANK_EARTH = [(132, 88, 50), (112, 72, 40), (92, 58, 32), (74, 46, 26)]
BANK_SOIL = [(150, 104, 62), (134, 92, 54), (120, 80, 46)]
BANK_SOIL_SHARE = 0.62
BANK_RIM = (146, 210, 86)
#: A striped curb along a corner's inner edge (_paint_kerbs): px of the centerline
#: either side of its vertex, its band from the centerline (px), its blocks' length
#: (px), its two colours (green, cream)
KERB_REACH = 150
KERB_BAND = (39, 50)
KERB_BLOCK = 12
KERB_COLORS = [(74, 150, 58), (240, 230, 196)]


#: The neon's edges smoothed (_ease_neon): how far a pixel is from their colours, the
#: blur of their stairs (px), the sharpness left
EASE_NEAR, EASE_BLUR, EASE_SHARP = 12, 1.1, 1.9


def _ease_neon(rgba):
    """The anti-gravity sections' neon lines, chevrons and curbs, drawn in 2 px pixels:
    their stairs eased into smooth edges (the decal is then read `smooth`, `crisp`);
    under them, the nearest ground's colour"""
    out = rgba[..., :3].astype(float)
    masks = [(np.abs(rgba[..., :3].astype(int) - c).sum(axis=2) < EASE_NEAR) &
             (rgba[..., 3] > 0) for c in (ZONE_KERB[0], ZONE_NEON_DIM, ZONE_NEON)]
    marks = np.any(masks, axis=0)
    if not marks.any():
        return rgba
    _, (jj, ii) = ndimage.distance_transform_edt(marks, return_indices=True)
    out = out[jj, ii]
    for mask, color in zip(masks, (ZONE_KERB[0], ZONE_NEON_DIM, ZONE_NEON)):
        soft = ndimage.gaussian_filter(mask.astype(float), EASE_BLUR)
        k = np.clip((soft - 0.5) * EASE_SHARP + 0.5, 0, 1)[..., None]
        out = out * (1 - k) + np.array(color, float) * k
    return np.dstack([np.round(out).astype(np.uint8), rgba[..., 3]])


def _paint_kerbs(rgba, spec):
    """A striped curb, green and cream, along the inner edge of the spec's `kerbs`
    corners (map px, before the ground is turned)"""
    size = rgba.shape[0]
    line = _centerline(spec)
    n = len(line)
    step = float(np.hypot(*np.diff(np.r_[line, line[:1]], axis=0).T).mean())
    reach = int(round(KERB_REACH / step))
    rgba = np.ascontiguousarray(rgba)
    for corner in spec.get("kerbs", ()):
        k = int(np.argmin(np.hypot(*(line - np.array(corner, float)).T)))
        t1 = line[(k - 10) % n] - line[(k - 30) % n]
        t2 = line[(k + 30) % n] - line[(k + 10) % n]
        # (the corner's inner side: the right of a turn to the right, the map's y down)
        inner = 1 if t1[0] * t2[1] - t1[1] * t2[0] > 0 else -1
        arm = {"points": [line[(k + j) % n] for j in range(-reach, reach + 1)],
               "side": inner}
        box, on, s, u = zone_field(arm, size, KERB_BAND[1])
        ends = np.minimum(s, s.max() - s)
        band = on & (u > KERB_BAND[0]) & (u <= KERB_BAND[1]) & (ends > 2)
        colors = np.array(KERB_COLORS, np.uint8)[
            np.floor(s / KERB_BLOCK).astype(int) % 2]
        view = rgba[box]
        view[band, :3] = colors[band]
    return rgba


def _paint_banks(rgba, spec):
    """A dug track's banks (its `hills`' `dig`) painted on its ground (turned: the
    island's px from its corner): the bank's flank brown earth (darker toward its
    foot), a line of lit grass along its top, soil strewn over the shoulder at its
    foot (between the track's edge and the bank), from the dig's share on the island's
    facets (forest_relief.py dig_share, road_surface.py facets: where the bank really
    is, a cell wide)"""
    from road_surface import facets
    size = rgba.shape[0]
    cell = 16
    n = size // cell + 1
    jj, ii = np.mgrid[0:n, 0:n]
    cx, cy = unturn(ii * cell, jj * cell, size, spec["turns"])
    line = _centerline(spec)
    zones = island_zones(spec)
    share = dig_share(spec, line, np.clip(cx, 0, size - 1), np.clip(cy, 0, size - 1),
                      zones)
    yy, xx = np.mgrid[0:size, 0:size]
    f = facets(share, cell, xx, yy)
    # (the track's own ground left as it is: its road and edge, its sections' road)
    mx, my = unturn(xx, yy, size, spec["turns"])
    pixels = np.stack([mx.ravel(), my.ravel()], axis=1).astype(float)
    d = cKDTree(line).query(pixels)[0].reshape(size, size)
    off = d > spec["road_half"] + 0.5
    z_road, _ = zone_road(spec, size)
    off &= ~z_road[np.clip(my, 0, size - 1), np.clip(mx, 0, size - 1)]
    rng = np.random.default_rng(len(spec["id"]) * 991)
    noise = np.kron(rng.uniform(0, 1, (size // 2 + 1, size // 2 + 1)),
                    np.ones((2, 2)))[:size, :size]
    rgba = np.ascontiguousarray(rgba)
    lo, hi = BANK_FLANK
    flank = off & (f > lo) & (f < hi)
    earth = np.array(BANK_EARTH, np.uint8)
    # (darker toward its foot, a little uneven)
    shade = np.clip(((f - lo) / (hi - lo) * 0.8 + noise * 0.3) * len(earth), 0,
                    len(earth) - 1).astype(int)
    rgba[flank, :3] = earth[shade][flank]
    rim = off & (f > 0.002) & (f <= lo)
    rgba[rim, :3] = BANK_RIM
    soil = off & (f >= hi) & (noise < BANK_SOIL_SHARE)
    shades = np.array(BANK_SOIL, np.uint8)
    pick = np.clip((rng.uniform(0, 1, (size, size)) * len(shades)).astype(int), 0,
                   len(shades) - 1)
    rgba[soil, :3] = shades[pick][soil]
    return rgba


def _circuit_module(cid):
    """The circuit's builder (tools/<id>_map.py, or its spec's `module`): its track's
    centerline"""
    tools = os.path.join(ROOT, "tools")
    if tools not in sys.path:
        sys.path.insert(0, tools)
    import importlib
    spec = next((c for c in CIRCUITS if c["id"] == cid), {})
    return importlib.import_module(spec.get("module", cid.replace("-", "_") + "_map"))


def turn(x, y, size, turns):
    """A circuit point (px) turned `turns` quarter turns clockwise (the map's y down)"""
    for _ in range(turns % 4):
        x, y = size - 1 - y, x
    return x, y


def unturn(x, y, size, turns):
    """The inverse of turn: the circuit's point under an island point"""
    for _ in range(turns % 4):
        x, y = y, size - 1 - x
    return x, y


def square_cells(spec, cell):
    """The circuit's square: its slices (rows, columns) of the island's cells"""
    size = Image.open(os.path.join(ASSETS, "img", "maps", spec["id"] + ".png")).size[0]
    crop = _crop(spec, size)
    n = (size - 2 * crop) // cell + 1
    i0, j0 = (spec["x0"] + crop) // cell, (spec["y0"] + crop) // cell
    return slice(j0, j0 + n), slice(i0, i0 + n)


def _crop(spec, size):
    """A map wider than its square on the island (`square`): px left out on each side"""
    return (size - spec.get("square", size)) // 2


def map_size(spec):
    """The side of the circuit's map (px): its square on the island"""
    return Image.open(os.path.join(ASSETS, "img", "maps", spec["id"] + ".png")).size[0]


def raised_towers(heights, cell):
    """The raised arenas' towers (`roof` with a `door`: Toit Néon's), each (its middle
    x, y px, its reach px: its deck and walls out to the next point, its ground round
    it: the median of the two rings of points beyond, in `heights`' unit). Left out of
    the coarse relief (far_terrain.py, chunks.ts beyond the finest level): its body is
    a landmark, drawn afar in its own model (hub-props.ts farRoofSpireParts); a coarse
    relief's facets would carry its deck's walls far out as a wide slope, hiding it"""
    rows, cols = heights.shape
    out = []
    for spec in CIRCUITS:
        roof = spec.get("roof")
        if not roof or not roof.get("door"):
            continue
        size = map_size(spec)
        cx, cy = spec["x0"] + size / 2, spec["y0"] + size / 2
        reach = roof["edge"] + roof["fall"] + cell
        J, I = np.mgrid[0:rows, 0:cols]
        d = np.maximum(np.abs(I * cell - cx), np.abs(J * cell - cy))
        ring = (d > reach) & (d <= reach + 2 * cell)
        out.append((cx, cy, reach, float(np.median(heights[ring]))))
    return out


def to_island(spec, x, y, size):
    """A point of the circuit's map (px) on the island (px): the pose's own
    transformation (turned `turns` quarter turns, its corner at x0, y0; one map px an
    island px; its heights the island's relief as laid there)"""
    x, y = turn(x, y, size, spec["turns"])
    return spec["x0"] + x, spec["y0"] + y


def start_px(spec):
    """The circuit's start (island px): its site's place"""
    meta = json.load(open(os.path.join(ASSETS, "json", "maps", spec["id"] + ".json")))
    return to_island(spec, meta["startPosition"]["x"], meta["startPosition"]["y"],
                     map_size(spec))


#: The race's starting grid (race.service.ts getGrid): its places, two columns, the
#: second one a bit behind (map px)
GRID_PLACES = 8
GRID_ROW_SPACING = 20
GRID_COLUMN_OFFSET = 10
GRID_HALF_WIDTH = 22
#: A place's box painted on the road (px about the kart's place: its half width, its
#: front bar's far side ahead, its sides' length back from it, the lines' width), its
#: number (a 3 x 5 font, each dot this many px) and their colour
GRID_BOX = {"half": 11, "front": 10, "sides": 10, "line": 2}
GRID_DOT = 2
GRID_WHITE = (240, 240, 236)
#: The digits 1 to 8, 3 x 5 dots, row by row from the top
GRID_DIGITS = {
    1: ("010", "110", "010", "010", "111"), 2: ("111", "001", "111", "100", "111"),
    3: ("111", "001", "011", "001", "111"), 4: ("101", "101", "111", "001", "001"),
    5: ("111", "100", "111", "001", "111"), 6: ("111", "100", "111", "101", "111"),
    7: ("111", "001", "010", "010", "010"), 8: ("111", "101", "111", "101", "111"),
}


def start_grid(spec):
    """A circuit's starting grid, as its race lays it (race.service.ts getGrid: the
    first place the pole, on the left, the player's the last): its places (map px,
    before it is turned) and the way forward (a unit, the karts heading (sin, cos) of
    its `direction`); none for an arena (its karts start on its spawns)"""
    if spec.get("arena"):
        return [], (0.0, 0.0)
    meta = json.load(open(os.path.join(ASSETS, "json", "maps", spec["id"] + ".json")))
    sx, sy = meta["startPosition"]["x"], meta["startPosition"]["y"]
    a = math.radians(meta.get("direction", 0))
    fx, fy = math.sin(a), math.cos(a)
    places = []
    for i in range(GRID_PLACES):
        back = (i // 2) * GRID_ROW_SPACING + (i % 2) * GRID_COLUMN_OFFSET
        lateral = -GRID_HALF_WIDTH if i % 2 == 0 else GRID_HALF_WIDTH
        places.append((sx - fx * back - fy * lateral, sy - fy * back + fx * lateral))
    return places, (fx, fy)


def grid_marks(spec, size):
    """The starting grid's marks (a mask over the circuit's map, before it is turned):
    each place's box (a bar across ahead of the kart, its two sides going back) and
    its number (the driver reading it upright)"""
    places, (fx, fy) = start_grid(spec)
    mask = np.zeros((size, size), bool)
    b, dot = GRID_BOX, GRID_DOT
    reach = int(max(b["half"], b["front"], 5 * dot)) + 3
    glyphs = {n: np.array([[c == "1" for c in r] for r in rows])
              for n, rows in GRID_DIGITS.items()}
    for n, (px, py) in enumerate(places, 1):
        x0, y0 = int(px) - reach, int(py) - reach
        yy, xx = np.mgrid[y0:y0 + 2 * reach + 1, x0:x0 + 2 * reach + 1]
        ox, oy = xx + 0.5 - px, yy + 0.5 - py
        # (the place's own axes: v ahead, u to the driver's right)
        v = ox * fx + oy * fy
        u = -ox * fy + oy * fx
        across = np.abs(u) <= b["half"]
        front = across & (v <= b["front"]) & (v > b["front"] - b["line"])
        sides = across & (np.abs(u) > b["half"] - b["line"]) & \
            (v <= b["front"]) & (v > b["front"] - b["sides"])
        col = np.floor((u + 1.5 * dot) / dot).astype(int)
        row = np.floor((2.5 * dot - (v - 1)) / dot).astype(int)
        inside = (col >= 0) & (col < 3) & (row >= 0) & (row < 5)
        digit = np.zeros_like(inside)
        digit[inside] = glyphs[n][row[inside], col[inside]]
        ok = (yy >= 0) & (yy < size) & (xx >= 0) & (xx < size) & (front | sides | digit)
        mask[yy[ok], xx[ok]] = True
    return mask


def check_grids(base, info):
    """Every circuit's starting grid (not an arena's) on the island: its places on its
    track's road (its grounds), each painted on its decal (its front bar's middle
    white, opaque, in the decals' atlas pages). Returns (the circuits with their
    grid, problems)"""
    problems, done, pages = [], 0, {}
    decals = info.get("decals", [])
    for spec in CIRCUITS:
        places, (fx, fy) = start_grid(spec)
        if not places:
            continue
        cid, size = spec["id"], map_size(spec)
        grounds = np.array(Image.open(os.path.join(ASSETS, "img", "maps",
                                                   cid + "-grounds.png")).convert("RGB"))
        road = (grounds[..., 0] == 255) if spec.get("road_red") else \
            (grounds == 255).all(-1)
        decal = next((d for d in decals if (d["x"], d["y"], d["size"]) ==
                      (spec["x0"], spec["y0"], size)), None)
        if decal is None:
            problems.append("%s: no decal for its starting grid" % cid)
            continue
        if decal["page"] not in pages:
            image = info["decalPages"][decal["page"]]["image"]
            pages[decal["page"]] = np.array(Image.open(os.path.join(base, image))
                                            .convert("RGBA"))
        page = pages[decal["page"]]
        rx, ry = decal["rect"][:2]
        bad = []
        for n, (px, py) in enumerate(places, 1):
            # (the box's front bar's middle, its pixel turned as the decal is)
            bx = px + fx * (GRID_BOX["front"] - GRID_BOX["line"] / 2)
            by = py + fy * (GRID_BOX["front"] - GRID_BOX["line"] / 2)
            tx, ty = turn(int(bx), int(by), size, spec["turns"])
            on_road = road[int(py), int(px)] if 0 <= px < size and 0 <= py < size \
                else False
            painted = tuple(page[ry + ty, rx + tx]) == GRID_WHITE + (255,)
            if not (on_road and painted):
                bad.append("%d%s%s" % (n, "" if on_road else " off its road",
                                       "" if painted else " not painted"))
        if bad:
            problems.append("%s's starting grid: place %s" % (cid, ", ".join(bad)))
        else:
            done += 1
    return done, problems


#: The circuit's ground fades into the island's over this much of its square's sides
DECAL_FADE = 64
#: The island's roads through a circuit's square: its ground left out over them (px
#: from their centre), fading over this many px beyond (the road's ribbon seen up to
#: the track's curbs, joining it there: no grass drawn over its end)
DECAL_ROAD_FADE = 4


def decal_image(spec, roads=(), seed=0):
    """The circuit's own ground for the hub (its map, turned): the baked light of its
    faces taken out (the hub lights them by the hour; the props' blob shadows kept),
    its water and lava transparent (the island draws them), and a track's off its
    road over the island's roads crossing its square (`roads`: [(points px, half)],
    their ribbons drawn up to its curbs). A crater's track (Valhalla's) has the
    island's own stone instead of its map's (valhalla_slabs.py, its random numbers
    from `seed`), its decal read between its texels (`smooth`). Returns its image (RGBA, packed into the
    decals' atlas by decal_atlas.py) and its decal entry."""
    cid = spec["id"]
    meta = json.load(open(os.path.join(ASSETS, "json", "maps", cid + ".json")))
    image = np.array(Image.open(os.path.join(ASSETS, "img", "maps", cid + ".png"))
                     .convert("RGB")).astype(np.float64)
    if spec.get("built") or spec.get("unlit"):
        # (no light baked into a built circuit's map: its textures as they are)
        shade = np.ones(image.shape[:2])
    else:
        mod, t = castle() if spec.get("castle") else (_circuit_module(cid), None)
        t = t or mod.build()
        # (the light baked into its map: its faces', or the module's own; Frost Peak's
        # its relief's slopes lit by the sun, shade_of)
        shade = mod.baked_light(t) if hasattr(mod, "baked_light") else \
            mod.shade_of(t["heights"]) if hasattr(mod, "shade_of") else \
            mod.facet_shade(t["grid"])
    # (a night's light coloured: RGB, Toit Néon's)
    albedo = image / np.maximum(shade if shade.ndim == 3 else shade[..., None], 0.3)
    reserved = np.zeros(image.shape[:2], bool)
    for h in meta.get("water", {}).get("colors", []):
        rgb = [int(h[k:k + 2], 16) for k in (1, 3, 5)]
        reserved |= (image == rgb).all(-1)
    # (the light's average brightness kept: the hub's light is about as strong; a
    # night's map drawn as bright as its `night`)
    albedo *= spec.get("night") or float(np.mean(shade))
    if "deck" in spec:
        # (the water under its bridge: the island draws it, the bridge's spans over it)
        x0, y0, x1, y1 = spec["deck"]["water"]
        reserved[y0:y1, x0:x1] = True
    alpha = np.where(reserved, 0, 255).astype(np.float64)
    if "crater" in spec:
        # (a crater: its track's slabs and their edge only, the island's rock, cliffs
        # and lake beside them; its map's ground and void left out)
        size = image.shape[0]
        yy, xx = np.mgrid[0:size, 0:size]
        if "detour" in spec:
            # (its island lap: the stone along the lap on the ground, up to its
            # bridges' planks and its portals' aprons; none on the planks, in its
            # tunnels nor where its race's ring is left: the lake there)
            _, land = detour_road(spec, size)
            d = ndimage.distance_transform_edt(~land)
            alpha = np.clip(2.5 - d, 0, 1) * 255
        else:
            d = cKDTree(race_line(spec)).query(
                np.stack([xx.ravel(), yy.ravel()], axis=1).astype(float))[0]
            d = d.reshape(size, size)
            alpha = np.clip(spec["road_half"] + 2.5 - d, 0, 1) * 255
        # (its slabs the island's own dark stone, along its lap: not its race's blue
        # pixel art; the grid and its sections painted over it below)
        albedo = slab_ground(_centerline(spec), spec["road_half"], start_grid(spec),
                             size, seed)
    if spec.get("arena"):
        # (an arena's ground drawn up to its rim's crest, or to its yard's square:
        # the island's beyond)
        size = image.shape[0]
        yy, xx = np.mgrid[0:size, 0:size]
        if "yard" in spec:
            r = np.maximum(np.abs(xx - size / 2), np.abs(yy - size / 2))
            alpha *= np.clip((spec["yard"] + 8 - r) / 16, 0, 1)
        else:
            r = np.hypot(xx - size / 2, yy - size / 2)
            alpha *= np.clip((spec["rim"] + 16 - r) / 32, 0, 1)
    rgba = np.dstack([np.clip(np.round(albedo), 0, 255),
                      np.round(alpha)]).astype(np.uint8)
    # (its race's starting grid painted on its road: white boxes and numbers)
    rgba[grid_marks(spec, rgba.shape[0]) & (alpha > 0)] = GRID_WHITE + (255,)
    if spec.get("anti_gravity"):
        # (the island's own anti-gravity sections: their blue road and neon)
        rgba = _paint_zones(rgba, spec)
        for zone in island_zones(spec):
            if zone.get("wall"):
                # (the rock behind its curled road: no ground of its own on it; its
                # colours kept, the curled road's mesh reads them)
                reach = zone["half"] + zone["curb"] + ZONE_APRON + spec["road_half"]
                yy, xx = np.mgrid[0:rgba.shape[0], 0:rgba.shape[0]]
                rgba[zone_rock(zone, xx, yy, reach), 3] = 0
    if spec.get("kerbs"):
        rgba = _paint_kerbs(rgba, spec)
    neon = "crater" not in spec and bool(spec.get("anti_gravity") or
                                         cid in SMOOTH_NEON)
    if neon:
        rgba = _ease_neon(rgba)
    rgba = np.rot90(rgba, k=-spec["turns"])
    if spec.get("hills", {}).get("dig"):
        # (its dug track's banks: their earth flank, the soil at their foot)
        rgba = _paint_banks(rgba, spec)
    if roads and not spec.get("arena"):
        grounds = np.array(Image.open(os.path.join(ASSETS, "img", "maps",
                                                   cid + "-grounds.png")).convert("RGB"))
        road = (grounds[..., 0] == 255) if spec.get("road_red") else \
            (grounds == 255).all(-1)
        track = np.rot90(road, k=-spec["turns"])
        rgba = np.ascontiguousarray(rgba)
        rgba[..., 3] = np.round(rgba[..., 3] * _off_roads(spec, rgba.shape[0], roads,
                                                          track)).astype(np.uint8)
    if spec.get("erase_red"):
        rgba = _erase_red(np.ascontiguousarray(rgba), spec["erase_red"])
    entry = {"x": spec["x0"], "y": spec["y0"], "size": rgba.shape[0],
             "fade": DECAL_FADE}
    if neon:
        # (its neon lines read between their texels: hub-decals.ts)
        entry["smooth"] = entry["crisp"] = True
    if spec.get("bare"):
        # (no wild grass on its ground: hub-grass.ts)
        entry["bare"] = True
    if spec.get("swept"):
        # (no weather's cover on it: hub-decals.ts)
        entry["swept"] = True
    if spec.get("lush"):
        # (thick grass on it and round it: hub-decals.ts hubDecalLush, hub-grass.ts)
        entry["lush"] = spec["lush"]
    if "crater" in spec:
        # (its stone's lines smooth, not the texels' stairs: hub-decals.ts)
        entry["smooth"] = True
    return Image.fromarray(np.ascontiguousarray(rgba)), entry


def night_glow(spec, cell, exposure, strongest):
    """A night map's lights (`night`: its module's night_light, the lamps' pools and the
    neon's glow) on its ground at night: the light (linear RGB, a pixel per cell, as
    island1_map.py's glow maps) on its yard only, turned, and its box (cells: x, y,
    width, height); (None, None) for the others. `exposure`, `strongest`: the glow
    maps' (light = strongest * (1 - exp(-sum * exposure)))"""
    if not spec.get("night"):
        return None, None
    mod = _circuit_module(spec["id"])
    lamps = np.clip(mod.night_light(mod.build()), 0, None)
    size = lamps.shape[0]
    yy, xx = np.mgrid[0:size, 0:size]
    r = np.maximum(np.abs(xx - size / 2), np.abs(yy - size / 2))
    lamps = np.rot90(lamps * (r <= spec["yard"])[..., None], k=-spec["turns"])
    n = size // cell
    # (each cell's point the mean of the 16 px round it)
    pad = np.pad(lamps, ((cell // 2, cell), (cell // 2, cell), (0, 0)))
    blocks = pad[:(n + 1) * cell, :(n + 1) * cell].reshape(
        n + 1, cell, n + 1, cell, 3).mean(axis=(1, 3))
    # (the map's light a factor on its colours, as the glow maps' sum: no sRGB decoding,
    # a pool's dim edge would go out)
    light = strongest * (1 - np.exp(-blocks * exposure))
    return light, (spec["x0"] // cell, spec["y0"] // cell, n + 1, n + 1)


def _off_roads(spec, size, roads, track):
    """A track's decal (turned: map px from its corner) kept off the island's roads
    crossing its square, not on its own road: its alpha's factor (0 on them)"""
    x0, y0 = spec["x0"], spec["y0"]
    keep = np.ones((size, size))
    for pts, half in roads:
        pts = np.asarray(pts, np.float64) - [x0, y0]
        if (pts.max(0) < -half).any() or (pts.min(0) > size + half).any():
            continue
        line = np.ones((size, size), bool)
        for a, b in zip(pts[:-1], pts[1:]):
            n = max(2, int(np.hypot(*(b - a))) + 1)
            xs = np.round(np.linspace(a[0], b[0], n)).astype(int)
            ys = np.round(np.linspace(a[1], b[1], n)).astype(int)
            ok = (xs >= 0) & (ys >= 0) & (xs < size) & (ys < size)
            line[ys[ok], xs[ok]] = False
        if line.all():
            continue
        dist = ndimage.distance_transform_edt(line)
        keep = np.minimum(keep, np.clip((dist - half) / DECAL_ROAD_FADE, 0, 1))
    return np.where(track, 1.0, keep)


def _erase_red(rgba, boxes):
    """The decal's red paint in each box (x0, y0, x1, y1, px) painted over: each row's
    red run filled in from the ground on either side of it"""
    out = rgba.copy()
    for x0, y0, x1, y1 in boxes:
        part = out[y0:y1, x0:x1, :3].astype(np.int32)
        # (red or pinkish, not orange: its blue about its green)
        red = (part[..., 0] > part[..., 1] + 15) & (part[..., 2] > part[..., 1] - 25)
        for j in range(part.shape[0]):
            keep = np.nonzero(~red[j])[0]
            if not red[j].any() or len(keep) == 0:
                continue
            cols = np.arange(part.shape[1])
            for c in range(3):
                part[j, :, c] = np.interp(cols, keep, part[j, keep, c])
        out[y0:y1, x0:x1, :3] = part.astype(np.uint8)
    return out


def stamp_circuits(fin, cell, names, prop_types, a_bits, ids=None, ramps=None,
                   seed=0):
    """Stamps every circuit (`ids`: those only) into fin (heights px, biome, water,
    road, lava, the road's distance, the attributes). Returns (props [type, x, y,
    scale, rot], roads [[x, y]...] px, the roads' half widths, the squares' mask); an
    arena has no road of its own. `ramps`: {circuit id: its spur road's points px,
    from the island's road to its start} for the raised ones (`roof`); `seed`: their
    façades' random numbers (local_random)"""
    H, W = fin["h"].shape
    props, roads, halves = [], [], []
    mask = np.zeros((H, W), bool)
    for spec in CIRCUITS:
        if ids is not None and spec["id"] not in ids:
            continue
        ramp = (ramps or {}).get(spec["id"])
        if ramp is not None and "link" in spec:
            # (its spur road on to its track: ninja_castle.py)
            ramp = list(ramp) + [list(p) for p in spec["link"][0]]
        p, r = _stamp(spec, fin, cell, names, prop_types, mask, ramp, seed)
        props += p
        if r is not None:
            half = spec.get("ribbon_half", spec["road_half"])
            if spec.get("castle"):
                # (its ribbon in off its floors' lips: ninja_castle.py)
                r, lips = ribbon_on_floors(r, spec, castle()[0].SIZE, cell, half)
                print("castle: %d points of its ribbon drawn in off a floor's lip"
                      % lips)
            pieces = [r]
            if "detour" in spec:
                # (its island lap's ribbons: one for each stretch on the ground,
                # _track; none under its sections on a rock wall: their curled road's
                # mesh and their paint are the road there, the rock under its edge)
                size = map_size(spec)
                pieces = list(r)
                for zone in island_zones(spec):
                    if not zone.get("wall"):
                        continue
                    cut = 0
                    for k, piece in enumerate(list(pieces)):
                        pts = np.array(piece, float)
                        mx, my = unturn(pts[:, 0] - spec["x0"], pts[:, 1] - spec["y0"],
                                        size, spec["turns"])
                        dist, s, _ = zone_frame(zone, mx, my)
                        under = (dist < 3) & \
                            (zone_wall_foot(zone, s) < half + ZONE_RIBBON)
                        if not under.any():
                            continue
                        assert not under[:2].any() and not under[-2:].any()
                        k0, k1 = np.flatnonzero(under)[[0, -1]]
                        # (a sample short of it either side: the roads' evening,
                        # road_surface.py, a band beyond the ribbon's edges, off
                        # the rock)
                        pieces[k:k + 1] = [piece[:k0 - 1], piece[k1 + 2:]]
                        cut += 1
                        break
                    assert cut == 1
            for piece in pieces:
                roads.append(piece)
                halves.append(half)
        if ramp is not None and "link" in spec:
            # (its link's ribbon: from the spur road's end on)
            roads.append([[int(round(x)), int(round(y))]
                          for x, y in ramp[-len(spec["link"][0]) - 2:]])
            halves.append(spec["link"][1])
    a_water, a_road, a_bridge, a_lava = a_bits
    # (the flags alone: the biome has its own array, fin["biome"])
    attrs = np.where(fin["water"], a_water, 0).astype(np.uint8)
    attrs |= np.where(fin["road"], a_road, 0).astype(np.uint8)
    attrs |= np.where(fin["bridge"], a_bridge, 0).astype(np.uint8)
    attrs |= np.where(fin["lava"], a_lava, 0).astype(np.uint8)
    if "deck" in fin:
        # (the bridges' decks: the water's bit too, the water drawn under them)
        attrs |= np.where(fin["deck"] & fin["bridge"], a_water, 0).astype(np.uint8)
    # (some circuits only, stamped late: the attributes changed in their squares
    # only, the bits set since elsewhere kept)
    fin["attrs"] = attrs if ids is None else np.where(mask, attrs, fin["attrs"])
    return props, roads, halves, mask


def _stamp(spec, fin, cell, names, prop_types, mask, ramp=None, seed=0):
    cid = spec["id"]
    meta = json.load(open(os.path.join(ASSETS, "json", "maps", cid + ".json")))
    img = lambda name: np.array(Image.open(os.path.join(ASSETS, "img", "maps", name))
                                .convert("RGB")).astype(np.int32)
    grounds = img(cid + "-grounds.png")
    colors = img(cid + ".png")
    size = colors.shape[0]
    if os.path.exists(os.path.join(ASSETS, "img", "maps", cid + "-heights.png")):
        heights_img = img(cid + "-heights.png")
        scale = meta.get("heightScale", 1.0)
        level = heights_img[..., 0] + (heights_img[..., 1] / 256
                                       if meta.get("heightPrecise") else 0)
        rel = (level - ZERO_LEVEL) / 127 * scale
    else:
        # (a flat circuit: no heightmap)
        rel = np.zeros(colors.shape[:2])

    def palette(hexes):
        m = np.zeros(colors.shape[:2], bool)
        for h in hexes:
            rgb = [int(h[k:k + 2], 16) for k in (1, 3, 5)]
            m |= (colors == rgb).all(-1)
        return m

    water_hex = meta.get("water", {}).get("colors", [])
    # (the circuit's "water" colors: blue ones are water, the warm ones lava)
    blue = [h for h in water_hex if int(h[5:7], 16) > int(h[1:3], 16)
            or spec.get("water_all")]
    warm = [h for h in water_hex if h not in blue]
    c_water = palette(blue)
    c_lava = palette(warm)
    # (its road white on its grounds, or full speed: its red, `road_red`)
    c_road = (grounds[..., 0] == 255) if spec.get("road_red") else \
        (grounds == 255).all(-1)
    if "detour" in spec:
        # (the island's own lap alone: road along it on the ground, on its bridges and
        # before its portals; the rest of its race's ring no road, the lake there)
        c_road = detour_road(spec, size)[0]
    if spec.get("anti_gravity"):
        # (the island's own anti-gravity sections: road, their rounded inner side too)
        z_road, z_apron = zone_road(spec, size)
        c_road = (c_road & ~z_apron) | z_road

    turns = spec["turns"]
    # (a map wider than its square: its middle only)
    crop = _crop(spec, size)
    n = (size - 2 * crop) // cell + 1
    i0, j0 = (spec["x0"] + crop) // cell, (spec["y0"] + crop) // cell
    H, W = fin["h"].shape
    jj, ii = np.mgrid[0:n, 0:n]
    # Each island point of the square: the circuit's pixel under it, the 16 px block
    # around it (a cell's share of road, water, lava)
    u = ii * cell + crop
    v = jj * cell + crop
    cx, cy = unturn(u, v, size, turns)
    cx = np.clip(cx, 0, size - 1)
    cy = np.clip(cy, 0, size - 1)
    half = cell // 2

    def share(m):
        f = ndimage.uniform_filter(m.astype(np.float64), size=cell, mode="nearest")
        return f[cy, cx]

    h_rel = rel[cy, cx]
    water = share(c_water) > 0.5
    lava = share(c_lava) > 0.5
    road = share(c_road) > 0.35
    deck = np.zeros(h_rel.shape, bool)
    if "deck" in spec:
        water, deck, h_rel = _deck(spec, cx, cy, water, rel, h_rel)
    # The square's border: water and lava filled in near its sides (no channel stopping
    # at the side; a circuit at the sea's: its water joins the island's), the ground
    # there at least the border's
    edge = np.minimum.reduce([ii, jj, n - 1 - ii, n - 1 - jj])
    edge_fill = spec.get("edge_fill", EDGE_FILL)
    fill = edge < edge_fill
    if not spec.get("sea"):
        water &= ~fill
    lava &= ~fill
    t = np.clip(1 - edge / edge_fill, 0, 1)
    h_rel = np.where(fill, np.maximum(h_rel, h_rel * (1 - t)), h_rel)
    arena = spec.get("arena", False)
    if arena and "roof" not in spec:
        # (its gates: cut down along the island's roads crossing the square)
        d_road = fin["road_dist"][j0:j0 + n, i0:i0 + n] * cell
        h_rel = np.minimum(h_rel, np.maximum(d_road - GATE_HALF, 0) * GATE_SLOPE)
    # (no specks)
    for m in (water, lava):
        lab, k = ndimage.label(m)
        sizes = np.bincount(lab.ravel())
        m &= (sizes >= 4)[lab] & (lab > 0)
    if "lake" in spec:
        water, h_rel = _lake(spec, water, h_rel)
    if spec.get("castle"):
        # (its floors terraced on the island's points, its moat, the causeway of its
        # spur road: ninja_castle.py)
        h_rel, water, road, walls = relief(spec, size, cx, cy, ii, jj, h_rel, water,
                                           road, ramp, cell)
    if spec.get("run"):
        # (Frost Peak's snow beside its turns at the tunnels' foot levelled, its bank
        # beyond: frost_run.py)
        h_rel = flatten_turns(cx, cy, h_rel, water)
    if "hills" in spec:
        # (a flat map's relief on the island, its track level across: forest_relief.py)
        h_rel = forest_hills(spec, _centerline(spec), cx, cy, start_grid(spec)[0],
                             island_zones(spec))
    if "crater" in spec:
        # (its relief, its lake and its wall laid below, with the points round its
        # square: valhalla_crater.py lay_crater; its map's void no water here)
        h_rel = np.zeros(h_rel.shape)
        water = np.zeros(water.shape, bool)

    # The island's ground around the square: its median there is the circuit's 0
    ring = np.zeros((H, W), bool)
    ring[max(0, j0 - 2):j0 + n + 2, max(0, i0 - 2):i0 + n + 2] = True
    ring[j0:j0 + n, i0:i0 + n] = False
    land = ring & ~fin["water"] & ~fin["lava"]
    # (a circuit at the sea: at its own height over the sea's)
    base = float(spec["base"]) if "base" in spec else float(np.median(fin["h"][land]))
    if "base_at" in spec:
        # (at the island's ground at a point of its own: its gate's road)
        base = float(fin["h"][int(round(spec["base_at"][1] / cell)),
                              int(round(spec["base_at"][0] / cell))])

    h = base + h_rel
    if spec.get("fit"):
        # (its border fitted to the island's ground round it: a level and a share of
        # a tilt north to south)
        base, tilt = _fit(fin, land, h_rel, i0, j0, n, spec["fit"])
        # (its lowest point, the torrent, `floor` px over the sea at least: under it
        # the sea's waves would show through)
        low = float((h_rel + tilt * (jj - n / 2)).min())
        fitted, base = base, max(base, spec.get("floor", -np.inf) - low)
        h = base + h_rel + tilt * (jj - n / 2)
        print("circuit %s: fitted to the slope, tilted %.1f %% north to south, raised "
              "%.0f px over its fit (its lowest point %.0f px)" % (
                  cid, 100 * tilt / cell, base - fitted, base + low))
    if spec.get("tilt"):
        # (on the plane of the island's ground round the square, its least squares
        # fit over the ring: the circuit's 0 its height at the square's middle)
        J, I = np.nonzero(land)
        A = np.c_[I - i0 - n / 2, J - j0 - n / 2, np.ones(len(I))]
        (gi, gj, base), *_ = np.linalg.lstsq(A, fin["h"][J, I], rcond=None)
        h = base + gi * (ii - n / 2) + gj * (jj - n / 2) + h_rel
        print("circuit %s: tilted %.1f %% (%.2f, %.2f px a cell)" % (
            cid, 100 * math.hypot(gi, gj) / cell, gi, gj))
    volcano = meta.get("volcano")
    if volcano:
        vx, vy = volcano["x"], volcano["y"]
        r = np.hypot(cx - vx, cy - vy)
        crater = lava & (r < volcano["craterRadius"] + 30)
        h = np.where(crater, base + volcano["lavaHeight"], h)
    else:
        r = np.full(h.shape, np.inf)
    # (the lava streams: their surface flat across, a little under their banks)
    stream = lava & (np.isinf(r) | (r >= (volcano or {}).get("craterRadius", 0) + 30))
    if stream.any():
        low = ndimage.minimum_filter(h, size=3)
        h = np.where(stream, low, h)
    if not spec.get("torrent"):
        h = np.where(water, base + WATER_SURFACE, h)
    if spec.get("despike"):
        # (its sheer edges' lone points, off its road, brought within `despike` px of
        # their 3x3 neighbours' median: check_island.py's SPIKE)
        for _ in range(4):
            med = ndimage.median_filter(h, 3, mode="nearest")
            h = np.where(road, h, np.clip(h, med - spec["despike"], med + spec["despike"]))

    biome = np.full(h.shape, names.index(spec.get("biome", "jungle")))
    if "volcano_radius" in spec:
        biome[r < spec["volcano_radius"]] = names.index("volcano")

    if "roof" in spec:
        # (a deck raised on its building: only its footprint laid, its ramp or its door)
        door = spec["roof"].get("door")
        props = _roof(spec, fin, cell, size, i0, j0, n, base, h_rel,
                      (biome, names.index(spec["roof"]["walls"])), mask,
                      None if door else ramp, _props(spec, meta, size, prop_types),
                      prop_types)
        props += _shell(spec, fin, cell, size, prop_types, None if door else ramp, seed)
        if door:
            props += _door(spec, fin, cell, size, prop_types, meta, ramp, mask)
        _report(cid, base, i0, j0, n, props, water, lava, road)
        return props, None

    # --- Into the island
    sl = (slice(j0, j0 + n), slice(i0, i0 + n))
    before = fin["h"].copy() if arena or "crater" in spec else None
    mask[sl] = True
    fin["h"][sl] = h
    fin["biome"][sl] = biome
    fin["water"][sl] = water
    fin["lava"][sl] = lava
    if not arena:
        fin["road"][sl] = road
    fin["bridge"][sl] = deck
    fin["frozen"][sl] = False
    if spec.get("castle"):
        # (its moat's banks as they are: its stone base straight out of the water, its
        # banks over it, ninja_castle.py; island1_map.py's shape_banks leaves them)
        if "banks_kept" not in fin:
            fin["banks_kept"] = np.zeros(fin["h"].shape, bool)
        fin["banks_kept"][sl] = True
        # (its terraces and walls as they are too: the roads' evening moves its
        # road's own floor only, road_surface.py even_roads)
        if "walls_kept" not in fin:
            fin["walls_kept"] = np.zeros(fin["h"].shape, bool)
        fin["walls_kept"][sl] = walls
    # (a circuit at the sea: its water the sea's)
    fin["sea"][sl] = water if spec.get("sea") else False
    if deck.any():
        # (its bridge's deck: the island's bridges', the water drawn under it)
        if "deck" not in fin:
            fin["deck"] = np.zeros(fin["h"].shape, bool)
        fin["deck"][sl] |= deck

    crater_field = None
    if arena:
        _rim(spec, fin, cell, size, base, h_rel, before)
    elif "crater" in spec:
        # (its crater: the square's points and those round it, its wall falling back
        # to the island's ground; no blend of the square's border)
        bored = spec["crater"].get("tunnel") and ramp is not None
        if bored:
            # (its spur road bored under the wall, valhalla_gate.py: straight from
            # its junction to its end on the track)
            ramp = [ramp[0], ramp[-1]]
        crater_win, crater_field = lay_crater(
            spec, fin, before, cell, names, base, i0, j0, n, size, race_line(spec),
            start_grid(spec)[0], island_zones(spec),
            lambda x, y: unturn(x - spec["x0"], y - spec["y0"], size, turns), ramp,
            shape_gate(spec, fin, cell, ramp) if bored else None,
            _centerline(spec) if "detour" in spec else None)
        water = fin["water"][sl].copy()
    else:
        _ease(fin, i0, j0, n, fin.get("roads_kept") if spec.get("keep_roads") else None,
              spec.get("blend", BLEND), spec.get("ramp"), cell, spec.get("smooth"))
        # (its square and ring: the ground laid for it, no half tunnel cut there,
        # mountain_roads.py)
        if "ring" not in fin:
            fin["ring"] = np.zeros(fin["h"].shape, bool)
        b = spec.get("blend", BLEND)
        fin["ring"][max(0, j0 - b):j0 + n + b, max(0, i0 - b):i0 + n + b] = True
    if spec.get("spill"):
        _spill(spec, fin, i0, j0, n, names.index(spec["biome"]), mask)
    if "cut" in spec and ramp is not None:
        # (its spur road cut into its relief and the ring, after they are laid)
        _cut(spec, fin, cell, ramp, mask)

    props = _props(spec, meta, size, prop_types)
    if crater_field is not None:
        # (its map's trees and runestones: those on its ledges only, none in the
        # lake, on a cliff or up the wall)
        props = on_ledges(props, crater_win, crater_field, cell)
        if "detour" in spec:
            # (none on its island lap's road, where its race's map had a ledge)
            lap = cKDTree(track_px(spec))
            props = [p for p in props
                     if lap.query([p[1], p[2]])[0] > spec["road_half"] + LAP_CLEAR]
        # (none on its anti-gravity sections, nor on the ledge under their low edge)
        for zone in island_zones(spec):
            reach = zone["half"] + zone["curb"] + ZONE_APRON
            line = np.array([to_island(spec, x, y, size) for x, y in zone["points"]])
            props = [p for p in props
                     if np.hypot(line[:, 0] - p[1], line[:, 1] - p[2]).min() > reach]
    if spec.get("run"):
        # (Frost Peak's tunnels, nets, banners, finish banner and chairlift, on its
        # relief as laid)
        props += lay_run(spec, meta, fin, cell, prop_types, track_px(spec),
                         HUB_PROP_SCALE)
    if spec.get("castle"):
        # (Dédale Ninja's walls, roofs, galleries, gates, keep and banners on its
        # relief as laid; its trees turned by position, none on its spur road)
        props = off_spur(props, ramp) + lay_castle(spec, meta, fin, cell, prop_types,
                                                   size, ramp, seed)
        props = spin(props, prop_types, ("sakura", "pine", "rock"), seed)
    if not arena:
        # (none on the island's roads crossing a track's square, off its road: drawn
        # through its ground, decal_image; fin's road distance still the island's)
        props = [p for p in props if not _on_island_road(p, fin, cell, i0, j0, n,
                                                         road)]
    if arena:
        # (no track: the island's roads cross it)
        _report(cid, base, i0, j0, n, props, water, lava, road)
        return props, None
    return _track(spec, fin, cell, size, i0, j0, n, ii, jj, base, props, water, lava,
                  road)


def _on_island_road(prop, fin, cell, i0, j0, n, road):
    """A circuit's prop on one of the island's roads crossing its square, off the
    track's own road"""
    i = min(max(int(round(prop[1] / cell)) - i0, 0), n - 1)
    j = min(max(int(round(prop[2] / cell)) - j0, 0), n - 1)
    gi = min(i0 + i, fin["road_dist"].shape[1] - 1)
    gj = min(j0 + j, fin["road_dist"].shape[0] - 1)
    return fin["road_dist"][gj, gi] * cell < ISLAND_ROAD_CLEAR and not road[j, i]


def _ease(fin, i0, j0, n, keep=None, blend=BLEND, ramp=None, cell=16, smooth=None):
    """The ring around: the island's ground eased into the square's border over
    `blend` cells (`keep`: a weight per cell, 1 where the island's ground is kept as it
    was: its roads); along a `ramp` (its line px, its half width px, its blend cells:
    a spur road coming down to a terrace) over longer, the way fading back to `blend`
    over as much again beyond its half width. A border with its own relief (`smooth`:
    cells) is drawn out smoothed (its ridges and gullies blurred along it over the
    first half of the ring: no streaks straight out of it)"""
    H, W = fin["h"].shape
    J, I = np.mgrid[0:H, 0:W]
    ni = np.clip(I, i0, i0 + n - 1)
    nj = np.clip(J, j0, j0 + n - 1)
    d = np.hypot(I - ni, J - nj)
    if ramp:
        line, half, long_blend = ramp
        pts = np.asarray(line, np.float64)
        X, Y = I * cell, J * cell
        near = np.full(d.shape, np.inf)
        for a, b in zip(pts[:-1], pts[1:]):
            ab = b - a
            t = np.clip(((X - a[0]) * ab[0] + (Y - a[1]) * ab[1]) / (ab @ ab), 0, 1)
            near = np.minimum(near, np.hypot(X - a[0] - t * ab[0], Y - a[1] - t * ab[1]))
        k = np.clip((near - half) / half, 0, 1)
        blend = long_blend + (blend - long_blend) * k * k * (3 - 2 * k)
    zone = (d > 0) & (d < blend) & ~fin["water"] & ~fin["lava"] & ~fin["bridge"]
    w = np.clip(d / blend, 0, 1)
    w = w * w * (3 - 2 * w)
    if keep is not None:
        w = np.maximum(w, keep)
    target = fin["h"][nj, ni]
    if smooth:
        square = ndimage.gaussian_filter(fin["h"][j0:j0 + n, i0:i0 + n], smooth,
                                         mode="nearest")
        t = np.clip(2 * d / blend, 0, 1)
        t = t * t * (3 - 2 * t)
        target = target * (1 - t) + square[nj - j0, ni - i0] * t
    fin["h"] = np.where(zone, target * (1 - w) + fin["h"] * w, fin["h"])


def _fit(fin, land, h_rel, i0, j0, n, share):
    """A circuit with its own relief at its borders (`fit`): the level and the tilt
    north to south (px a cell) setting it on the island's ground round its square (the
    island's dry points of the ring against the circuit's nearest border point, least
    squares), `share` of the tilt kept; its level the median left with that tilt"""
    J, I = np.nonzero(land)
    jc = np.clip(J - j0, 0, n - 1)
    ic = np.clip(I - i0, 0, n - 1)
    out = fin["h"][J, I] - h_rel[jc, ic]
    A = np.c_[np.ones(len(J)), jc - n / 2]
    (_, tilt), *_ = np.linalg.lstsq(A, out, rcond=None)
    tilt *= share
    return float(np.median(out - tilt * (jc - n / 2))), float(tilt)


def _cut(spec, fin, cell, road, mask):
    """A spur road cut into a circuit's relief and its ring (`cut`; `road`: its points
    px, from the island's road to the track): the ground along it set to a straight
    grade from the road it leaves to the track (each end's ground), eased into the
    road it leaves over `join` px; within `half` px of its centreline that profile, its
    sides sloping `side` px per px back to the ground (cut down or filled up); its road
    bit set in the square (the circuit's own road there laid first, its spur's not);
    the props of the square kept off it (mask: its cells are the circuit's)"""
    cut = spec["cut"]
    pts = np.asarray(road, np.float64)
    dense = [pts[0]]
    for a, b in zip(pts[:-1], pts[1:]):
        k = max(1, int(math.ceil(np.hypot(*(b - a)) / 4)))
        dense += [a + (b - a) * (q + 1) / k for q in range(k)]
    pts = np.array(dense)
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(pts, axis=0).T))])
    H, W = fin["h"].shape
    h0 = float(facet_heights(fin["h"], *pts[0], cell))
    h1 = float(facet_heights(fin["h"], *pts[-1], cell))
    # (the profile: the straight grade, eased from the ground's along the road's first
    # stretch, where it leaves the road it joins)
    ground = np.array([facet_heights(fin["h"], x, y, cell) for x, y in pts])
    line = h0 + (h1 - h0) * s / s[-1]
    k = np.clip(s / cut["join"], 0, 1)
    k = k * k * (3 - 2 * k)
    profile = ground * (1 - k) + line * k
    reach = cut["half"] + 160
    i0 = max(0, int((pts[:, 0].min() - reach) // cell))
    i1 = min(W, int((pts[:, 0].max() + reach) // cell) + 2)
    j0 = max(0, int((pts[:, 1].min() - reach) // cell))
    j1 = min(H, int((pts[:, 1].max() + reach) // cell) + 2)
    J, I = np.mgrid[j0:j1, i0:i1]
    dist, idx = cKDTree(pts).query(np.stack([I.ravel() * cell, J.ravel() * cell], 1))
    dist, idx = dist.reshape(I.shape), idx.reshape(I.shape)
    # (beyond its ends, but on its core: the road it leaves, the track's own relief)
    on = ((idx > 0) & (idx < len(pts) - 1)) | (dist <= cut["half"])
    target = profile[idx]
    cur = fin["h"][j0:j1, i0:i1].copy()
    slack = np.maximum(dist - cut["half"], 0) * cut["side"]
    new = np.clip(cur, target - slack, target + slack)
    keep = fin["water"][j0:j1, i0:i1] | fin["bridge"][j0:j1, i0:i1] | \
        fin["lava"][j0:j1, i0:i1] | ~on
    fin["h"][j0:j1, i0:i1] = np.where(keep, cur, new)
    moved = np.abs(new - cur)[~keep]
    in_square = mask[j0:j1, i0:i1]
    fin["road"][j0:j1, i0:i1] |= in_square & (dist <= 28) & on
    print("circuit %s: its spur road cut %.0f px from %.0f to %.0f px (%.1f %%), the "
          "ground moved up to %.0f px" % (spec["id"], s[-1], h0, h1,
                                          100 * abs(h1 - h0) / s[-1],
                                          moved.max() if moved.size else 0))


def _spill(spec, fin, i0, j0, n, biome, mask):
    """The circuit's biome spilt round its square (`spill`: up to this many cells out),
    a noisy edge (its own random numbers, a smooth noise), never on the water, the lava
    nor another circuit: its square no hard edge on the island's ground"""
    H, W = fin["h"].shape
    reach = spec["spill"]
    win = (slice(max(0, j0 - reach), min(H, j0 + n + reach)),
           slice(max(0, i0 - reach), min(W, i0 + n + reach)))
    J, I = np.mgrid[win]
    d = np.hypot(I - np.clip(I, i0, i0 + n - 1), J - np.clip(J, j0, j0 + n - 1))
    rng = np.random.default_rng(len(spec["id"]) * 977 + 1)
    shape = J.shape
    g = rng.uniform(0, 1, (shape[0] // SPILL_FEATURE + 3, shape[1] // SPILL_FEATURE + 3))
    noise = np.clip(ndimage.zoom(g, SPILL_FEATURE, order=3)[:shape[0], :shape[1]], 0, 1)
    spilt = (d > 0) & (d < reach * (0.35 + 0.65 * noise)) & ~fin["water"][win] & \
        ~fin["lava"][win] & ~fin["sea"][win] & ~mask[win]
    fin["biome"][win] = np.where(spilt, biome, fin["biome"][win])


def _smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def deck_spans(spec):
    """A circuit's bridge's spans (map px, before it is turned): their middles, their
    length (px)"""
    s0, s1, count = spec["deck"]["spans"]
    length = (s1 - s0) / count
    return [(s0 + length * (k + 0.5), spec["deck"]["axis"]) for k in range(count)], length


def _deck(spec, cx, cy, water, rel, h_rel):
    """A circuit's bridge over its own water (`deck`; cx, cy: the map's px under the
    square's points): the water going on under it (its painted deck), its points there
    the deck's (both bits: the island's bridges'), the deck level at its relief's
    highest there from its spans' one end to the other (and DECK_LEVEL_PAD px beyond),
    its ramps down to the circuit's 0 over `ramp` px beyond, across its relief's band. Returns the water, the deck's
    points and the relative heights"""
    d = spec["deck"]
    x0, y0, x1, y1 = d["water"]
    rise = float(rel[y0:y1, x0:x1].max())
    s0, s1, _ = d["spans"]
    _, length = deck_spans(spec)
    under = (cx >= x0) & (cx < x1) & (cy >= y0) & (cy < y1)
    across = np.abs(cy - d["axis"])
    # (the spans' half width, their rails, and a cell: bridges.py's DECK_WIDEN)
    deck = under & (across <= length / 2 + 16)
    water = (water | under) & ~deck
    a, b = s0 - DECK_LEVEL_PAD, s1 + DECK_LEVEL_PAD
    up = _smoothstep(a - d["ramp"], a, cx) * (1 - _smoothstep(b, b + d["ramp"], cx))
    h_rel = np.where(across <= d["band"], rise * up, h_rel)
    return water, deck, h_rel


def _lake(spec, water, h_rel):
    """A void's water as a lake (`lake`: its outline's rounding and its noise, cells):
    the void's straight sides (its region's rectangle, the square's filled border)
    rounded and made uneven, never grown (its own random numbers, a smooth noise); the
    void's ground left out of it eased up to the circuit's 0 away from the water
    (no step along the region's side). Returns the water and the relative heights"""
    sigma, wobble = spec["lake"]
    rng = np.random.default_rng(len(spec["id"]) * 977 + 2)
    n = water.shape[0]
    g = rng.uniform(-1, 1, (n // SPILL_FEATURE + 3, n // SPILL_FEATURE + 3))
    noise = ndimage.zoom(g, SPILL_FEATURE, order=3)[:n, :n]
    soft = ndimage.gaussian_filter(water.astype(np.float64), sigma)
    lake = water & (soft + wobble * noise > 0.5)
    lab, _ = ndimage.label(lake)
    sizes = np.bincount(lab.ravel())
    lake &= (sizes >= 4)[lab] & (lab > 0)
    d = ndimage.distance_transform_edt(~lake)
    h_rel = np.where(lake, h_rel, h_rel * np.clip(1 - (d - 1) / 3, 0, 1))
    return lake, h_rel


def _rim(spec, fin, cell, size, base, h_rel, before):
    """An arena's rim: beyond its crest (`rim`: from its centre, px) the crest's
    height eased down into the island's ground over `apron` px all round (a round
    mound, past its square's sides and corners), cut down along the island's roads as
    its gates; the island's water, lava and bridges left as they were"""
    H, W = fin["h"].shape
    crest_r, apron = spec["rim"], spec["apron"]
    cxp, cyp = spec["x0"] + size / 2, spec["y0"] + size / 2
    n = h_rel.shape[0]
    jj, ii = np.mgrid[0:n, 0:n]
    r_sq = np.hypot(ii * cell + spec["x0"] - cxp, jj * cell + spec["y0"] - cyp)
    crest = float(np.median(h_rel[np.abs(r_sq - crest_r) < cell]))
    reach = int(math.ceil((crest_r + apron) / cell)) + 1
    ci, cj = int(cxp // cell), int(cyp // cell)
    win = (slice(max(0, cj - reach), min(H, cj + reach)),
           slice(max(0, ci - reach), min(W, ci + reach)))
    J, I = np.mgrid[win]
    r = np.hypot(I * cell - cxp, J * cell - cyp)
    t = np.clip((r - crest_r) / apron, 0, 1)
    fall = 1 - t * t * (3 - 2 * t)
    d_road = fin["road_dist"][win] * cell
    rel = np.minimum(crest, np.maximum(d_road - GATE_HALF, 0) * GATE_SLOPE)
    eased = fall * (base + rel) + (1 - fall) * before[win]
    zone = (r >= crest_r) & ~fin["water"][win] & ~fin["lava"][win] & ~fin["bridge"][win]
    fin["h"][win] = np.where(zone, eased, fin["h"][win])


def _roof(spec, fin, cell, size, i0, j0, n, base, h_rel, biome, mask, ramp, props,
          prop_types):
    """A raised arena (`roof`): its deck (out to `edge` px from its middle, a square)
    `height` px over the island's ground round its square (`base`), its relief on it,
    its walls falling to the island's ground over `fall` px; nothing changed in its
    square beyond them (the ground, the biome, the flags, the props as they were); its
    spur road's last stretch a ramp up onto the deck (`ramp`: its points px, from the
    island's road to the start); `biome`: the deck's (per point) and its walls' (the
    ramp's sides' too). Returns its props on its deck only, and its ramp's walls"""
    roof = spec["roof"]
    edge, fall = roof["edge"], roof["fall"]
    cxp, cyp = spec["x0"] + size / 2, spec["y0"] + size / 2
    sl = (slice(j0, j0 + n), slice(i0, i0 + n))
    jj, ii = np.mgrid[0:n, 0:n]
    d = np.maximum(np.abs((i0 + ii) * cell - cxp), np.abs((j0 + jj) * cell - cyp))
    deck = d <= edge
    foot = d <= edge + fall
    before = fin["h"][sl].copy()
    deck_h = base + roof["height"] + h_rel
    # (the walls: from the nearest point of the deck's edge down to the ground)
    _, (nj, ni) = ndimage.distance_transform_edt(~deck, return_indices=True)
    t = np.clip((d - edge) / fall, 0, 1)
    walls = deck_h[nj, ni] * (1 - t) + before * t
    fin["h"][sl] = np.where(deck, deck_h, np.where(foot, walls, before))
    biome, walls_biome = biome
    fin["biome"][sl] = np.where(deck, biome, np.where(foot, walls_biome,
                                                     fin["biome"][sl]))
    for key in ("water", "lava", "bridge", "frozen", "sea"):
        fin[key][sl] &= ~foot
    # (the square's: its building's footprint out to its façades, ROOF_SHELL; the
    # island's props there removed)
    mask[sl] |= foot | (d <= _shell_inner(edge, cell) + ROOF_SHELL["reach"] + cell / 4)
    walls = []
    if ramp is not None:
        walls = _ramp(spec, fin, cell, (cxp, cyp), ramp, walls_biome, mask,
                      prop_types.index(ROOF_SHELL["type"]))
    print("circuit %s: deck %.0f..%.0f px over the ground's %.0f..%.0f (walls %.0f px "
          "high at least)" % (spec["id"], deck_h[deck].min(), deck_h[deck].max(),
                              before[foot].min(), before[foot].max(),
                              (deck_h - before)[deck].min()))
    kept = []
    for p in props:
        if max(abs(p[1] - cxp), abs(p[2] - cyp)) <= edge - 4:
            kept.append(p)
    return kept + walls


def _ramp(spec, fin, cell, centre, road, names_biome, mask, kind):
    """A raised arena's ramp: its spur road's last `ramp` px before the deck's edge
    (along the road) raised from the island's ground at its foot to the deck at its
    top, a straight slope, level across out to its walls (ROOF_RAMP_WALL: every point
    of a facet reaching within their inner face), the ground beyond untouched: its
    one facet of slope behind their face; the biome under it the arena's. Its walls
    along each side, from the deck's edge down past its foot (their cells in `mask`,
    and in fin["roof_walls"]: kept clear by the dressing after). Returns the walls'
    props [type, x, y, scale, rot, hue]"""
    length, half = spec["roof"]["ramp"]
    edge = spec["roof"]["edge"]
    wall = ROOF_RAMP_WALL
    inner, outer = wall["inner"], wall["outer"]
    pts = np.asarray(road, np.float64)
    # (dense: every 2 px)
    dense = [pts[0]]
    for a, b in zip(pts[:-1], pts[1:]):
        k = max(1, int(math.ceil(np.hypot(*(b - a)) / 2)))
        dense += [a + (b - a) * (q + 1) / k for q in range(k)]
    pts = np.array(dense)
    cheb = np.max(np.abs(pts - centre), axis=1)
    k_in = int(np.argmax(cheb <= edge))
    step = np.concatenate([[0], np.hypot(*np.diff(pts, axis=0).T)])
    along = np.cumsum(step)
    s = along[k_in] - along
    H, W = fin["h"].shape

    def at(x, y):
        return min(H - 1, max(0, int(round(y / cell)))), \
            min(W - 1, max(0, int(round(x / cell))))

    top = float(fin["h"][at(*pts[k_in])])
    k_foot = int(np.argmin(np.abs(s - length)))
    foot = float(fin["h"][at(*pts[k_foot])])
    stretch = (s <= length + 2 * cell) & (s >= -2 * cell)
    sp, ss = pts[stretch], s[stretch]
    reach = outer + 2 * cell
    i0 = max(0, int((sp[:, 0].min() - reach) // cell))
    i1 = min(W, int((sp[:, 0].max() + reach) // cell) + 2)
    j0 = max(0, int((sp[:, 1].min() - reach) // cell))
    j1 = min(H, int((sp[:, 1].max() + reach) // cell) + 2)
    J, I = np.mgrid[j0:j1, i0:i1]
    X, Y = I * cell, J * cell
    dist, idx = cKDTree(sp).query(np.stack([X.ravel(), Y.ravel()], axis=1))
    dist = dist.reshape(X.shape)
    S = ss[idx].reshape(X.shape)
    target = top + (foot - top) * np.clip(S / length, 0, 1)
    cur = fin["h"][j0:j1, i0:i1]
    out_deck = np.maximum(np.abs(X - centre[0]), np.abs(Y - centre[1])) > edge
    # (level out to the walls: the points of every facet with a point within their
    # inner face, the engine's facets (i, j), (i + 1, j), (i + 1, j + 1) and (i, j),
    # (i + 1, j + 1), (i, j + 1): a point's neighbours but (i + 1, j - 1), (i - 1, j + 1))
    near = (dist < inner) & (S <= length)
    level = ndimage.binary_dilation(near, np.array([[1, 1, 0], [1, 1, 1], [0, 1, 1]],
                                                   bool))
    on = level & out_deck & (target > cur)
    fin["h"][j0:j1, i0:i1] = np.where(on, target, cur)
    fin["biome"][j0:j1, i0:i1] = np.where(on & (target > cur + 1), names_biome,
                                          fin["biome"][j0:j1, i0:i1])
    # (the facets left sloping: within the walls' outer face)
    hw = fin["h"][j0:j1, i0:i1]
    slope = 0.0
    for a, b, c in (((0, 0), (0, 1), (1, 1)), ((0, 0), (1, 1), (1, 0))):
        tri = [(slice(dj, dj + hw.shape[0] - 1), slice(di, di + hw.shape[1] - 1))
               for dj, di in (a, b, c)]
        lv = [on[t] for t in tri]
        mixed = (lv[0] | lv[1] | lv[2]) & ~(lv[0] & lv[1] & lv[2])
        if mixed.any():
            slope = max(slope, float(np.max(np.maximum.reduce([dist[t] for t in tri])
                                            [mixed])))
    print("circuit %s: its ramp %.0f px from %.0f to %.0f px (%.0f %%), level %.0f px "
          "across, its sides' slope within %.1f px of its middle (its walls' face %.1f)"
          % (spec["id"], length, foot, top, 100 * (top - foot) / length, 2 * half,
             slope, outer))
    assert slope <= outer, "a raised arena's ramp's slope beyond its walls"

    # Its walls: sections `length` px long down from the deck's edge (where their end
    # leaves the deck's last ring of points) past its foot, leaning with it
    ring = _shell_inner(edge, cell)
    order = np.argsort(s)
    s_sorted, p_sorted = s[order], pts[order]

    def point(q):
        return np.array([np.interp(q, s_sorted, p_sorted[:, 0]),
                         np.interp(q, s_sorted, p_sorted[:, 1])])

    def frame(q):
        """The road's point at q (on past its ends, straight), its unit direction up
        the ramp, its right"""
        k = min(max(q, s_sorted[0] + 4), s_sorted[-1] - 4)
        f = point(k - 4) - point(k + 4)
        f /= np.hypot(*f)
        return point(k) + f * (k - q), f, np.array([-f[1], f[0]])

    grade = (top - foot) / length
    props, cells, under = [], np.zeros(fin["h"].shape, bool), np.zeros(X.shape, bool)
    for way in (1, -1):
        # (its end: where the end's corners all leave the deck's last ring)
        end = -2.0 * cell
        while end < length:
            p, f, r = frame(end)
            corners = [p + way * r * d for d in (inner, outer)]
            if min(max(abs(c[0] - centre[0]), abs(c[1] - centre[1])) for c in corners) \
                    >= ring:
                break
            end += 0.5
        q = end
        # (down to its foot: the last few px there, under the parapet's height, left
        # sloping)
        while q + wall["length"] <= length:
            p, f, r = frame(q + wall["length"] / 2)
            o = p + way * r * wall["origin"]
            x, y = int(round(o[0])), int(round(o[1]))
            # (its +y up the ramp on its right, down it on its left: its +x outward)
            ahead = f * way
            rot = int(round(math.degrees(math.atan2(-ahead[0], -ahead[1])))) % 360
            level_at = top + (foot - top) * min(max((q + wall["length"] / 2) / length,
                                                    0), 1)
            lift = level_at - float(facet_heights(fin["h"], x, y, cell))
            code = min(max(int(round(100 * grade * way)) + SLOPE_ZERO, 0),
                       SLOPE_CODES - 1) + SLOPE_CODES * min(
                max(int(round(10 * lift)) + LIFT_ZERO, 0), 2 * LIFT_ZERO - 1)
            props.append([kind, x, y, 100, rot, wall["bit"] + wall["span"] * code])
            # (its footprint's points, and a few px round)
            lx = (X - x) * way * r[0] + (Y - y) * way * r[1]
            ly = (X - x) * ahead[0] + (Y - y) * ahead[1]
            under |= (np.abs(ly) <= wall["length"] / 2 + 4) & \
                (lx >= inner - wall["origin"] - 4) & (lx <= outer - wall["origin"] + 4)
            q += wall["length"]
    cells[j0:j1, i0:i1] = under & out_deck
    mask |= cells
    fin["roof_walls"] = cells | fin.get("roof_walls", np.zeros_like(cells))
    print("circuit %s: its ramp's walls: %d sections, %.0f..%.0f px from its middle, "
          "%d %% grade" % (spec["id"], len(props), inner, outer, round(100 * grade)))
    return props


def _door(spec, fin, cell, size, prop_types, meta, road, mask):
    """A raised arena's tower (`roof` with a `door`): its body under the façades
    (ROOF_SPIRE's body, at its middle: a landmark seen from afar), its main door on the
    façade where its spur road (`road`: its points px, from the island's road to the
    start) meets it, facing out. Its doors kept in fin["doors"][its id] (island.json's
    site `doors`): the main door's (in front of it) taking the kart up onto the deck
    (ROOF_SPIRE's `arrival`, map px), the stairwell's on the deck (ROOF_SPIRE's
    `exit`) taking it back down in front of the main door. Returns the props"""
    kind = prop_types.index(ROOF_SPIRE["type"])
    cxp, cyp = spec["x0"] + size / 2, spec["y0"] + size / 2
    face = _shell_inner(spec["roof"]["edge"], cell) + ROOF_SHELL["reach"]
    props = [[kind, int(cxp), int(cyp), 100, 0, ROOF_SPIRE["body"]]]
    pts = np.asarray(road, np.float64)
    dense = [pts[0]]
    for a, b in zip(pts[:-1], pts[1:]):
        k = max(1, int(math.ceil(np.hypot(*(b - a)))))
        dense += [a + (b - a) * (q + 1) / k for q in range(k)]
    pts = np.array(dense)
    cheb = np.max(np.abs(pts - (cxp, cyp)), axis=1)
    p = pts[int(np.argmax(cheb <= face))]
    dx, dy = p[0] - cxp, p[1] - cyp
    side = ("E" if dx > 0 else "W") if abs(dx) >= abs(dy) else ("S" if dy > 0 else "N")
    (nx, ny), rot = {"N": ((0, -1), 0), "W": ((-1, 0), 90), "S": ((0, 1), 180),
                     "E": ((1, 0), 270)}[side]
    fx = cxp + nx * face if nx else p[0]
    fy = cyp + ny * face if ny else p[1]
    climb = spec["roof"].get("climb")
    if climb and climb["face"] == side:
        # (halfway between its climbing lanes on that face: its spur road straight in
        # there, island1_map.py ROOFTOP_DOOR_RUN)
        mid = sum(climb["lanes"]) / len(climb["lanes"])
        fx, fy = (fx, cyp + mid) if nx else (cxp + mid, fy)
    props.append([kind, int(round(fx)), int(round(fy)), 100, rot, ROOF_SPIRE["door"]])

    def heading(ax, ay):
        """The engine's rotation (degrees) heading the kart along (ax, ay) (map)"""
        return round(math.degrees(math.atan2(ax, ay))) % 360

    def on_map(x, y):
        return [int(round(v)) for v in to_island(spec, x, y, size)]

    trigger = ROOF_SPIRE["trigger"]
    front = [int(round(fx + nx * trigger)), int(round(fy + ny * trigger))]
    out = [int(round(fx + nx * ROOF_SPIRE["out"])), int(round(fy + ny * ROOF_SPIRE["out"]))]
    middle = on_map(meta["arena"]["x"], meta["arena"]["y"])
    arrival = on_map(*ROOF_SPIRE["arrival"])
    exit_ = on_map(*ROOF_SPIRE["exit"])
    fin.setdefault("doors", {})[spec["id"]] = [
        {"x": front[0], "y": front[1], "toX": arrival[0], "toY": arrival[1],
         "rotation": heading(middle[0] - arrival[0], middle[1] - arrival[1])},
        {"x": exit_[0], "y": exit_[1], "toX": out[0], "toY": out[1],
         "rotation": heading(nx, ny)}]
    # (nothing of the island's in front of the door)
    H, W = fin["h"].shape
    J, I = np.mgrid[0:H, 0:W]
    near = np.hypot(I * cell - out[0], J * cell - out[1]) < ROOF_SPIRE["out"] + cell
    mask |= near
    # (its spur road ends at the door: no road under the façades nor the deck, the
    # island1_map.py export ends its ribbon there too: fin["door_faces"])
    outside = np.maximum(np.abs(I * cell - cxp), np.abs(J * cell - cyp)) >= face
    fin["road"] &= outside
    fin.setdefault("door_faces", {})[spec["id"]] = (float(fx), float(fy), side)
    print("circuit %s: its tower's main door on its %s face at (%d, %d), up to (%d, %d); "
          "the stairwell's door at (%d, %d), down to (%d, %d)" % (
              spec["id"], side, fx, fy, arrival[0], arrival[1], exit_[0], exit_[1],
              out[0], out[1]))
    return props


def _shell_inner(edge, cell):
    """A raised arena's deck's last ring of points (px from its middle, which is on a
    point: its square's side an even number of cells)"""
    return int(edge // cell) * cell


def _shell(spec, fin, cell, size, prop_types, road, seed):
    """A raised arena's building's façades (ROOF_SHELL): its sections along each side
    of its deck and a pillar on each corner, on the deck's last ring of points (the
    prop at the deck's height there, its face out over the walls' one cell of slope,
    down under the ground), turned outward (0: north); none across its ramp (`road`:
    its spur road's points px). Returns the props [type, x, y, scale, rot, variant]"""
    shell = ROOF_SHELL
    kind = prop_types.index(shell["type"])
    cxp, cyp = spec["x0"] + size / 2, spec["y0"] + size / 2
    assert cxp % cell == 0 and cyp % cell == 0, "a raised arena's middle off a point"
    inner = _shell_inner(spec["roof"]["edge"], cell)
    length = shell["length"]
    # (its ramp's road where it crosses the façades' band: its span along each side,
    # out to its walls' inner face)
    gaps = {}
    if road is not None:
        half = ROOF_RAMP_WALL["inner"]
        for x, y in np.asarray(road, float):
            dx, dy = x - cxp, y - cyp
            if not inner - cell <= max(abs(dx), abs(dy)) <= inner + shell["reach"] + cell:
                continue
            side = ("E" if dx > 0 else "W") if abs(dx) >= abs(dy) else \
                ("S" if dy > 0 else "N")
            along = dy if side in "EW" else dx
            lo, hi = gaps.get(side, (np.inf, -np.inf))
            gaps[side] = (min(lo, along - half), max(hi, along + half))
    props, cut, halves = [], 0, 0
    seg = length // 2
    assert seg == cell, "a façade's half section off the grid"
    m_count = int(round(2 * inner / seg))
    # (each side: its outward normal, its rotation)
    for side, (nx, ny), rot in (("N", (0, -1), 0), ("W", (-1, 0), 90),
                                ("S", (0, 1), 180), ("E", (1, 0), 270)):
        lo, hi = gaps.get(side, (np.inf, -np.inf))

        def place(u):
            return cxp + nx * inner + (u if ny else 0), cyp + ny * inner + (u if nx else 0)

        # (the deck's level at the side's points; a segment's the higher of its ends')
        level = []
        for m in range(m_count + 1):
            x, y = place(-inner + seg * m)
            level.append(float(fin["h"][int(round(y / cell)), int(round(x / cell))]))
        top = [max(level[m], level[m + 1]) for m in range(m_count)]
        free = [not (-inner + seg * (m + 1) > lo and -inner + seg * m < hi)
                for m in range(m_count)]
        cut += m_count - sum(free)
        # (its runs: free segments of one level, each laid whole)
        m = 0
        while m < m_count:
            if not free[m]:
                m += 1
                continue
            end = m
            while end < m_count and free[end] and abs(top[end] - top[m]) < 0.5:
                end += 1
            for u, bit in _shell_run(level, top[m], m, end, seg, inner):
                x, y = place(u)
                if bit is None:
                    pick = local_uniform(seed, x, y)[0]
                    bit = shell["sections"][int(pick * len(shell["sections"]))]
                else:
                    halves += 1
                props.append([kind, int(x), int(y), 100, rot, bit])
            m = end
        # (its corner at its right end seen from outside: the pillar turned as the
        # side, its +y and +x outward: north-east, north-west, south-west, south-east)
        cx_ = cxp + (nx * inner if nx else inner * (1 if ny < 0 else -1))
        cy_ = cyp + (ny * inner if ny else inner * (-1 if nx < 0 else 1))
        props.append([kind, int(cx_), int(cy_), 100, rot, shell["corner"]])
    print("circuit %s: its façades: %d sections (%d half), %d corners (%d px cut by its "
          "ramp), at %d px from its middle" % (spec["id"], len(props) - 4, halves, 4,
                                               cut * seg, inner))
    return props


def _shell_run(level, top, m0, m1, seg, inner):
    """A run of a side's façades (its segments m0..m1 - 1 between its points, of one
    level `top`): whole sections centred on a point at that level, a half one on a
    segment whose two ends are at it, the fewest pieces (the whole ones first).
    Returns [(u px along the side, None: a whole section, or the half's bit)]"""
    def fits(m, whole):
        return abs(level[m + 1] - top) < 0.5 if whole else \
            abs(level[m] - top) < 0.5 and abs(level[m + 1] - top) < 0.5

    best = {m1: []}
    for m in range(m1 - 1, m0 - 1, -1):
        tries = []
        if m + 2 <= m1 and fits(m, True) and best.get(m + 2) is not None:
            tries.append([(-inner + seg * (m + 1), None)] + best[m + 2])
        if fits(m, False) and best.get(m + 1) is not None:
            tries.append([(-inner + seg * (m + 0.5), ROOF_SHELL["half"])] + best[m + 1])
        best[m] = min(tries, key=len) if tries else None
    if best[m0] is None:
        # (no fit: whole sections at their places anyway)
        print("circuit: a run of façades %d..%d off its level" % (m0, m1))
        return [(-inner + seg * (m + 1), None) if m + 1 < m1 else
                (-inner + seg * (m + 0.5), ROOF_SHELL["half"]) for m in range(m0, m1, 2)]
    return best[m0]


def _track(spec, fin, cell, size, i0, j0, n, ii, jj, base, props, water, lava, road):
    """A circuit's track: its road's distance in the square, its ribbon (px)"""
    cid, turns = spec["id"], spec["turns"]
    sl = (slice(j0, j0 + n), slice(i0, i0 + n))
    # --- The track: its centerline, turned and moved (a closed loop)
    track = track_px(spec)
    if "detour" in spec:
        # (its island lap: round its banked corner on the wall, not through the rock)
        lap = lap_line(spec)
        tx, ty = turn(lap[:, 0], lap[:, 1], size, turns)
        track = np.stack([tx + spec["x0"], ty + spec["y0"]], axis=1)
    # (the road's distance in the square: to the track, if nearer than the island's)
    tree = cKDTree(track)
    px = np.stack([(i0 + ii.ravel()) * cell, (j0 + jj.ravel()) * cell], axis=1)
    dist, idx = tree.query(px)
    dist = dist.reshape(n, n) / cell
    idx = idx.reshape(n, n)
    nearer = dist < fin["road_dist"][sl]
    fin["road_dist"][sl] = np.where(nearer, dist, fin["road_dist"][sl])
    fin["road_x"][sl] = np.where(nearer, track[idx, 0] / cell, fin["road_x"][sl])
    fin["road_y"][sl] = np.where(nearer, track[idx, 1] / cell, fin["road_y"][sl])
    road_px = [[int(round(x)), int(round(y))] for x, y in track[::5]]
    road_px.append(road_px[0])
    if "detour" in spec:
        # (its ribbons: one for each stretch of its lap on the ground, from a bridge's
        # end to the next one's start; none under the planks (drawn over them, it hid
        # them), none over the peak)
        on_ground = np.ones(len(track), bool)
        for way in detour_courses(spec):
            pa, pb = (np.array(to_island(spec, *(way["start"] + t * way["u"]), size))
                      for t in way["ribbon"])
            axis = (pb - pa) / np.hypot(*(pb - pa))
            r = track - pa
            along = r[:, 0] * axis[0] + r[:, 1] * axis[1]
            off = np.abs(r[:, 1] * axis[0] - r[:, 0] * axis[1])
            on_ground &= ~((along > 0) & (along < np.hypot(*(pb - pa))) & (off < 4))
        # (from a stretch's first point round the loop)
        first = int(np.flatnonzero(on_ground & ~np.roll(on_ground, 1))[0])
        order = np.roll(np.arange(len(track)), -first)
        road_px, run = [], []
        for k in order:
            if on_ground[k]:
                run.append(track[k])
            elif run:
                road_px.append(run)
                run = []
        if run:
            road_px.append(run)
        road_px = [[[int(round(x)), int(round(y))] for x, y in
                    list(run[:-1:5]) + [run[-1]]] for run in road_px]
        assert len(road_px) == len(detour_courses(spec))
    _report(cid, base, i0, j0, n, props, water, lava, road)
    return props, road_px


def _report(cid, base, i0, j0, n, props, water, lava, road):
    print("circuit %s: base %.0f px, square %d,%d (%d cells), %d props, water %d, "
          "lava %d, road %d points" % (cid, base, i0, j0, n, len(props), water.sum(),
                                       lava.sum(), road.sum()))


def _heading(rot):
    """The hub's rotation turning a model's front (+y) the way a map's rotation says (0
    east, 90 north: the map's y down), before the circuit is turned (as facing)"""
    a = math.radians(rot)
    return math.degrees(math.atan2(-math.cos(a), math.sin(a))) % 360


def _port_props(spec, meta, put, unit, props):
    """A port's models turned their way (`headings`), its boxes as hub types at their
    size (`boxes`), its bridge's spans (`deck`): appended to props through put"""
    for m in meta.get("models", []):
        if m["type"] in spec.get("headings", {}):
            hub, pct, variant = spec["headings"][m["type"]]
            put(hub, m["x"], m["y"], pct, _heading(m.get("rotation", 0)))
            props[-1].append(variant)
    if "boxes" in spec:
        track = _centerline(spec)
        pieces = np.random.default_rng(len(spec["id"]) * 989)
        for b in meta.get("buildings", []):
            kind = next((k for k in spec["boxes"] if b.get("facade", "").startswith(k)),
                        None)
            if kind is None:
                continue
            hub, variants, extent, face = spec["boxes"][kind]
            along_x = b["sizeX"] >= b["sizeY"]
            if face == "race":
                # (its race's box itself, at the map's size, its paint a variant)
                put(hub, b["x"], b["y"], unit, 0 if along_x else 90)
                props[-1].append(variants[b["facade"].split("-")[-1]])
                continue
            long_side, short = max(b["sizeX"], b["sizeY"]), min(b["sizeX"], b["sizeY"])
            if isinstance(extent, tuple):
                ex, ey = (v * HUB_PROP_SCALE for v in extent)
                count = max(1, int(round(long_side / short / (ex / ey))))
                pct = 100 * min(long_side / count / ex, short / ey)
            else:
                count, pct = 1, extent
            for k in range(count):
                t = (k + 0.5) / count - 0.5
                x = b["x"] + (t * long_side if along_x else 0)
                y = b["y"] + (0 if along_x else t * long_side)
                near = track[np.argmin(np.hypot(track[:, 0] - x, track[:, 1] - y))]
                if face == "along":
                    rot = 0 if along_x else 90
                else:
                    sign = 1 if face == "track" else -1
                    rot = math.degrees(math.atan2(-sign * (near[0] - x),
                                                  -sign * (near[1] - y)))
                    # (square with its box: its front on a long side, the nearer way)
                    base = 0 if along_x else 90
                    rot = base if math.cos(math.radians(rot - base)) >= 0 else base + 180
                put(hub, x, y, pct, rot)
                if variants:
                    props[-1].append(int(variants[pieces.integers(len(variants))]))
    if spec.get("kit"):
        _kit_props(spec, meta, put, unit, props)
    elif "deck" in spec:
        # (its spans along the road: the model's y, bridges.py's way; 60 px at 100 %)
        spans, length = deck_spans(spec)
        for x, y in spans:
            put("bridgedeck", x, y, 100 * length / 60, _heading(0))


def _kit_props(spec, meta, put, unit, props):
    """A port's own pieces (`kit`: HARBOUR_KIT), its race's models at the map's size:
    its containers the road goes through, its exit gantry (along their two points),
    its gate booths and its roundabout's anchor (turned as in its race), its bridge
    over the level of its deck (`deck`: its spans and the pads either side)"""

    def along(m):
        (ax, ay), (bx, by) = m["points"][:2]
        return (ax + bx) / 2, (ay + by) / 2, math.hypot(bx - ax, by - ay), \
            math.degrees(math.atan2(-(by - ay), bx - ax))

    for m in meta.get("models", []):
        kind = m["type"]
        if kind == "container-tunnel":
            variant, length = HARBOUR_KIT[kind][m["color"].lower()]
            x, y, span, rot = along(m)
            assert abs(span - length) < 1, (kind, span, length)
        elif kind == "exit-gate":
            variant, length = HARBOUR_KIT[kind]
            x, y, span, rot = along(m)
            assert abs(span - length) < 1, (kind, span, length)
        elif kind in ("gate-booth", "roundabout-monument"):
            variant = HARBOUR_KIT[kind]
            x, y, rot = m["x"], m["y"], m.get("rotation", 0)
        elif kind == "gantry-crane":
            put("harbourcrane", m["x"], m["y"], unit, m.get("rotation", 0))
            continue
        elif kind == "cargo-ship":
            # (its bow the race's way, moored along the quay at its scale)
            ship = HARBOUR_SHIP
            put("harbourship", ship["x"],
                ship["quay"] + ship["gap"] + ship["beam"] * ship["scale"], unit,
                m.get("rotation", 0))
            continue
        else:
            continue
        put("harbourtunnel" if kind == "container-tunnel" else "harbourkit", x, y, unit,
            rot)
        props[-1].append(variant)
    if "deck" in spec:
        variant, length = HARBOUR_KIT["harbour-bridge"]
        s0, s1, _ = spec["deck"]["spans"]
        # (over its spans and half the level deck's pad beyond each end: its railings'
        # ends on the level, not on the ramps, check_island.py DECK_STEP)
        a, b = s0 - DECK_LEVEL_PAD / 2, s1 + DECK_LEVEL_PAD / 2
        assert abs(b - a - length) < 1, ("harbour-bridge", b - a, length)
        put("harbourkit", (a + b) / 2, spec["deck"]["axis"], unit, 0)
        props[-1].append(variant)


def _props(spec, meta, size, prop_types):
    """The circuit's props, turned and moved (their own size: the hub draws them
    bigger): [type, x, y, scale, rot]"""
    cid, turns = spec["id"], spec["turns"]
    props = []
    unit = 100 / HUB_PROP_SCALE

    def put(kind, x, y, scale_pct, rot):
        X, Y = turn(x, y, size, turns)
        props.append([prop_types.index(kind), int(round(X + spec["x0"])),
                      int(round(Y + spec["y0"])), int(round(scale_pct)),
                      int(round(rot - 90 * turns)) % 360])

    for m in meta.get("models", []):
        kind = m["type"]
        s = m.get("scale", 1.0)
        if spec.get("run") and kind in RUN_TYPES:
            # (laid by frost_run.py, on the relief as laid)
            continue
        if spec.get("castle") and kind in CASTLE_TYPES:
            # (laid by ninja_castle.py, on the relief as laid)
            continue
        if kind in spec.get("models", {}):
            # (this circuit's own: hub type, scale %, variant; turned the way its
            # rotation faces, the map's degrees, the model's front +y)
            hub, pct, variant = spec["models"][kind]
            a = math.radians(m.get("rotation", 90))
            put(hub, m["x"], m["y"], pct,
                math.degrees(math.atan2(-math.cos(a), -math.sin(a))))
            props[-1].append(variant)
            continue
        if kind in FENCE_TYPES:
            pts = m.get("points", [])
            for (ax, ay), (bx, by) in zip(pts, pts[1:]):
                length = math.hypot(bx - ax, by - ay)
                # (the section along the model's x: the engine turns it about z, the
                # map's y going down)
                rot = math.degrees(math.atan2(-(by - ay), bx - ax))
                put(FENCE_TYPES[kind], (ax + bx) / 2, (ay + by) / 2,
                    unit * s * length / FENCE_SECTION, rot)
            continue
        if kind in WALL_TYPES:
            hub, variant, section = WALL_TYPES[kind]
            pts = m.get("points", [])
            for (ax, ay), (bx, by) in zip(pts, pts[1:]):
                length = math.hypot(bx - ax, by - ay)
                n = max(1, int(round(length / section)))
                rot = math.degrees(math.atan2(-(by - ay), bx - ax))
                for k in range(n):
                    t = (k + 0.5) / n
                    put(hub, ax + (bx - ax) * t, ay + (by - ay) * t,
                        unit * s * length / n / section, rot)
                    props[-1].append(variant)
            continue
        if kind in VARIANT_TYPES:
            hub, variant = VARIANT_TYPES[kind]
            rot = m.get("rotation", 0)
            rot = 270 - rot if kind in FACING_TYPES else -rot if kind in ALONG_TYPES \
                else rot
            put(hub, m["x"], m["y"], VARIANT_SCALES.get(kind, unit) * s, rot)
            props[-1].append(variant(m) if callable(variant) else variant)
            continue
        if kind == "arch":
            fx, fy = m["points"][0]
            rot = math.degrees(math.atan2(-(fy - m["y"]), fx - m["x"]))
            put("rockarch", m["x"], m["y"], unit * s / 0.75, rot)
            continue
        hub = MODEL_TYPES.get(kind)
        if hub:
            rot = m.get("rotation", 0)
            put(hub, m["x"], m["y"], unit * s, 270 - rot if hub in FACING_TYPES else rot)
            # (a coloured one: the hub's tint for it, PROP_TINTS in hub-props.ts)
            if ("color" in m or spec.get("tint_all")) and hub in spec.get("tints", {}):
                props[-1].append(spec["tints"][hub])
            elif hub in spec.get("marks", {}):
                # (a mark of the circuit's own: a variant bit its type does not draw,
                # check_island.py's ON_ROAD_VARIANTS)
                props[-1].append(spec["marks"][hub])
    if "buildings" in spec:
        # (its buildings, boxes, as the hub's type at their size: the model's length
        # along the box's long side, its front toward the nearest point of the track)
        hub, variant, length = spec["buildings"]
        track = track_px(spec)
        for b in meta.get("buildings", []):
            if b.get("facade", "wall") in spec.get("skip_facades", ()):
                continue
            put(hub, b["x"], b["y"], unit * max(b["sizeX"], b["sizeY"]) / length, 0)
            x, y = props[-1][1:3]
            near = track[np.argmin(np.hypot(track[:, 0] - x, track[:, 1] - y))]
            props[-1][4] = int(round(math.degrees(math.atan2(-(near[0] - x),
                                                             -(near[1] - y))))) % 360
            if variant is not None:
                props[-1].append(variant)
    if "headings" in spec or "boxes" in spec or "deck" in spec:
        _port_props(spec, meta, put, unit, props)
    rng = np.random.default_rng(len(cid) * 977)
    sprites = {**SPRITE_TYPES, **spec.get("sprites", {})}
    # (its track's points: for its lampposts and the sprites turned toward it)
    track = track_px(spec) if spec.get("facing") or any(
        sprites[n][0] == "lamppost" for n in meta.get("sprites", {}) if n in sprites) \
        else None
    for name, sprite in meta.get("sprites", {}).items():
        if name not in sprites:
            continue
        hub, pct, *variant = sprites[name]
        for p in sprite["positions"]:
            put(hub, p["x"], p["y"], pct * rng.uniform(0.85, 1.15), rng.integers(360))
            props[-1] += variant
            if hub == "lamppost":
                # (a lamppost turned as forge_valley.py's along their road: its front
                # away from the nearest point of the track, its lamp over it)
                x, y = props[-1][1:3]
                near = track[np.argmin(np.hypot(track[:, 0] - x, track[:, 1] - y))]
                props[-1][4] = int(round(math.degrees(math.atan2(near[0] - x,
                                                                 near[1] - y)))) % 360
            elif name in spec.get("facing", ()):
                # (its front toward the nearest point of the track)
                x, y = props[-1][1:3]
                near = track[np.argmin(np.hypot(track[:, 0] - x, track[:, 1] - y))]
                props[-1][4] = int(round(math.degrees(math.atan2(
                    -(near[0] - x), -(near[1] - y))))) % 360
    return props
