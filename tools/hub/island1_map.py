"""
The hub's first island, generated ONCE from the layout below (then polished by hand):
its coast, relief (mountain ranges, the volcano, hills, desert mesas, the alien crash
crater), rivers flowing down to the sea through lakes, biomes, roads and the sites of
the races.

The island is 28 672 x 20 480 map pixels (a kart crosses it west to east in about
5 minutes at 100-150cc). Everything is computed on a grid of 16 px cells
(1792 x 1280), the size of the terrain's low-poly facets.

Layout coordinates are fractions of the island's box: x 0 (west) .. 1 (east),
y 0 (north) .. 1 (south). Heights are fractions of HEIGHT_MAX (map pixels).

usage: .venv/bin/python tools/hub/island1_map.py [--out DIR] [--export [DIR]]
  writes DIR/island1-preview.png (the map: relief, biomes, rivers, roads, sites) and
  DIR/island1-relief.png (the relief alone, shaded); DIR defaults to tools/hub/out.
  --export also writes the runtime data (island.json, the region heights/attributes,
  the props, the minimap) to DIR, src/assets/hub/island1 by default (see README.md).
"""

import argparse
import json
import math
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage
from scipy.spatial import cKDTree

from alpine_north import (lay as lay_alpine_north, light as alpine_light,
                          sites as alpine_sites, wildlife as alpine_wildlife)
from arches import ARCH_HALF, PILLAR_CLEAR, ROAD_HALF as ARCH_ROAD_HALF, clear_arches
from alien_crash import (PAD_FLAT, carve_furrow, crash_layout, crater_calm,
                         place_crash)
from boost_pads import place_boost_pads
from platforms import lay_platforms
from decks import lay_decks
from gorge_works import lay as lay_gorge_works, light as gorge_light
from gorge_machines import lay as lay_gorge_machines
from gorge_places import lay as lay_gorge_places, sites as gorge_place_sites
from mars_base import (lay_fauna as lay_mars_fauna, light as mars_light,
                       place_mars_base, sites as mars_sites)
from mars_ground import paint_mars_ground
from mars_relief import place_mars_relief
from gorge_sky import lay as lay_gorge_sky
from gorge_back import (BACK_ROAD as GORGE_BACK_PX, lay as lay_gorge_back,
                        plateau_path as gorge_plateau_path)
from gorge_mine import lay as lay_gorge_mine, site as gorge_mine_site
from rare_fauna import rare_fauna, rare_fauna_more
from highlands_west import (lay as lay_highlands_west, sites as highlands_sites,
                            wildlife as highlands_wildlife)
from open_lands import (lay as lay_open_lands, light as open_light,
                        sites as open_sites, wildlife as open_wildlife)
from gorge_track import (decal as gorge_decal, lay_bed as lay_gorge_bed,
                         lay_tunnel as lay_gorge_tunnel, low_walls as gorge_walls,
                         ribbon as gorge_ribbon)
from lava_track import (decals as lava_decals, lay_bed as lay_lava_bed,
                        lay_landings as lay_lava_landings, low_walls as lava_walls,
                        ribbon as lava_ribbon)
from lava_tower import (decal as lava_tower_decal, dress as dress_lava_tower,
                        group as lava_tower_group, lay as lay_lava_tower,
                        ribbons as lava_tower_ribbons)
from bridges import BRIDGE_TYPES, lay_bridges, lay_walkway, level_deck
from circuits import (CIRCUITS, decal_image, map_size, night_glow, raised_towers,
                      rune_spots, square_cells, start_px, stamp_circuits, track_px)
from circuit_features import circuit_features, flatten_zones, write_features
from circuit_races import write_races
from arena_battles import write_arenas
from city_park import dress_city_park
from city_streets import DECAL_FADE as STREET_FADE, lay_city_streets
from decal_atlas import write_atlas
from coast_sites import place_coast_sites
from desert_biomes import carve_desert_biomes, place_desert_biome_props
from crystal_trails import lay_crystal_trails
from crystal_waste import carve_crystal_waste, place_crystal_waste_props
from desert_sites import place_desert_sites
from boss_arenas import place_boss_arenas, place_dragon_terrace
import frost_arena
import carp_falls
import ghost_beach
import prairie_fair
import harvest_field
import kraken_cove
import titan_crater
import wind_canyon
import brumevase
import giants_golf
import east_coast
import canopy_village
import north_orrery
import beaver_dam
import sand_castle
import frog_orchestra
import ixcalune
import sandworm
import wind_relay
import jungle_floor
import torii_coast
import bamboo_biome
import tundra_biome
import basalt_biome
import sandstone_biome
import prelude_island
import robot_factory
import gala_palace
import mushroom_forest
import toxic_lab
import crystal_mine
import alien_mothership
import city_life
import bare_slopes
import house_paths
import mountain_trails
import night_marks
import road_lights
import street_kit
import road_surfaces
import orbital_station
import city_sidewalks
import retro_city
import visite_urbaine
from bamboo_grove import decal as grove_decal, light as grove_light, plan as plan_grove
from hint_steles import MORE_STELES, place_hint_steles
from dino_egg import place_dino_egg
from dragon_bones import place_dragon_bones
from viking_village import pier_path, place_viking_village, village_light
from facade_climb import lay_climbs
from gorge_wall import clear as clear_gorge_wall, fold as gorge_wall_fold
from gorge_race import site as gorge_race_site
from footings import lay_footings
from frost_pass import dress_frost_peak, station_light
from frost_run import clear_run
from local_random import local_rng
from landmarks_country import place_country_landmarks
from landmarks_hills import hill_lights, place_hill_landmarks
from forge_valley import dress_forge_valley
from gala_gardens import (DECAL_FADE as GALA_FADE, dress_gala_gardens,
                          gala_light)
from highlands_west import (lay as lay_highlands_west, sites as highlands_sites,
                            wildlife as highlands_wildlife)
from gorge import (ACCESS as GORGE_ACCESS_PX, RAMP as GORGE_RAMP_PX,
                   SITE as GORGE_SITE_PX, features as gorge_features, lay_gorge,
                   paint_scree, settle_roads as settle_gorge,
                   water_tints as gorge_tints)
from harbour_fence import fence_harbour
from neon_harbour import QUAY as HARBOUR_QUAY, REACH as HARBOUR_REACH, dress_harbour, \
    mast_light
from neon_rooftop import dress_rooftop, spire_light, tower_light
from ninja_village import dress_ninja_village
from npcs import place_npcs
import world_scale
from quays import lay_quays, quay_shore
from promenade import lay_promenade
from orbital_base import dress_orbital
from potage_forest import dress_potage_forest
from potage_lights import dress_potage_lights, light_layer as potage_light
from soup_forest import dress_soup_forest, hearth_light
from tina_ring import dress_tina, flood_light
from urban_tour import dress_urban_tour, square_light
from valhalla_decor import dress_crater, light_layer as crater_light
from lava_arch import decal as lava_arch_decal, lay as lay_lava_arch
from lava_walls import dress as dress_lava_walls, settle_rocks as settle_lava_rocks
from lava_floor import dress as dress_lava_floor
from lava_hazards import group as lava_hazards_group
from valhalla_detour import lay_detour
from valhalla_gate import gate_roads, lay_gate
from valhalla_hall import brazier_light, dress_valhalla
from volcano_crater import (RIM_ROAD as VOLCANO_RIM_PX, dress as dress_volcano_crater,
                            lava_mask as crater_lava, lay_plunge,
                            lay_tunnel as lay_forge_tunnel, light as volcano_light,
                            rim as crater_rim,
                            relief as volcano_relief, reserved as crater_reserved,
                            site_px as crater_site, LAVA_H as CRATER_LAVA_H)
from woodland import dress_woodland
from farms import DECAL_FADE as FIELD_FADE, place_farms
from gardens import DECAL_FADE as GARDEN_FADE, HOUSES, place_gardens
from banks import place_banks
from ground_details import place_details
from waterfalls import place_falls, settle_falls
from fauna import place_fauna
from wildlife import place_wildlife
from biome_fauna import wildlife as biome_wildlife
from treant import treants
from pirate_cove import (lay as lay_pirate_cove, light as pirate_light,
                         site as pirate_site)
from swamp_glow import place_swamp_glow
from mountain_roads import lay_half_tunnels, lay_mountain_roads
from mountain_sites import place_mountain_sites
from north_relief import soften as soften_north
from race_buildings import place_race_buildings
from road_surface import embank_roads, even_roads
from signposts import (GORGE_PLACES, LATE_PLACES, SIGN_PLACES, place_signposts,
                       sign_forks_and_gorge, sign_late_places, sign_new_places)
from shallows import wade_bits, wade_levels
from river_jumps import lay_river_jumps
from fords import lay_fords, place_ford_marks

#: the tremplins over the deep rivers laid (river_jumps.py); off until the player
#: gives their spots and size
RIVER_JUMPS = False
from snow_fringe import snow_fringe
from soft_steps import dressed_site, soften_steps
from streams import lay_streams
from trails import TRAIL_COLOR, TRAIL_HALF, lay_trails
from tunnels import lay_tunnel

SEED = 1987
CELL = 16
W, H = 1792, 1280  # cells
HEIGHT_MAX = 900  # map px for height 1.0
SEA_LEVEL = 0.0

# ---------------------------------------------------------------------------
# Layout
# ---------------------------------------------------------------------------

# The coast, clockwise from the west (then roughened by noise). The western bay is
# the harbour's.
COAST = [
    (0.05, 0.42), (0.08, 0.26), (0.15, 0.13), (0.28, 0.07), (0.42, 0.08),
    (0.55, 0.04), (0.70, 0.07), (0.84, 0.10), (0.93, 0.22), (0.97, 0.40),
    (0.96, 0.58), (0.97, 0.72), (0.92, 0.86), (0.80, 0.93), (0.66, 0.95),
    (0.54, 0.91), (0.46, 0.96), (0.33, 0.95), (0.20, 0.91), (0.10, 0.82),
    (0.05, 0.68), (0.06, 0.60), (0.11, 0.56), (0.10, 0.50), (0.05, 0.48),
]

# Mountain ranges: polylines with a height at each point and a half-width
RIDGES = [
    # The great northern range (Frost Peak, the glacier)
    {"points": [(0.44, 0.13), (0.52, 0.15), (0.59, 0.14), (0.66, 0.17),
                (0.73, 0.15)],
     "heights": [0.45, 0.80, 1.00, 0.85, 0.50], "width": 0.045},
    # Its southern spur, between the forest and the jungle
    {"points": [(0.64, 0.20), (0.65, 0.30), (0.62, 0.42), (0.60, 0.52)],
     "heights": [0.70, 0.50, 0.32, 0.15], "width": 0.035},
    # The sakura hills (the ninja castle on top)
    {"points": [(0.14, 0.24), (0.20, 0.17), (0.27, 0.15)],
     "heights": [0.12, 0.26, 0.18], "width": 0.04},
    # The low hills of the south-west (behind the robot factory)
    {"points": [(0.15, 0.84), (0.24, 0.86)],
     "heights": [0.08, 0.10], "width": 0.03},
]

# The volcano: its cone's middle, its foot's radius (fractions of the width: 2 795 px,
# 1.3x the old one); its cone and its crater (Lava Works' race comes into it), the
# crater's lava: volcano_crater.py
VOLCANO = {"center": (0.84, 0.29), "radius": 0.0975}
# The alien ship's crash crater, in the desert (its ship, furrow and teleport pad:
# alien_crash.py)
ALIEN_CRATER = {"center": (0.67, 0.71), "radius": 0.032, "depth": 0.08,
                "rim": 0.04}
# The teleport pad on its rim (the race's site), the junction of its spur road on the
# desert road skirting the crater
ALIEN_PAD, ALIEN_JUNCTION = crash_layout(ALIEN_CRATER, W, H)
# The races entered by a teleport pad (an interior: not laid into the island)
PAD_SITES = {"alien-ship"}

# Rivers: from the source down to the mouth (carved downhill), half-width in cells
RIVERS = [
    {"name": "Grand fleuve",
     "points": [(0.53, 0.20), (0.49, 0.29), (0.43, 0.36), (0.38, 0.47),
                (0.35, 0.58), (0.38, 0.70), (0.42, 0.80), (0.45, 0.88),
                (0.47, 0.97)],
     "width": (3, 9)},
    {"name": "Rivière de la jungle",
     "points": [(0.67, 0.24), (0.72, 0.36), (0.78, 0.48), (0.86, 0.58),
                (0.92, 0.64), (0.99, 0.66)],
     "width": (3, 7)},
    {"name": "Ruisseau du port",
     "points": [(0.27, 0.20), (0.22, 0.31), (0.16, 0.40), (0.11, 0.47),
                (0.06, 0.53)],
     "width": (2, 5),
     # (round Dédale Ninja's castle: its square laid over its bed had cut it at
     # (7 028, 5 654), skirt_squares)
     "skirt": ("ninja-maze",)},
]
#: A river skirting a circuit's square (its "skirt"): its line at least this far (px)
#: from the square's sides (its ring eased over the circuit's `blend` cells, the
#: river's water and banks beyond), its push out (SKIRT_MARGIN px further: the
#: smoothing eats into it) smoothed along it over SKIRT_SMOOTH px, fading out to its ends (they stay in place) over SKIRT_ENDS px, nothing moved
#: by less than SKIRT_TOL px; its line (island.json's) through every SKIRT_EVERY
#: point of its path in the bend
SKIRT_CLEAR = 256
SKIRT_MARGIN = 32
SKIRT_SMOOTH = 480
SKIRT_ENDS = 400
SKIRT_TOL = 0.5
SKIRT_EVERY = 2
# Lakes: center, radius (fraction of the width), crossed by a river or not
LAKES = [
    {"center": (0.485, 0.30), "radius": 0.022},  # the forest's lake
    {"center": (0.665, 0.25), "radius": 0.014},  # the glacier's lake (frozen)
    {"center": (0.29, 0.66), "radius": 0.012},   # a pond in the plains
]

# Biome seeds: each cell takes the nearest seed's biome (distances warped by noise),
# then the altitude and the coast override (snow, rock, beach)
BIOMES = {
    "sea": (40, 92, 150),
    "beach": (226, 208, 150),
    "city": (150, 140, 160),
    "meadow": (128, 178, 82),
    "forest": (60, 126, 62),
    "sakura": (214, 150, 178),
    "taiga": (58, 96, 84),
    "rock": (128, 118, 108),
    "snow": (236, 240, 246),
    "jungle": (38, 128, 70),
    "volcano": (104, 84, 78),
    "desert": (222, 176, 104),
    "swamp": (92, 112, 70),
    "wasteland": (170, 160, 130),
    "mushroom": (54, 62, 86),
    # (cut out of the desert after its sites: desert_biomes.py, no seed; the gorge:
    # the grass of its plateaus and terraces, its cliffs' rock the ground shader's,
    # its relief gorge.py's)
    "gorge": (124, 152, 84),
    "redcanyon": (166, 102, 82),
    # (cut out of the desert's east after the other sites: crystal_waste.py, no seed)
    "crystalwaste": (84, 76, 96),
    # (Lava Works' valley of forges, dug at its site after everything else:
    # forge_valley.py, no seed)
    "forgevalley": (70, 56, 58),
    # (Valhalla's crater: its dark rock, laid with its circuit, valhalla_crater.py, no
    # seed)
    "helcrater": (52, 56, 70),
    # (the bamboo grove round Wukong's clearing: a part of the sakura hills repainted
    # after everything else, bamboo_biome.py, no seed; last: the others keep their
    # index)
    "bamboo": (78, 126, 80),
    # (the tundra between the north-east taiga and the snows: its upper edge and the
    # rock band under the snows repainted after everything else, tundra_biome.py, no
    # seed; last: the others keep their index)
    "tundra": (150, 140, 102),
    # (the basalt coast on the east coast, the jungle's shore under the volcano: its
    # land raised into cliffs and repainted after everything else, basalt_biome.py, no
    # seed; last: the others keep their index)
    "basalt": (92, 104, 84),
    # (the sandstone pillars on the new land of the south-east, raised in the sea after
    # everything else, sandstone_biome.py, no seed; last: the others keep their index)
    "sandstone": (112, 152, 72),
    # (the Black Coast's sand, under the volcano's east flank: the shore repainted after every
    # other place, east_coast.py; last: the others keep their index)
    "blacksand": (62, 58, 60),
}
SEEDS = [
    ("city", 0.12, 0.52), ("city", 0.13, 0.63),
    ("meadow", 0.26, 0.55), ("meadow", 0.30, 0.70), ("meadow", 0.22, 0.76),
    ("meadow", 0.46, 0.60), ("wasteland", 0.20, 0.84),
    ("forest", 0.32, 0.34), ("forest", 0.42, 0.42), ("forest", 0.50, 0.45),
    ("sakura", 0.20, 0.22), ("sakura", 0.13, 0.32),
    ("taiga", 0.40, 0.17), ("taiga", 0.48, 0.24),
    ("rock", 0.58, 0.18), ("rock", 0.68, 0.18), ("rock", 0.63, 0.32),
    ("jungle", 0.76, 0.46), ("jungle", 0.86, 0.56), ("jungle", 0.92, 0.42),
    ("rock", 0.80, 0.18), ("jungle", 0.90, 0.30),
    ("desert", 0.57, 0.66), ("desert", 0.68, 0.78), ("desert", 0.55, 0.80),
    ("desert", 0.78, 0.72), ("desert", 0.88, 0.80),
    ("swamp", 0.40, 0.86), ("swamp", 0.33, 0.88),
    # (the glowing mushroom forest, in the forest east of the Forêt Potage)
    ("mushroom", 0.505, 0.395),
]

# The sites: race entrances (race ids of CIRCUITS / ARENAS) and the hub's village
SITES = [
    ("village", "Village du hub", 0.38, 0.56),
    ("city", "Retro City", 0.13, 0.58),
    # (on its circuit's start: the circuit is laid into the island, circuits.py)
    ("harbour", "Neon Harbour", None, None),
    ("urban-tour", "Visite Urbaine", 0.16, 0.66),
    # (on its arena's start: the arena is laid into the island, circuits.py)
    ("rooftop-arena", "Toit Néon", None, None),
    # (on its circuit's start: the circuit is laid into the island, circuits.py)
    ("tina", "Circuit Tina", None, None),
    ("gala", "Soirée de Gala", 0.31, 0.75),
    ("robot-factory", "Usine de robots", 0.21, 0.81),
    # (on their circuit's start: the circuit is laid into the island, circuits.py)
    ("soup-forest", "Forêt Potage", None, None),
    ("dojo-arena", "Dojo Sakura", None, None),
    ("ninja-maze", "Dédale Ninja", None, None),
    ("valhalla", "Valhalla", None, None),
    # (on their circuit's start: the circuit is laid into the island, circuits.py)
    ("frost-peak", "Frost Peak", None, None),
    ("ice-arena", "Patinoire Glacier", None, None),
    ("volcano-jungle", "Jungle Volcanique", None, None),
    # (on its crater's floor, south, by the future stands: volcano_crater.py)
    ("lava-works", "Lava Works", crater_site()[0] / (W * CELL),
     crater_site()[1] / (H * CELL)),
    ("crater-arena", "Cratère", None, None),
    ("alien-ship", "Vaisseau alien", *ALIEN_PAD),
    # (Gorge rouage: no race yet, a place (`GORGE_SITE`, below): the end of its
    # access road on its low terrace, gorge.py)
    ("gorge", "Gorge rouage", GORGE_SITE_PX[0] / (W * CELL),
     GORGE_SITE_PX[1] / (H * CELL)),
    ("toxic-lab", "Labo Toxique", 0.41, 0.87),
    ("orbital-station", "Station orbitale", 0.88, 0.81),
]

def _circuit_sites():
    """The sites of the circuits laid into the island: their starts"""
    for k, (sid, label, x, y) in enumerate(SITES):
        spec = next((c for c in CIRCUITS if c["id"] == sid), None)
        if spec:
            sx, sy = start_px(spec)
            SITES[k] = (sid, label, sx / (W * CELL), sy / (H * CELL))


_circuit_sites()

# The desert's crossroads east of Cratère (the arena laid into the island west of it)
CRATER_JUNCTION = (0.56, 0.72)
# The mountain road's end north of Patinoire Glacier (its site before the arena was laid
# into the island south of it), and its spur road's end in the arena's snow, north of
# the gap in its boards (map px: the rink's middle 18960, 6448, its boards 178 px north
# of it). (More than 12 cells from the arena's start, its site: the road's profile is
# not raised to the ground there before the arena is laid, a plateau that goes away)
ICE_JUNCTION = (0.665, 0.277)
ICE_GATE = (18960 / (W * CELL), 6136 / (H * CELL))
# The road's bend south of the sakura hills (Dojo Sakura's site before the arena was laid
# into the island south-east of it); its spur road from the road from the city (a point
# on it, map px) to the courtyard's gate (in its west wall: map px, before it)
DOJO_JUNCTION = (0.15, 0.27)
DOJO_ROAD = (4622 / (W * CELL), 6257 / (H * CELL))
DOJO_GATE = (5002 / (W * CELL), 6080 / (H * CELL))
# The forest's crossroads of the roads to Valhalla and to Frost Peak (Forêt Potage's site
# before its track was laid into the island north-west of it: its soup kitchen still
# dressed there, soup_forest.py); its spur road from the road to Valhalla (a point on
# it, map px) west to the track's east side, ~240 px before its start (map px: on the
# track, short of its centreline), through a bend so it meets the track square on
SOUP_JUNCTION = (0.36, 0.39)
SOUP_ROAD = (10497 / (W * CELL), 7267 / (H * CELL))
SOUP_BEND = (10100 / (W * CELL), 6930 / (H * CELL))
SOUP_TRACK = (9860 / (W * CELL), 6866 / (H * CELL))
# The crossroads of the roads from the village, Retro City and the Soirée de Gala
# (Circuit Tina's site before its track was laid into the island north-west of it: its
# flags, tyre walls and billboards still there, tina_ring.py); its spur road from the
# road to the village (a point on it, map px) north, through a bend, to the track's
# south-east corner, ~170 px before its start (map px: on the track, short of its
# centreline)
TINA_JUNCTION = (0.26, 0.62)
TINA_ROAD = (7062 / (W * CELL), 12755 / (H * CELL))
TINA_BEND = (7090 / (W * CELL), 12150 / (H * CELL))
TINA_TRACK = (7012 / (W * CELL), 11930 / (H * CELL))
# The pass on the road to Patinoire Glacier (Frost Peak's site before its run was laid
# into the island with its relief on the slope south of it: its high-altitude station
# still dressed there, frost_pass.py); its spur road from the road on the pass (a point
# on it, map px) straight south down through the run's northern ridge (cut into it,
# circuits.py `cut`) to its col, ~130 px before its start (map px: on the track, short
# of its centreline)
FROST_PASS = (0.57, 0.23)
FROST_ROAD = (16214 / (W * CELL), 4742 / (H * CELL))
FROST_BEND = (16211 / (W * CELL), 5130 / (H * CELL))
FROST_TRACK = (16208 / (W * CELL), 5522 / (H * CELL))
# The sakura hills' crossroads on the road from Dojo Sakura's bend to Valhalla (Dédale
# Ninja's site before its castle was laid into the island south of it: its hidden
# village still dressed there, ninja_village.py); its spur road from the road there (a
# point on it, map px: the road meanders ~60 px off the crossroads) down between the
# village's training yard and its koi pond's garden (map px: 420 px along the
# village's frame's v), then straight south over the castle's moat on its causeway
# into its court (map px: the road as it was to the old maze's gate, the village and
# its relief unchanged; on from there to the track beside its start: circuits.py's
# `link`, ninja_castle.py)
NINJA_JUNCTION = (0.21, 0.18)
NINJA_ROAD = (5985 / (W * CELL), 3637 / (H * CELL))
NINJA_STREET = (6287 / (W * CELL), 4030 / (H * CELL))
NINJA_GATE = (6287 / (W * CELL), 4352 / (H * CELL))
# The end of the road up the volcano (Lava Works' site before its race went into the
# volcano's crater: its valley of forges still dug and dressed there, forge_valley.py);
# the rim road from the island's road south-west of the volcano up its west outer
# wall in lacets, along its crest to the belvedere on the north rim (volcano_crater.py
# RIM_ROAD: in place of the old spur road to Lava Works' causeway, its place in ROADS
# kept, the other roads' meanders unchanged; drawn through its points, no meander)
LAVA_VALLEY = (0.875, 0.36)
LAVA_RIM = [(x / (W * CELL), y / (H * CELL)) for x, y in VOLCANO_RIM_PX]
# The corner of the roads from Dédale Ninja and from the Forêt Potage (Valhalla's site
# before its track was laid into the island south-west of it: its hall of the fallen
# still dressed there, valhalla_hall.py); its spur road from the road down to the Forêt
# Potage (a point on it, map px) west, past the longship's yard, to the track's
# north-east corner, just before its start (map px: on the track, short of its corner,
# on its northern half: off its start arch's east pillar, arches.py)
VALHALLA_CORNER = (0.41, 0.17)
VALHALLA_ROAD = (11694 / (W * CELL), 4320 / (H * CELL))
VALHALLA_BEND = (11380 / (W * CELL), 4322 / (H * CELL))
VALHALLA_TRACK = (11085 / (W * CELL), 4336 / (H * CELL))
# The crossroads at the end of the desert's two roads, on the west foreland of Gorge
# rouage (gorge.py: the canyon's plateau east of it; Route des illusions' garden stood
# there before the gorge); its access road from the crossroads south-east round the
# plateau's foot, in through the gorge's mouth to its low terrace (map px: gorge.py
# ACCESS, the ground shaped under it), and the provisional ramp up onto its plateau
# from the access road (gorge.py RAMP; the last of ROADS, below)
GORGE_JUNCTION = (0.62, 0.85)
GORGE_ACCESS = [GORGE_JUNCTION] + [(x / (W * CELL), y / (H * CELL))
                                   for x, y in GORGE_ACCESS_PX]
# (its provisional ramp, steps 1 to 6 of its project: none since its race, step 7)
GORGE_RAMP = [(x / (W * CELL), y / (H * CELL)) for x, y in GORGE_RAMP_PX]
# (its back way in: a road from the desert road north of it, past the oasis of
# Saffraya, south to the foot of its east plateau's flank, where the tunnel up through
# the plateau begins: gorge_back.py BACK_ROAD; drawn through its points without a
# meander, laid with its tunnel, after every other road, site, trail and landmark, so
# that none of them moves: not one of ROADS)
GORGE_BACK = [(x / (W * CELL), y / (H * CELL)) for x, y in GORGE_BACK_PX]
# The road leaving Retro City for the sakura hills on the city's north-east edge (Toit
# Néon's site before its arena was laid into the island east of it, raised on its
# building: its neon block still dressed there round the arch it had on the road,
# neon_rooftop.py); its spur road from the road there (SITES_ON_ROAD: its arch's point)
# east to its tower's main door (taking the kart up onto the deck; the spur laid after
# SITES_ON_ROAD)
ROOFTOP_CORNER = (0.15, 0.51)
#: Where its spur road turns straight in to the tower's main door (on the tower's
#: middle line: the door halfway between its two climbing lanes, facade_climb.py)
ROOFTOP_DOOR_RUN = (4600 / (W * CELL), 10400 / (H * CELL))
# Neon Harbour's container port at the end of the road from the south, on the bay
# (its site before its track was laid into the island north-west of it, across the
# river's mouth: the port still dressed there, neon_harbour.py); its spur road from the
# road north of the river's bridge (a point of it, map px) down the river's west bank
# (map px), to the stub off its roundabout's east side (map px: on the stub, inside its
# square)
HARBOUR_PORT = (0.115, 0.53)
# The city's quays (quays.py) leave the port alone from PORT_FREE px north of its first
# quay's section (neon_harbour.QUAY) south: its shore north of it, up to the river's
# mouth, a quay
PORT_FREE = 16
HARBOUR_ROAD = (4870 / (W * CELL), 7080 / (H * CELL))
HARBOUR_BANK = (4400 / (W * CELL), 7560 / (H * CELL))
HARBOUR_SLOPE = (3800 / (W * CELL), 8300 / (H * CELL))
HARBOUR_SHORE = (3250 / (W * CELL), 9050 / (H * CELL))
HARBOUR_EDGE = (2960 / (W * CELL), 9522 / (H * CELL))
HARBOUR_STUB = (2800 / (W * CELL), 9522 / (H * CELL))
# The sites moved onto their circuit since the ruins and the trails were laid, at their
# former places: their plateaus kept (the roads' profiles and the trails there stay as
# they were), the ruins keep away from them (far from the desert: the lone pieces'
# random numbers are drawn only away from the sites, a site moved would move every
# piece after it, all over the desert), the trails too
FORMER_SITES = {"dojo-arena": DOJO_JUNCTION, "soup-forest": SOUP_JUNCTION,
                "tina": TINA_JUNCTION, "frost-peak": FROST_PASS,
                "ninja-maze": NINJA_JUNCTION, "lava-works": LAVA_VALLEY,
                "valhalla": VALHALLA_CORNER, "gorge": GORGE_JUNCTION,
                "rooftop-arena": ROOFTOP_CORNER, "harbour": HARBOUR_PORT}
# The sites moved onto their circuit whose former place is still the site for the
# plateaus, the mountain's hamlets and refuges, the coast's and desert's sites, the
# parapets and the half tunnels (in its turn among the sites: they all stay as they
# were round it); no plateau at their start (a tilted circuit's own slope there)
KEPT_PLACES = ("frost-peak", "lava-works", "valhalla", "gorge", "rooftop-arena",
               "harbour")
#: Cells either side of a road kept where a circuit's ring is eased (`keep_roads`)
KEPT_BANKS = 3


def kept_places():
    """SITES, those KEPT_PLACES at their former places"""
    return [(s, label) + (FORMER_SITES[s] if s in KEPT_PLACES else (x, y))
            for s, label, x, y in SITES]

# The sites on their circuit's start not flattened into a plateau before it is laid
# (Dédale Ninja's: its start in its castle's court, the square stamped with its own
# relief anyway)
UNFLATTENED = {"ninja-maze"}

# Roads: polylines through the sites (flattened into the relief, bridges over rivers)
ROADS = [
    # The west loop: the city, the harbour, the plains
    ["village", (0.30, 0.57), TINA_JUNCTION, (0.20, 0.60), "city", HARBOUR_PORT],
    ["city", ROOFTOP_CORNER, (0.17, 0.45), (0.17, 0.36), DOJO_JUNCTION],
    ["city", "urban-tour", (0.19, 0.72), "robot-factory"],
    [TINA_JUNCTION, (0.27, 0.70), "gala", (0.36, 0.80), "toxic-lab"],
    [DOJO_JUNCTION, NINJA_JUNCTION, (0.30, 0.14), VALHALLA_CORNER],
    # North: the forest, the mountain
    ["village", (0.40, 0.48), SOUP_JUNCTION, (0.40, 0.28), VALHALLA_CORNER],
    [SOUP_JUNCTION, (0.45, 0.33), (0.52, 0.30), FROST_PASS, (0.62, 0.25),
     ICE_JUNCTION],
    # East: the jungle and the volcano
    ["village", (0.46, 0.55), (0.56, 0.52), (0.66, 0.47), "volcano-jungle",
     (0.84, 0.40), LAVA_VALLEY],
    # South-east: the desert, the space centre
    # (skirting the alien crater: on from its junction below)
    [(0.56, 0.52), (0.56, 0.62), CRATER_JUNCTION, ALIEN_JUNCTION],
    [CRATER_JUNCTION, (0.58, 0.80), GORGE_JUNCTION],
    ["toxic-lab", (0.50, 0.83), GORGE_JUNCTION],
    # A trail through the glowing mushroom forest
    # (from the Forêt Potage's road west of the river: a road starting on the water
    # would make a bridge with no bank on that side)
    [(0.425, 0.35), (0.47, 0.375), (0.51, 0.42), (0.53, 0.47), (0.56, 0.52)],
]
TRAIL_ROAD = len(ROADS) - 1  # (the mushroom trail: its bridges of wood)
# The desert road on from the alien crater's junction, the teleport pad's spur road
ROADS += [
    [ALIEN_JUNCTION, (0.76, 0.76), "orbital-station"],
    ["alien-ship", ALIEN_JUNCTION],
    # (into Cratère's bowl through the gate in its rim: its start, circuits.py; last,
    # the other roads keep their meanders' seeds)
    ["crater-arena", CRATER_JUNCTION],
    # (into Patinoire Glacier from its boards' north gap, through a gate in its glacier's
    # walls: the rink itself left clear; last, as Cratère's)
    [ICE_GATE, ICE_JUNCTION],
    # (to Dojo Sakura's gate, the courtyard itself left clear; last, as Cratère's)
    [DOJO_ROAD, DOJO_GATE],
    # (to Forêt Potage's track, just before its start; last, as Cratère's)
    [SOUP_ROAD, SOUP_BEND, SOUP_TRACK],
    # (to Circuit Tina's track, just before its start; last, as Cratère's)
    [TINA_ROAD, TINA_BEND, TINA_TRACK],
    # (to Frost Peak's col, just before its start; last, as Cratère's)
    [FROST_ROAD, FROST_BEND, FROST_TRACK],
    # (to Dédale Ninja's court, through its village; last, as Cratère's)
    [NINJA_ROAD, NINJA_STREET, NINJA_GATE],
    # (Lava Works' rim road up the volcano to its belvedere; in place of the spur road
    # to its old causeway, as Cratère's)
    LAVA_RIM,
    # (to Valhalla's track, just before its start; last, as Cratère's)
    [VALHALLA_ROAD, VALHALLA_BEND, VALHALLA_TRACK],
    # (Gorge rouage's access road, from the crossroads to its low terrace; last, as
    # Cratère's: laid late, on the gorge's relief, LATE_ROADS)
    GORGE_ACCESS,
]
# The circuits laid after the props (place_props: the desert's ruins, oases, statues and
# camps, the gorge and the red canyon, the coast's sites draw their places in turn
# over the whole desert and coast, from the free cells: a square or a road there before
# them would move them all), and the roads at the end of ROADS laid with them (their
# spur roads: no smoothed band in the relief, no profile in finalize; lay_late_roads)
# (Toit Néon's too: the city's buildings are placed over the whole city; its spur road
# appended after SITES_ON_ROAD, below)
LATE_CIRCUITS = ("rooftop-arena", "harbour")
#: Toit Néon's spur road ends this far (px) short of its tower's main door (its
#: ribbon's corners off the tower's sheer foot)
DOOR_GAP = 10
LATE_ROADS = 3 + bool(GORGE_RAMP)
# (the last of them laid after the late circuits, on the ground they eased round their
# squares: Neon Harbour's spur road down to its quays, cut into the slope)
# (and Gorge rouage's provisional ramp, the very last of ROADS: the other roads keep
# their places in the list)
LATE_ROADS_AFTER = 1 + bool(GORGE_RAMP)
#: The roads drawn straight through their points, no meander (the gorge's own: its
#: relief is shaped along them, gorge.py)
UNMEANDERED = (GORGE_ACCESS,) + ((GORGE_RAMP,) if GORGE_RAMP else ())

# ---------------------------------------------------------------------------
# Noise (computed once, from SEED)
# ---------------------------------------------------------------------------

rng = np.random.default_rng(SEED)


def value_noise(cells: int) -> np.ndarray:
    """Smooth noise in [-1, 1] with features every `cells` cells"""
    gw, gh = W // cells + 3, H // cells + 3
    grid = rng.uniform(-1, 1, (gh, gw))
    big = ndimage.zoom(grid, cells, order=3)
    oy, ox = rng.integers(0, cells, 2)
    return big[oy:oy + H, ox:ox + W]


def fbm(cells: int, octaves: int, gain: float = 0.5) -> np.ndarray:
    total = np.zeros((H, W))
    amp, norm = 1.0, 0.0
    for _ in range(octaves):
        total += amp * value_noise(max(2, cells))
        norm += amp
        amp *= gain
        cells //= 2
    return total / norm


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

YY, XX = np.mgrid[0:H, 0:W].astype(np.float64)


def cell(p):
    return p[0] * W, p[1] * H


def polygon_mask(points) -> np.ndarray:
    img = Image.new("L", (W, H), 0)
    ImageDraw.Draw(img).polygon([cell(p) for p in points], fill=1)
    return np.array(img, dtype=bool)


def polyline_mask(points, width=1) -> np.ndarray:
    img = Image.new("L", (W, H), 0)
    ImageDraw.Draw(img).line([cell(p) for p in points], fill=1, width=width)
    return np.array(img, dtype=bool)


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def catmull_rom(points, per_segment=24):
    """A smooth curve through the points (fractions of the box)"""
    pts = [np.array(p, dtype=float) for p in points]
    pts = [pts[0] * 2 - pts[1]] + pts + [pts[-1] * 2 - pts[-2]]
    out = []
    for i in range(1, len(pts) - 2):
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[i + 1], pts[i + 2]
        for k in range(per_segment):
            t = k / per_segment
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t +
                              (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t +
                              (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    out.append(pts[-2])
    return [tuple(p) for p in out]


def meander(points, amplitude, wavelength, seed):
    """The curve pushed sideways by a smooth noise (rivers, roads): amplitude and
    wavelength in fractions of the width; the ends stay in place"""
    curve = np.array(catmull_rom(points), dtype=float)
    seg = np.diff(curve, axis=0)
    seglen = np.hypot(seg[:, 0] * W, seg[:, 1] * H)
    s_along = np.concatenate([[0], np.cumsum(seglen)]) / W
    local = np.random.default_rng(seed)
    knots = local.uniform(-1, 1, int(s_along[-1] / wavelength) + 4)
    offset = np.interp(s_along / wavelength, np.arange(len(knots)), knots)
    offset = ndimage.gaussian_filter1d(offset, 3)
    ends = np.minimum(s_along, s_along[-1] - s_along) / max(wavelength, 1e-6)
    offset *= np.clip(ends, 0, 1) * amplitude
    tangent = np.gradient(curve * [W, H], axis=0)
    tangent /= np.linalg.norm(tangent, axis=1, keepdims=True) + 1e-9
    normal = np.stack([-tangent[:, 1] / W, tangent[:, 0] / H], axis=1) * W
    return [tuple(p) for p in curve + normal * offset[:, None]]


def skirt_squares(curve, path, ids):
    """A river pushed out of the squares of the circuits `ids` (laid over it, they
    would cut it): `curve` its line (fractions of the box), `path` its points every
    cell (densify's, cells). Every point of `path` within SKIRT_CLEAR px of a square's
    sides (or in it) moved straight out to that distance from its nearest point of the
    square (round its corners), the push smoothed along the path so it bends round
    gently, pushed out once more, evenly spaced along the bend (as many: its water
    never broken between them). The rest stays exactly in place (a push under
    SKIRT_TOL px dropped): the river's points, widths and bed beyond the bend as they
    were. Returns the path and the curve, its points in the bend replaced by the
    path's"""
    pts = np.asarray(path, dtype=float) * CELL
    along = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(pts, axis=0).T))])
    fade = np.clip(np.minimum(along, along[-1] - along) / SKIRT_ENDS, 0, 1)[:, None]
    boxes = []
    for spec in CIRCUITS:
        if spec["id"] in ids:
            size = map_size(spec)
            boxes.append((spec["x0"], spec["y0"], spec["x0"] + size, spec["y0"] + size))

    def push(p, clear=SKIRT_CLEAR):
        out = p.copy()
        for x0, y0, x1, y1 in boxes:
            nx, ny = np.clip(out[:, 0], x0, x1), np.clip(out[:, 1], y0, y1)
            dx, dy = out[:, 0] - nx, out[:, 1] - ny
            d = np.hypot(dx, dy)
            inside = d < 1e-6
            # (in the square: out through its nearest side)
            gaps = np.stack([out[:, 0] - x0, x1 - out[:, 0], out[:, 1] - y0,
                             y1 - out[:, 1]], axis=1)
            side = gaps.argmin(axis=1)
            sx = np.choose(side, [-1.0, 1.0, 0.0, 0.0])
            sy = np.choose(side, [0.0, 0.0, -1.0, 1.0])
            nx = np.where(inside & (sx != 0), np.where(sx < 0, x0, x1), nx)
            ny = np.where(inside & (sy != 0), np.where(sy < 0, y0, y1), ny)
            dx = np.where(inside, sx, dx / np.maximum(d, 1e-6))
            dy = np.where(inside, sy, dy / np.maximum(d, 1e-6))
            near = d < clear
            out[near, 0] = nx[near] + dx[near] * clear
            out[near, 1] = ny[near] + dy[near] * clear
        return out

    moved = pts
    for _ in range(3):
        shift = ndimage.gaussian_filter1d(push(moved, SKIRT_CLEAR + SKIRT_MARGIN) - pts,
                                          SKIRT_SMOOTH / CELL, axis=0, mode="nearest")
        shift *= fade
        shift[np.hypot(*shift.T) < SKIRT_TOL] = 0
        moved = pts + shift
    moved = push(moved)
    bend = np.nonzero(np.hypot(*(moved - pts).T) > 0)[0]
    if not len(bend):
        return path, curve
    lo, hi = bend[0], bend[-1]
    run = moved[lo - 1:hi + 2]
    arc = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(run, axis=0).T))])
    even = np.linspace(0, arc[-1], len(run))
    moved[lo - 1:hi + 2] = np.stack([np.interp(even, arc, run[:, 0]),
                                     np.interp(even, arc, run[:, 1])], axis=1)
    # (the curve's points' places along the path, as densify lays them a cell apart)
    first, k = [], 0
    for a, b in zip(curve, curve[1:]):
        first.append(k)
        k += max(1, int(np.hypot(*np.subtract(cell(b), cell(a)))))
    first.append(k)
    out = [p for p, k in zip(curve, first) if k < lo]
    out += [(x / (W * CELL), y / (H * CELL)) for x, y in moved[lo:hi + 1:SKIRT_EVERY]]
    out += [p for p, k in zip(curve, first) if k > hi]
    return moved / CELL, out


def densify(points, step=2.0):
    """The polyline's points every `step` cells, with their fraction along it"""
    pts = [np.array(cell(p)) for p in points]
    out, frac = [], []
    lengths = [np.linalg.norm(b - a) for a, b in zip(pts, pts[1:])]
    total = sum(lengths)
    done = 0.0
    for (a, b), length in zip(zip(pts, pts[1:]), lengths):
        n = max(1, int(length / step))
        for i in range(n):
            t = i / n
            out.append(a + (b - a) * t)
            frac.append((done + length * t) / total)
        done += length
    out.append(pts[-1])
    frac.append(1.0)
    return np.array(out), np.array(frac), total


def nearest_on_path(path: np.ndarray):
    """For every cell: distance (cells) to the path and the nearest path index"""
    mask = np.ones((H, W), dtype=bool)
    idx_img = np.full((H, W), -1, dtype=np.int32)
    for i, (x, y) in enumerate(path):
        xi, yi = int(round(x)), int(round(y))
        if 0 <= xi < W and 0 <= yi < H:
            mask[yi, xi] = False
            idx_img[yi, xi] = i
    dist, (iy, ix) = ndimage.distance_transform_edt(mask, return_indices=True)
    return dist, idx_img[iy, ix]


# ---------------------------------------------------------------------------
# Generation
# ---------------------------------------------------------------------------


# The island's roads run off the pillars of a circuit's start arch (hub-markers.ts: the
# arch across the track at its start, its pillars the track's half width plus 18 px
# either side; arches.py arch_faults): the meanders ran the road through Jungle
# Volcanique's start (its arch's north pillar, map px, on its axis, the road grazing
# the track's bend west of it): {road (index in ROADS): [pillar (map px)]}; the road
# pushed sideways away from the pillar to PILLAR_DETOUR px of its axis (the road's
# half width, PILLAR_CLEAR beyond, a margin), eased in and out over DETOUR_REACH px
# along it (the rest of the road as it was)
PILLAR_DETOURS = {7: [(24252, 8712)]}
PILLAR_DETOUR = ARCH_ROAD_HALF + PILLAR_CLEAR + 6
DETOUR_REACH = 420


def _detour(points, pillar):
    """A meandered polyline (fractions of the box) pushed sideways off a pillar (map
    px) to PILLAR_DETOUR px of it, eased over DETOUR_REACH px along it"""
    pts = np.array(points, dtype=float) * [W * CELL, H * CELL]
    off = pts - pillar
    dist = np.hypot(*off.T)
    n = int(np.argmin(dist))
    tangent = np.gradient(pts, axis=0)
    tangent /= np.linalg.norm(tangent, axis=1, keepdims=True) + 1e-9
    normal = np.stack([-tangent[:, 1], tangent[:, 0]], axis=1)
    side = float(off[n] @ normal[n])
    push = PILLAR_DETOUR - abs(side)
    if push <= 0:
        return points
    along = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(pts, axis=0).T))])
    t = np.clip(1 - np.abs(along - along[n]) / DETOUR_REACH, 0, 1)
    ease = t * t * (3 - 2 * t)
    pts += normal * ((1 if side >= 0 else -1) * push * ease)[:, None]
    return [tuple(p) for p in pts / [W * CELL, H * CELL]]


def road_polylines():
    """The roads' meandered polylines (fractions of the box), from ROADS (off the
    circuits' start arches' pillars, PILLAR_DETOURS)"""
    site_pos = {sid: (x, y) for sid, _, x, y in SITES}
    roads = []
    for road in ROADS:
        pts = [site_pos[p] if isinstance(p, str) else p for p in road]
        line = meander(pts, 0 if any(road is r for r in UNMEANDERED + (LAVA_RIM,))
                       else 0.004, 0.025, SEED + 100 + len(roads))
        for pillar in PILLAR_DETOURS.get(len(roads), ()):
            line = _detour(line, np.array(pillar, dtype=float))
        roads.append(line)
    return roads


# The sites the road through them was pushed away from by its meanders (up to ~100 px:
# their arch stood beside it, on the grass, a square or a lot, a pillar on the road):
# put back on it, at the nearest point of its centreline, for their arch (island.json's
# sites; their dressing keeps it clear, site_arch), slid along it, a few px at a time
# up to ARCH_SLIDE px, until its pillars are clear of the other roads (Retro City's:
# the roads north and south ending at its place, by the road; arches.py PILLAR_CLEAR);
# the rest is laid round their place in SITES, where the road is still drawn through
# (their plateau, the roads' profiles, the city's lots, their dressing's layout and
# every other module's clearances: the rest of the island stays as it was)
ON_THEIR_ROAD = ("urban-tour", "rooftop-arena", "gala", "city", "toxic-lab")
ARCH_SLIDE = 160


def _sites_on_road():
    """{site id: its point on its road (fractions of the box)} for ON_THEIR_ROAD; the
    px each was slid along its road in ARCH_SLIDES"""
    roads = road_polylines()
    out = {}
    for sid in ON_THEIR_ROAD:
        # (a site moved onto its circuit: at its former place, its arch's point kept for
        # its dressing, site_arch, and its spur road)
        former = FORMER_SITES.get(sid)
        site = np.array(cell(former or next((x, y) for s, _, x, y in SITES
                                            if s == sid))) * CELL
        k = next(k for k, road in enumerate(ROADS) if (former or sid) in road)
        pts = np.array([cell(p) for p in roads[k]]) * CELL
        a, b = pts[:-1], pts[1:]
        ab = b - a
        t = np.clip(np.sum((site - a) * ab, axis=1) / np.maximum(
            np.sum(ab * ab, axis=1), 1e-9), 0, 1)
        near = a + ab * t[:, None]
        n = int(np.argmin(np.hypot(*(near - site).T)))
        # (along the road: its length at each point, the nearest point's)
        lengths = np.concatenate([[0], np.cumsum(np.hypot(*ab.T))])
        at = lengths[n] + t[n] * np.hypot(*ab[n])
        others = [np.array([cell(p) for p in road]) * CELL
                  for j, road in enumerate(roads) if j != k]
        for slide in sorted(range(-ARCH_SLIDE, ARCH_SLIDE + 1, 4), key=abs):
            m = int(np.clip(np.searchsorted(lengths, at + slide) - 1, 0, len(ab) - 1))
            u = np.clip((at + slide - lengths[m]) / max(np.hypot(*ab[m]), 1e-9), 0, 1)
            point = a[m] + ab[m] * u
            across = np.array([-ab[m][1], ab[m][0]]) / max(np.hypot(*ab[m]), 1e-9)
            if all(_polyline_dist(point + side * ARCH_HALF * across, o) >=
                   ARCH_ROAD_HALF + PILLAR_CLEAR for side in (-1, 1) for o in others):
                break
        else:
            point, slide = near[n], 0
        ARCH_SLIDES[sid] = slide
        x, y = point
        out[sid] = (x / (W * CELL), y / (H * CELL))
    return out


def _polyline_dist(p, pts):
    """px from p to a polyline (px)"""
    a, b = pts[:-1], pts[1:]
    ab = b - a
    t = np.clip(np.sum((p - a) * ab, axis=1) / np.maximum(np.sum(ab * ab, axis=1), 1e-9),
                0, 1)
    return float(np.min(np.hypot(*(a + ab * t[:, None] - p).T)))


ARCH_SLIDES = {}
SITES_ON_ROAD = _sites_on_road()
# (to Toit Néon's deck, from where its arch stood on the road up the ramp to its start;
# last, as Cratère's: laid late, LATE_ROADS)
# (its last stretch straight in to the door on the tower's middle, ROOFTOP_DOOR_RUN px:
# the door between its two climbing lanes, facade_climb.py)
ROADS.append([SITES_ON_ROAD["rooftop-arena"],
              ROOFTOP_DOOR_RUN,
              next((x, y) for s, _, x, y in SITES if s == "rooftop-arena")])
# (to Neon Harbour's roundabout, down the river's west bank; the very last: laid after
# the late circuits, LATE_ROADS_AFTER)
ROADS.append([HARBOUR_ROAD, HARBOUR_BANK, HARBOUR_SLOPE, HARBOUR_SHORE, HARBOUR_EDGE,
              HARBOUR_STUB])
# (Gorge rouage's provisional ramp up onto its plateau, from its access road: after
# the others, they keep their meanders' seeds; laid late, on the gorge's relief)
if GORGE_RAMP:
    ROADS.append(GORGE_RAMP)


def dune_profile(phase):
    """0 in the trough, up the windward slope to 1 at the crest, steeply back down"""
    f = phase - np.floor(phase)
    up = smoothstep(0.0, DUNE_CREST, f)
    down = 1 - smoothstep(DUNE_CREST, 1.0, f)
    return np.where(f < DUNE_CREST, up, down) ** 1.3


def dunes(is_desert, mesa_n, sd):
    """The desert's dunes (height units), from their own noise: the old dunes' draw
    is still taken from the island's, the rest of the island stays as it was"""
    global rng
    fbm(40, 2)
    island_rng = rng
    rng = np.random.default_rng(SEED + 700)
    try:
        return _dunes(is_desert, mesa_n, sd)
    finally:
        rng = island_rng


def _dunes(is_desert, mesa_n, sd):
    a = np.radians(DUNE_WIND)
    along = XX * np.cos(a) + YY * np.sin(a)
    across = -XX * np.sin(a) + YY * np.cos(a)
    # Big dunes: the line warped, the height wandering, broken into crescents
    phase = along / DUNE_LENGTH + fbm(90, 3) * 2.4 + fbm(28, 2) * 0.5
    size = 0.45 + 0.55 * smoothstep(0.25, 0.7, fbm(70, 3) + 0.5)
    crescents = 0.55 + 0.45 * np.abs(np.sin(across / 34 + fbm(50, 2) * 3))
    big = dune_profile(phase) * size * crescents * DUNE_HEIGHT
    # Small dunes on them, at an angle
    b = a + np.radians(28)
    phase2 = (XX * np.cos(b) + YY * np.sin(b)) / (DUNE_LENGTH * 0.3) + fbm(36, 2) * 1.6
    small = dune_profile(phase2) * np.clip(0.7 + fbm(40, 2), 0.3, 1) * DUNE_HEIGHT * 0.2
    # Ripples: short sharp ridges (the facets catching the light), a little roughness
    phase3 = along / 6.5 + fbm(20, 2) * 1.2 + fbm(8, 1) * 0.25
    ripples = dune_profile(phase3) * DUNE_RIPPLE * (0.5 + 0.5 * np.clip(fbm(30, 2) + 0.6, 0, 1))
    rough = fbm(6, 1) * DUNE_ROUGH
    mask = ndimage.gaussian_filter(is_desert.astype(float), 14)
    mask = smoothstep(0.35, 0.8, mask) * smoothstep(25, 70, sd)
    mask *= 1 - smoothstep(0.24, 0.3, mesa_n)
    return (big + small + ripples + rough) * mask


def generate():
    # --- Coast: the polygon, roughened by noise on its signed distance
    inside = polygon_mask(COAST)
    d_in = ndimage.distance_transform_edt(inside)
    d_out = ndimage.distance_transform_edt(~inside)
    signed = d_in - d_out  # cells, > 0 on land
    coast_noise = fbm(96, 5) * 28 + fbm(24, 3) * 8
    sd = signed + coast_noise
    land = sd > 0

    # --- Base: lowlands rising from the coast, gentle rolling noise
    height = np.clip(sd / 220.0, 0, 1) ** 0.8 * 0.07
    height += np.clip(sd / 60.0, 0, 1) * (fbm(128, 5) * 0.025 + 0.01)
    hills = np.clip(fbm(90, 5), 0, None) ** 1.5 * 0.09
    height += hills * smoothstep(30, 160, sd)

    # --- Mountain ranges: ridged noise along the polylines
    ridged = 1 - np.abs(fbm(48, 5))
    ridged = ridged ** 2
    for ridge in RIDGES:
        path, frac, _ = densify(ridge["points"])
        dist, idx = nearest_on_path(path)
        hs = np.interp(frac, np.linspace(0, 1, len(ridge["heights"])),
                       ridge["heights"])
        top = hs[idx]
        width = ridge["width"] * W
        falloff = np.exp(-(dist / width) ** 2)
        height = np.maximum(height, height + top * falloff * (0.55 + 0.6 * ridged))
    # (the north massif's creases softened: north_relief.py)
    height = soften_north(height, XX, YY, CELL)

    # --- The volcano: a broad cone, the great crater's ring on it, its floor and lava
    # (volcano_crater.py; drawn with the island's noises the old cone was: their draws
    # in the same order, the rest of the island as it was)
    n_wide = fbm(60, 3)
    n_ravine = fbm(30, 2)
    n_fine = fbm(16, 3)
    cone, ring = volcano_relief(XX * CELL, YY * CELL, n_wide, n_ravine, n_fine)
    crater_lava_mask, crater_depth = crater_lava(XX * CELL, YY * CELL)
    cone = (cone - np.where(ring, crater_depth, 0.0)) / HEIGHT_MAX
    # (the island's own ground replaced inside the ring, raised to the cone outside)
    height = np.where(ring, cone, np.maximum(height, cone))

    # --- The alien crash crater: a bowl and its rim
    ax, ay = cell(ALIEN_CRATER["center"])
    r = np.hypot(XX - ax, YY - ay) / W
    rr = r / ALIEN_CRATER["radius"]
    height += ALIEN_CRATER["rim"] * np.exp(-((rr - 1) / 0.25) ** 2)
    height -= ALIEN_CRATER["depth"] * smoothstep(1.0, 0.2, rr)
    crater_rr = rr

    # --- Biomes: nearest seed, distances warped by noise
    wx = fbm(200, 5) * 120 + fbm(50, 3) * 55
    wy = fbm(200, 5) * 120 + fbm(50, 3) * 55
    best = np.full((H, W), np.inf)
    biome = np.zeros((H, W), dtype=np.int32)
    names = list(BIOMES)
    for name, sx, sy in SEEDS:
        d = np.hypot(XX + wx - sx * W, YY + wy - sy * H)
        closer = d < best
        best[closer] = d[closer]
        biome[closer] = names.index(name)

    # Desert mesas: terraced plateaus with steep edges
    mesa_n = fbm(64, 3)
    is_desert = biome == names.index("desert")
    mesa = smoothstep(0.28, 0.34, mesa_n) * 0.05 + smoothstep(0.5, 0.55, mesa_n) * 0.04
    # (none in the alien crater: its bowl stays smooth)
    height += np.where(is_desert, mesa, 0) * smoothstep(20, 80, sd) * \
        crater_calm(crater_rr)
    # Dunes: long ridges across the wind (DUNE_WIND), a gentle windward slope up to
    # a sharp crest, a steep slip face down; their height and line wander, they break
    # into crescents; smaller dunes and ripples ride on them. Faded at the desert's
    # edge, off the mesas, by the coast
    height += dunes(is_desert, mesa_n, sd) * crater_calm(crater_rr, 0.08)
    # The furrow the alien ship ploughed into the desert, down into its crater
    height = carve_furrow(height, XX, YY, (ax, ay), ALIEN_CRATER["radius"] * W)

    # Swamp ponds: shallow water in the hollows
    is_swamp = biome == names.index("swamp")
    core = ndimage.gaussian_filter(is_swamp.astype(float), 25)
    ponds = is_swamp & (fbm(18, 3) > 0.5 - 0.22 * core) & (sd > 20)
    # No pond on a site's plateau nor on a road (they would only make tiny bridges)
    clear = np.zeros((H, W), dtype=bool)
    for _, _, x, y in SITES:
        sx, sy = cell((x, y))
        clear |= np.hypot(XX - sx, YY - sy) < 24
    for pts in road_polylines():
        clear |= polyline_mask(pts, width=13)
    ponds &= ~clear
    flat = np.minimum(height, 0.02 + fbm(60, 2) * 0.01)
    height = height + (flat - height) * smoothstep(0.3, 0.7, core)

    # --- Lakes: flat water at the level of their shore
    lake_mask = np.zeros((H, W), dtype=bool)
    lake_level = np.full((H, W), np.nan)  # the water surface of the lakes (not ponds)
    for lake in LAKES:
        lx, ly = cell(lake["center"])
        r = np.hypot(XX - lx, YY - ly)
        radius = lake["radius"] * W * (1 + 0.18 * fbm(20, 2))
        m = r < radius
        level = np.percentile(height[(r < radius * 1.4) & ~m], 20) if m.any() else 0
        bank = smoothstep(radius, radius * 1.8, r)
        height = np.where(r < radius * 1.8,
                          np.minimum(height, level + (height - level) * bank +
                                     0.004), height)
        height[m] = level - 0.006
        lake_level[m] = level - 0.003
        lake_mask |= m
    lake_mask |= ponds

    # --- Rivers: carved downhill, the valley widening downstream
    river_mask = np.zeros((H, W), dtype=bool)
    river_level = np.full((H, W), np.nan)
    river_paths = []
    for n, river in enumerate(RIVERS):
        curve = meander(river["points"], 0.016, 0.028, SEED + n)
        path, frac, _ = densify(curve, step=1.0)
        if river.get("skirt"):
            path, curve = skirt_squares(curve, path, river["skirt"])
        river_paths.append(curve)
        xi = np.clip(path[:, 0].round().astype(int), 0, W - 1)
        yi = np.clip(path[:, 1].round().astype(int), 0, H - 1)
        along = height[yi, xi]
        # Never uphill: the cumulative minimum, then a steady slope to the sea
        bed = np.minimum.accumulate(along) - 0.008
        bed = np.minimum(bed, np.linspace(bed[0], -0.01, len(bed)) + 0.02)
        bed = np.minimum.accumulate(bed)
        # The water surface: the bed, through the lakes at their level (never below
        # it upstream nor above it downstream), blurred between them (a blur keeps it
        # never uphill; the valley is carved down to it, it may rise over the bed)
        inside = lake_level[yi, xi]
        surf = bed.copy()
        cuts = [0]
        for run in ndimage.find_objects(ndimage.label(~np.isnan(inside))[0]):
            a, b = run[0].start, run[0].stop
            lvl = np.nanmean(inside[a:b])
            surf[:a] = np.maximum(surf[:a], lvl)
            surf[a:b] = lvl
            surf[b:] = np.minimum(surf[b:], lvl)
            cuts += [a, b]
        cuts.append(len(surf))
        for a, b in zip(cuts[::2], cuts[1::2]):
            if b - a < 2:
                continue
            pad = 32  # (the lakes' levels on both sides: no step at their ends)
            seg = np.concatenate([[surf[max(a - 1, 0)]] * pad, surf[a:b],
                                  [surf[min(b, len(surf) - 1)]] * pad])
            surf[a:b] = ndimage.gaussian_filter1d(seg, 8, mode="nearest")[pad:-pad]
        dist, idx = nearest_on_path(path)
        w0, w1 = river["width"]
        half = w0 + (w1 - w0) * frac[idx]
        valley = half * 7
        # (carved down to the surface, not the bed: the banks start at the water)
        level = surf[idx]
        t = smoothstep(half, valley, dist)
        carved = level + (height - level) * t
        near = dist < valley
        height = np.where(near & (height > carved), carved, height)
        wet = dist < half * (1 + 0.15 * fbm(12, 2))
        river_mask |= wet & land
        river_level = np.where(wet, surf[idx], river_level)

    # --- Roads: a smoothed band of the relief (bridges where they cross water)
    road_mask = np.zeros((H, W), dtype=bool)
    roads = road_polylines()
    # (the late roads laid after the props: lay_late_roads)
    for pts in roads[:len(roads) - LATE_ROADS]:
        road_mask |= polyline_mask(pts, width=3)
    smooth = ndimage.gaussian_filter(height, 6)
    band = ndimage.binary_dilation(road_mask, iterations=4)
    soft = ndimage.gaussian_filter(band.astype(float), 3)
    bridges = road_mask & (river_mask | lake_mask)
    height = np.where(bridges, height, height + (smooth - height) * soft)
    # Flat site plateaus (the sites moved onto their circuit keep theirs at their former
    # places: the roads and trails there stay as they were)
    for sid, _, x, y in kept_places() + [(s, "", x, y) for s, (x, y)
                                         in FORMER_SITES.items() if s not in KEPT_PLACES]:
        if sid in UNFLATTENED and (x, y) != FORMER_SITES.get(sid):
            continue
        sx, sy = cell((x, y))
        r = np.hypot(XX - sx, YY - sy)
        # (a teleport pad's smaller: on the crater's rim)
        flat, out = PAD_FLAT if sid in PAD_SITES else (14, 40)
        plateau = np.median(height[r < flat])
        t = smoothstep(flat, out, r)
        height = np.where(r < out, plateau + (height - plateau) * t, height)

    # --- Final land/sea
    land = land & (height > SEA_LEVEL - 0.02)
    # (the sea only where it reaches the open sea: no pit of sea inside the island)
    lab, _ = ndimage.label(~land)
    border = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    land |= ~np.isin(lab, border[border > 0])
    height = np.where(land, np.maximum(height, 0.002), -0.03 - np.clip(-sd, 0, 200) / 4000)
    water = ~land | lake_mask | river_mask

    # --- Altitude and coast overrides of the biomes
    alt_noise = fbm(32, 3) * 0.04
    rock = (height > 0.30 + alt_noise) & (biome != names.index("volcano"))
    snow = height > 0.48 + alt_noise
    biome[rock] = names.index("rock")
    biome[snow] = names.index("snow")
    beach = land & (sd < 10 + fbm(30, 2) * 6) & (height < 0.03) & \
        ~np.isin(biome, [names.index("city"), names.index("swamp")])
    biome[beach] = names.index("beach")
    biome[~land] = names.index("sea")
    vx, vy = cell(VOLCANO["center"])
    r_v = np.hypot(XX - vx, YY - vy) / W * (1 + 0.25 * fbm(40, 3))
    # (the volcano's ground: its cone, its crater's ring and outer wall, where the cone
    # stands above the lowland round it)
    near_volcano = (r_v < VOLCANO["radius"] * 0.85) | \
        (ring | (cone > 0.2)) & (r_v < VOLCANO["radius"] * 1.25)
    biome[near_volcano & land] = names.index("volcano")
    # (the old crater's lava's noise still drawn: the island's noises after it as
    # they were)
    fbm(8, 2)
    lava = crater_lava_mask

    return {
        "height": height, "land": land, "water": water, "lakes": lake_mask,
        "rivers": river_mask, "river_paths": river_paths, "roads": roads, "road_mask": road_mask,
        "bridges": bridges, "biome": biome, "names": names, "lava": lava,
        "lake_level": lake_level, "river_level": river_level, "ponds": ponds,
    }


# ---------------------------------------------------------------------------
# Preview
# ---------------------------------------------------------------------------


def hillshade(height):
    z = height * HEIGHT_MAX / CELL * 2  # cells (relief exaggerated x2)
    gy, gx = np.gradient(z)
    az, alt = math.radians(315), math.radians(40)
    nx, ny, nz = -gx, -gy, np.ones_like(z)
    n = np.sqrt(nx * nx + ny * ny + nz * nz)
    lx = math.cos(alt) * math.sin(az)
    ly = -math.cos(alt) * math.cos(az)
    lz = math.sin(alt)
    return np.clip((nx * lx + ny * ly + nz * lz) / n, 0, 1)


def render(data, out_dir):
    height, biome, names = data["height"], data["biome"], data["names"]
    palette = np.array([BIOMES[n] for n in names], dtype=np.float64)
    color = palette[biome]
    shade = hillshade(height)[..., None]
    color = color * (0.45 + 0.75 * shade)
    # Sea: deeper, darker
    deep = np.clip(-height / 0.08, 0, 1)[..., None]
    sea = np.array([70, 150, 200]) * (1 - deep) + np.array([24, 60, 120]) * deep
    color = np.where(data["land"][..., None], color, sea)
    fresh = data["lakes"] | data["rivers"]
    color = np.where(fresh[..., None], np.array([62, 140, 210]), color)
    # Frozen glacier lake
    color = np.where((fresh & (biome == names.index("snow")))[..., None] |
                     (fresh & (height > 0.25))[..., None],
                     np.array([190, 225, 245]), color)
    color = np.where(data["lava"][..., None], np.array([255, 96, 24]), color)
    road = data["road_mask"] & ~data["bridges"]
    color = np.where(road[..., None], np.array([92, 84, 78]), color)
    color = np.where(data["bridges"][..., None], np.array([150, 100, 60]), color)
    img = Image.fromarray(np.clip(color, 0, 255).astype(np.uint8))

    relief = Image.fromarray((np.clip(shade[..., 0], 0, 1) * 255).astype(np.uint8))
    relief.save(os.path.join(out_dir, "island1-relief.png"))

    draw = ImageDraw.Draw(img)
    font_path = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
    font = ImageFont.truetype(font_path, 20)
    small = ImageFont.truetype(font_path, 15)
    for sid, label, x, y in SITES:
        cx, cy = cell((x, y))
        village = sid == "village"
        rad = 11 if village else 8
        fill = (255, 214, 64) if village else (236, 60, 120)
        draw.ellipse([cx - rad, cy - rad, cx + rad, cy + rad], fill=fill,
                     outline=(20, 20, 30), width=3)
        tx, ty = cx + rad + 4, cy - 11
        draw.text((tx, ty), label, font=font, fill=(255, 255, 255),
                  stroke_width=3, stroke_fill=(20, 20, 30))
    # Scale bar: 5000 px, and the crossing time
    bar = 5000 / CELL
    x0, y0 = 40, H - 50
    draw.rectangle([x0, y0, x0 + bar, y0 + 8], fill=(255, 255, 255),
                   outline=(20, 20, 30), width=2)
    draw.text((x0, y0 - 24), "5 000 px  (~1 min de kart)", font=small,
              fill=(255, 255, 255), stroke_width=2, stroke_fill=(20, 20, 30))
    draw.text((40, 30), "Île n°1 · 28 672 × 20 480 px · N en haut", font=font,
              fill=(255, 255, 255), stroke_width=3, stroke_fill=(20, 20, 30))
    # Legend
    legend = [n for n in names if n != "sea"]
    lx, ly = W - 210, 40
    draw.rectangle([lx - 12, ly - 12, W - 24, ly + len(legend) * 24 + 4],
                   fill=(20, 20, 30))
    labels = {"beach": "Plage", "city": "Ville", "meadow": "Prairie",
              "forest": "Forêt", "sakura": "Collines sakura", "taiga": "Taïga",
              "rock": "Roche", "snow": "Neige", "jungle": "Jungle",
              "volcano": "Volcan", "desert": "Désert", "swamp": "Marais",
              "wasteland": "Friche"}
    for i, n in enumerate(legend):
        y = ly + i * 24
        draw.rectangle([lx, y, lx + 18, y + 18], fill=BIOMES[n])
        draw.text((lx + 28, y), labels.get(n, n), font=small, fill=(240, 240, 240))
    img.save(os.path.join(out_dir, "island1-preview.png"))
    return img

# ---------------------------------------------------------------------------
# Export: the runtime data of the hub (src/assets/hub/island1)
# ---------------------------------------------------------------------------

REGION = 128  # cells per region file
#: The island grown south (2026-12-21, the sandstone pillars' new land; 2026-12-22 a
#: second row, the prelude's island: prelude_island.py): two rows of regions more under the layout's frame (W x H, which every step above draws in),
#: open sea added after everything else (`grow_south`): every coordinate of the island
#: as it was stays valid (saves, challenges, records, places), its regions identical
EXTRA_ROWS = 2 * REGION
ROWS = H + EXTRA_ROWS
HEIGHT_UNIT = 0.1  # map px per Int16 unit
ROAD_HALF = 1.75  # cells from the centerline (3 points across, ~56 px)
# The ground under the roads' ribbons' edges (their facets: a cell beyond them, cells
# from the centerline): never cut down by the banks (shape_banks' no_cut, as the road),
# or the ribbon's edge dives to the water beside it, a dihedral across the road
RIBBON_BAND = ROAD_HALF + 1.0
ROAD_GRADE = 0.3  # the steepest slope of a road (cuts through the passes)
BRIDGE_CLEARANCE = 10.0  # px above the water under the deck (spec: >= 8)
GROUND = {"sea": 0, "beach": 0.85, "city": 1.0, "meadow": 0.92, "forest": 0.9,
          "sakura": 0.92, "taiga": 0.9, "rock": 0.9, "snow": 0.82, "jungle": 0.86,
          "volcano": 0.86, "desert": 0.84, "swamp": 0.78, "wasteland": 0.9,
          "mushroom": 0.88, "gorge": 0.9, "redcanyon": 0.86,
          "crystalwaste": 0.9, "forgevalley": 0.9, "helcrater": 0.9,
          "bamboo": 0.9, "tundra": 0.88, "basalt": 0.9,
          "sandstone": 0.9, "blacksand": 0.9}
BIOME_LABELS = {"sea": "Mer", "beach": "Plage", "city": "Ville", "meadow": "Prairie",
                "forest": "Forêt", "sakura": "Collines sakura", "taiga": "Taïga",
                "rock": "Roche", "snow": "Neige", "jungle": "Jungle",
                "volcano": "Volcan", "desert": "Désert", "swamp": "Marais",
                "wasteland": "Friche", "mushroom": "Forêt de champignons",
                "gorge": "Gorge rouage", "redcanyon": "Canyon rouge",
                "crystalwaste": "Désert de cristaux",
                "forgevalley": "Vallée des forges",
                "helcrater": "Cratère du Valhalla",
                "bamboo": "Bambouseraie", "tundra": "Toundra",
                "basalt": "Côte de basalte", "sandstone": "Piliers de grès",
                "blacksand": "Sable noir"}
ROAD_COLOR = (118, 110, 104)
BRIDGE_COLOR = (164, 116, 72)
LAVA_COLOR = (255, 104, 28)
WATER_COLOR = (62, 140, 210)
ICE_COLOR = (200, 230, 248)
# The region files' layout (island.json's "format"), (REGION + 1)^2 points each, in rows:
# Int16 heights (HEIGHT_UNIT), Uint8 flags (the bits below; 1 tunnel, 2 portal
# (tunnels.py), bits 2..3 the shallows' depth level (shallows.py, 0: deep)), Uint8 biome (an index in BIOMES, NO_BIOME: none), Int8 shore. (Format 1, before:
# the biome in the flags' low 4 bits, no biome byte: at most 15 biomes.)
ISLAND_FORMAT = 2
NO_BIOME = 255
A_WATER, A_ROAD, A_BRIDGE, A_LAVA = 16, 32, 64, 128

PROP_TYPES = ["pine", "snowpine", "oak", "birch", "palm", "jungletree", "sakura",
              "cactus", "deadtree", "bush", "rock", "boulder", "reed", "mushroom",
              "lamppost", "tower", "tower2", "block", "block2", "shop", "warehouse",
              "house", "house2", "cottage", "barn", "stall", "well", "windmill",
              "grass", "flowers",
              # (the circuits' props, circuits.py)
              "basalt", "spire", "temple", "hut", "torch", "fence", "rockarch",
              "fern", "bamboo", "tiki",
              # (the desert's ruins)
              "ruincolumn", "ruinbroken", "ruinfallen", "ruinwall", "ruinpillar",
              "ruinlintel", "obelisk", "ruinsteps", "ruinblock",
              # (the glowing mushroom forest)
              "glowgiant", "glowtall", "glowshroom", "glowcluster",
              # (the small things on the ground, ground_details.py)
              "pebbles", "deadwood", "log", "bones",
              # (the rivers' falls and rapids, waterfalls.py)
              "waterfall", "foam",
              # (the bridges, bridges.py)
              *BRIDGE_TYPES,
              # (the desert's oases, statues and camps, desert_sites.py)
              "caravanserai", "colossus", "colossushead", "tent",
              # (the farms' yards, farms.py)
              "haystack", "livestock", "croprow",
              # (the coast's lighthouses, fishing villages and wrecks, coast_sites.py)
              "lighthouse", "fishhut", "pier", "wreck",
              # (the alien ship crashed in its crater, its debris, alien_crash.py)
              "alienship", "aliendebris",
              # (the red canyon, desert_biomes.py)
              "stonearch", "hoodoo",
              # (the wildlife, moved in the shader: fauna.py)
              "birds", "butterflies", "fish", "crabs",
              # (Cratère's cover, circuits.py)
              "crate", "barrel",
              # (the mountain's chalets and refuges, its cable car, mountain_sites.py)
              "chalet", "cablestation", "cablepylon",
              # (Patinoire Glacier's igloo and snowmen, circuits.py)
              "igloo", "snowman",
              # (the village's and the hamlet's gardens, gardens.py)
              "hedge", "gardenprop",
              # (the mountain roads' walls and avalanche galleries, mountain_roads.py)
              "parapet", "gallery",
              # (the crystal waste's crystals and petrified trunks, crystal_waste.py)
              "crystal", "petrified",
              # (the city's street furniture, city_streets.py)
              "streetprop", "trafficlight", "busstop",
              # (the indoor races' buildings at their sites, race_buildings.py)
              "factory", "toxiclab", "launchbase", "galapalace",
              # (Dojo Sakura's halls, pagoda and torii; its walls, stone lanterns and
              # bamboo fences: variants, circuits.py)
              "dojohall", "dojowall",
              # (the banks' reeds and water lilies, banks.py)
              "reeds", "lilypads",
              # (the glowing swamp's trees, glowing reeds and wisps, swamp_glow.py)
              "swamptree", "glowreed", "wisps",
              # (Lava Works' forges, crucibles and rails with their wagons, forge_valley.py)
              "forge", "crucible", "minecart",
              # (Dédale Ninja's watchtowers; its training dummies, shuriken targets and
              # footbridge: variants, ninja_village.py)
              "watchtower", "ninjaprop",
              # (the woods' variety: birch clumps, autumn trees, dead trees, mossy
              # fallen trunks and stumps: variants, woodland.py)
              "woodland",
              # (the mist at the falls' foot, translucent: waterfalls.py)
              "mist",
              # (the countryside's water mills, their wheel turning; the ruined castle
              # on its hill: its walls, keep and fallen blocks, variants:
              # landmarks_country.py)
              "watermill", "castle",
              # (Forêt Potage's great soup pot, giant carrots, broccoli trees and heaps
              # of chopped vegetables: variants, soup_forest.py)
              "soupprop",
              # (Valhalla's great hall and its beached longship; its runestones,
              # braziers, shield racks, palisade and its gate, spectral trees: variants,
              # valhalla_hall.py)
              "longhall", "nordprop",
              # (Frost Peak's observatory and weather mast; its snowdrifts, snow poles,
              # lanterns, pennant lines and instrument shelters: variants, frost_pass.py)
              "frostpeak", "frostprop",
              # (Neon Harbour's gantry cranes, container ship and warehouses; its
              # container stacks, bollards, floodlights, nets, buoys, tugs and quay's
              # sections: variants, neon_harbour.py)
              "portcrane", "portprop",
              # (Circuit Tina's grandstand, timing tower, pit building and start gantry;
              # its practice ring's track sections, tyre walls, chequered flags,
              # floodlight masts, billboards and podium: variants, tina_ring.py)
              "tinastand", "tinaprop",
              # (Toit Néon's tower, its rooftop arena on top, and its lower blocks; its
              # neon signs, parked cars, barriers, AC units and neon lamp posts:
              # variants, neon_rooftop.py)
              "rooftower", "roofprop",
              # (Station orbitale's launch pad and its rocket, control centre, tanks,
              # bunker and beacons: variants; its dish antennas turning: orbital_base.py)
              "orbitpad", "orbitdish",
              # (Visite Urbaine's clock tower, fountain, bandstand, tour bus and squares'
              # paving; its café tables, strings of lights and information boards:
              # variants, urban_tour.py)
              "tourplace", "tourprop",
              # (the crossroads' signposts: their post, their arrows (variants, the
              # site's name: hub-props.ts), signposts.py)
              "signpost",
              # (the tunnel under Frost Peak's pass: its portals, its tube's sections
              # (stood on its floor, not the ground: island.ts), tunnels.py)
              "tunnel", "tunnelsection",
              # (the half tunnels cut in the cliffs over the mountain roads: their
              # vault's segments, lamps, pillars and heads, variants: mountain_roads.py)
              "cliffgallery",
              # (the gala's French garden round its palace: statues, clipped yews,
              # orange trees in their planters, lantern posts, round pools and urns:
              # variants, gala_gardens.py)
              "galaprop",
              # (the culverts' stone heads where a stream passes under a road or a
              # trail: streams.py)
              "culvert",
              # (Neon Harbour's chain-link fence with barbed wire round its circuit,
              # its sections: harbour_fence.py)
              "harbourfence",
              # (Toit Néon's car park building: its façades' sections and corners'
              # pillars round its raised deck, circuits.py ROOF_SHELL; its stairwell,
              # water tower and radio masts on the deck: variants, circuits.py
              # VARIANT_TYPES)
              "roofshell", "roofgear",
              # (the granite blocks of the breakwater at the foot of the city's quays
              # facing the open sea: promenade.py)
              "breakwater",
              # (Frost Peak's run laid with its relief: its tunnels' vault sections and
              # portals, its safety nets, its chairlift's spans (leaning with the road
              # or the cables); its banners and finish banner: variants, frost_run.py)
              "frostvault", "frostrun",
              # (Dédale Ninja's castle laid with its relief: its floors' faces and
              # their roofs, its stone base, its parapets, its covered galleries'
              # sections (leaning with the road), lanterns and portals; its keep, its
              # gates and its banners: variants, ninja_castle.py)
              "castlewall", "castlekeep",
              # (Toit Néon's immense tower under its raised deck: its body (a landmark)
              # and its main door at its foot, taking the kart up onto the deck:
              # variants, circuits.py ROOF_SPIRE)
              "roofspire",
              # (Neon Harbour's circuit pieces, its race's own models: its containers
              # the road goes through, its bridge, its exit gantry and booths, its
              # roundabout's anchor: variants, circuits.py HARBOUR_KIT)
              "harbourkit", "harbourtunnel",
              # (Neon Harbour's stacks of containers in its race's own textures (its
              # facades, variants by paint), its gantry cranes over its rails and its
              # container ship at the scale of a real one: circuits.py HARBOUR_KIT)
              "harbourbox", "harbourcrane", "harbourship",
              # (the desert's dinosaur egg in its nest on its little island of grass,
              # dino_egg.py)
              "dinoegg",
              # (the dragon's skeleton in the rock waste, the kart through its rib cage,
              # dragon_bones.py)
              "dragonbone",
              # (Skjaldvik, the Viking village in the taiga by the forest's lake: its
              # longhouses, great hall, drakkar, pier and gate; its palisade and small
              # pieces: variants, viking_village.py)
              "vikingvillage", "vikingprop",
              # (the tremplins over the deep rivers: take-off and landing ramps,
              # river_jumps.py)
              "jumpramp", "landramp",
              # (Forêt Potage's circuit's own pieces: leek lamps, leeks, cabbages,
              # pumpkins, low log walls, gourd lanterns: variants, potage_lights.py)
              "potageprop",
              # (Valhalla's crater's own pieces: low walls of rune blocks, braziers
              # burning green, dragon posts, banners, dead trees white with frost,
              # spirits: variants, valhalla_decor.py; its wooden bridges' spans,
              # valhalla_detour.py)
              "valhallaprop",
              # (its mist lying on its ground and its lake: translucent sheets, as a
              # fall's mist; valhalla_decor.py)
              "helmist",
              # (the animals in their biomes, moved in the shader: wildlife.py)
              "squirrel", "monkey", "crocodile", "scorpion", "reindeer", "fox", "owl",
              "frog", "flamingo", "turtle", "lizard", "ibex", "hare", "parrot", "bat",
              "penguin",
              # (a jump of its own: the gangway that was on the alien ship, at the
              # crash crater's entrance; platforms.py LAUNCH_RAMPS)
              "launchramp",
              # (a high fall's veil, one jet: waterfalls.py lay_fall)
              "plungefall",
              # (Gorge rouage's machinery: its paddle wheels, propellers, tower, gear
              # block and stands; its pipes, lanterns, paddock's tents, stores and
              # pennants: variants, gorge_works.py; its enriched decor's gears,
              # stacks, engines, gantries, pipes, boilers, valves and vents: their
              # variants too, gorge_machines.py)
              "gorgeworks", "gorgeprop",
              # (its steam: puffs rising from its stacks, vents and valves,
              # translucent, moved in the shader; gorge_machines.py)
              "gorgesteam",
              # (its places' pieces: tower-houses, cottages, footbridges, gardens,
              # the lookout, the spring-house, the ruined foundry, rusty wagons and
              # scrap, lanterns, railings: variants, gorge_places.py)
              "gorgehouse",
              # (its animals, moved in the shader: gorge_places.py)
              "marmot", "dipper", "falcon",
              # (its copper mine's pieces: galleries, junctions, rooms, the mouth,
              # wagons, tools: variants, standing on its galleries' floor;
              # gorge_mine.py)
              "gorgemine",
              # (the Mars of the south-west's wasteland: its domes, tubes, greenhouses,
              # giant dish, sunken rover, landing module, rocket, pads, solar panels,
              # meteorite and light masts: variants, mars_base.py)
              "marsbase",
              # (its creatures, moved in the shader: mars_base.py)
              "marsbot", "jerboa",
              # (the north mountain's places' pieces: the hermitage and its belfry,
              # prayer flags, the watchtower, the mine's mouth, a shed, wagons, the
              # shepherd's hut, dry-stone walls, cairns, lanterns: variants,
              # alpine_north.py)
              "alpinesite",
              # (its animals, moved in the shader: alpine_north.py)
              "yak", "wolf", "eagle",
              # (the north-west heights' places' pieces: the fox shrine, its
              # fountain, foxes and wishes' rack, the hot springs' pools and
              # bathhouse, the sawmill, log piles, the woodcutter's stump, the
              # semaphore: variants, highlands_west.py)
              "highsite",
              # (its hot springs' snow macaques, moved in the shader)
              "macaque",
              # (the open lands' places' pieces: the roadside diner, its pumps, neon
              # sign and water tower, the planted cars, the guinguette's pavilion,
              # strings of bulbs, tables and rowboat, the apiary's hives and honey
              # hut, the volcano observatory and its mast: variants, open_lands.py)
              "opensite",
              # (the guinguette lake's ducks, moved in the shader: open_lands.py)
              "duck",
              # (the vegetable gardens' own pieces by the farms and the houses: tomato
              # stakes, pumpkins, a scarecrow: variants, farms.py POTAGER, gardens.py)
              "potager",
              # (the poorest biomes' animals, moved in the shader: the city's
              # pigeons, the forge valley's fire salamanders, the mushroom forest's
              # giant snails; biome_fauna.py)
              "pigeon", "salamander", "snail",
              # (the mushroom forest's walking treants, moved in the shader: treant.py)
              "treant",
              # (Tharsis' dust devils wandering round their loops, translucent,
              # moved in the shader: mars_relief.py)
              "dustdevil",
              # (the pirates' hideout on the north-east coast: their ship moored in
              # its canal, the cave's and the landing's pieces: pirate_cove.py)
              "pirateship", "pirateprop",
              # (Lava Works' factory in the volcano's crater, its models to be laid:
              # its tall stack, twin stacks, blast furnace, gantry crane, great gear
              # turning against the wall and ladle's portal; its pipe runs and
              # catwalks, lit workshop, welding robot, foreman robot and worker:
              # variants, one mesh each (hub-props.ts LAVA_WORKS, LAVA_PROP); its
              # lava falls down the crater's wall. Their smoke and sparks: gorgesteam
              # 2048, 4096, 8192, 16384)
              "lavaworks", "lavaprop", "lavafall",
              # (the talking characters: Vieux Brumaire, the old villager of the sakura
              # hills' hidden village, npcs.py)
              "villager",
              # (the hint steles by the roads, their glyph glowing in azure: a rare
              # animal's poem, hint_steles.py)
              "hintstele",
              # (Wukong's bamboo grove round his clearing: giant bamboo, his perches,
              # the ruined shrine, its rubble, young shoots: variants, bamboo_grove.py)
              "bamboogrove",
              # (the bamboo grove's red pandas and cranes, bamboo_biome.py)
              "redpanda", "crane",
              # (the tundra's dwarf birches, cotton grass, lichen boulders, caribou
              # antlers and the warden's tent: variants; its musk oxen and
              # ptarmigans, tundra_biome.py)
              "tundraprop", "muskox", "ptarmigan",
              # (the basalt coast's organ pipes, column stumps and paving, sea thrift,
              # lichen boulders, drying nets: variants; its puffins and seals,
              # basalt_biome.py)
              "basaltprop", "puffin", "seal",
              # (the sandstone pillars' needles, towers and stumps, arch and claws,
              # Huangshan pines, boulders, fences: variants; its golden monkeys and
              # gorals, sandstone_biome.py)
              "sandstoneprop", "goldmonkey", "goral",
              # (l'usine de robots : les murs, la porte, les colonnes, les travées du
              # toit, les ponts roulants, le portique de scan, la chaîne de montage :
              # variantes, robot_factory.py)
              "usineprop",
              # (la Soirée de Gala : les murs, les portes, les pavillons, les toits, la
              # verrière, les lustres, les tables, les garde-corps, l'escalier, les
              # gloriettes, la colonnade, les guirlandes, les bassins, les danseurs,
              # les serveurs : variantes, gala_palace.py)
              "palaisprop",
              # (la Forêt des Champignons : les troncs creux, le tremplin et les grands
              # chapeaux, l'arche de branches, les racines, le pont, les lanternes, les
              # champignons-étagères, les arbres géants, la cascade, les lucioles, les
              # souches : variantes, mushroom_forest.py)
              "champiprop",
              # (le Labo Toxique : les murs du bunker, son plafond, son entrée, les
              # cuves, la cage d'ascenseur, le portique laser, les machines, les
              # panneaux, les bouches de vapeur : variantes, toxic_lab.py)
              "laboprop",
              # (la Mine de cristaux : les dalles du plafond de la caverne, le portique,
              # l'arche, les grues, les lanternes, les stalagmites, le cadre de la
              # bouche : variantes, crystal_mine.py)
              "mineprop",
              # (Retro City : les tours, la grille du parc, les plots, les barrières,
              # le métro, les enseignes, les taxis : variantes, retro_city.py)
              "villeprop",
              # (la Visite Urbaine : les façades haussmanniennes, les platanes, le
              # mobilier, la galerie, le restaurant : variantes, visite_urbaine.py)
              "parisprop",
              # (la ville vivante : les commerces, les immeubles et les voitures garées,
              # les lieux : variantes, city_life.py)
              "shopprop", "homeprop", "cityprop",
              # (les luminaires des routes : lanterne, lanterne de papier, torche, balise
              # à neige, lampe de chantier : variantes, road_lights.py)
              "roadlight",
              # (les bords de piste de nuit de Neon Harbour et de Frost Peak ; les
              # faisceaux des phares : night_marks.py)
              "raceedge", "lightbeam",
              # (les balustrades de la Patinoire Glacier, circuits.py)
              "rinkboard",
              # (le sous-bois de la jungle : grandes feuilles, héliconias, fourrés, rochers
              # moussus : variantes, jungle_floor.py)
              "undergrowth",
              # (le bois rongé du Grand Barrage des castors : souches en crayon, tas de
              # rondins, branches, copeaux : variantes, beaver_dam.py)
              "beaverwood",
              # (la Plage du Château de sable : parasols, planches de surf, coquillages, châteaux
              # ratés, bois flotté, étoiles de mer : variantes, sand_castle.py)
              "beachprop"]
# The props standing out on the horizon, exported once for the whole island
# (landmarks.json: the engine draws them beyond the props' range, hub-landmarks.ts)
LANDMARK_TYPES = ["lightbeam", "colossus", "colossushead", "lighthouse", "alienship",
                  "cablestation",
                  "cablepylon", "windmill", "caravanserai", "temple", "bridgedeck",
                  "bridgestone", "obelisk", "chalet", "tower", "tower2", "stonearch",
                  "rockarch", "factory", "toxiclab", "launchbase", "galapalace",
                  "forge", "castle", "soupprop",
                  "longhall", "frostpeak", "portcrane", "tinastand",
                  "rooftower", "orbitpad", "tourplace",
                  # (Dédale Ninja's keep on the top of its castle, LANDMARK_VARIANTS)
                  "castlekeep",
                  # (Toit Néon's tower's body, LANDMARK_VARIANTS)
                  "roofspire",
                  # (Neon Harbour's bridge over its channel, as the island's bridges'
                  # spans, LANDMARK_VARIANTS)
                  "harbourkit",
                  # (Neon Harbour's gantry cranes and its container ship, towering over
                  # its quay)
                  "harbourcrane", "harbourship",
                  # (the tunnel's portals and tube: seen in its mouths from afar as long
                  # as the ground round them is drawn, not the mountain's inside; on
                  # its floor, the tube with no biome, as the props)
                  "tunnel", "tunnelsection",
                  # (the dragon's skeleton: its skull, rib cage, spine, pelvis and
                  # wings, LANDMARK_VARIANTS)
                  "dragonbone",
                  # (the high falls' veils: Gorge rouage's, seen from the desert)
                  "plungefall",
                  # (the sandstone pillars' needles, towers, claws and arch, seen from
                  # the desert and the sea, LANDMARK_VARIANTS: sandstone_biome.py)
                  "sandstoneprop",
                  # (Gorge rouage's great wheels, propellers, tower and gear block:
                  # the canyon read from its rims and from the desert,
                  # LANDMARK_VARIANTS; its great gears on the cliffs and its stacks,
                  # gorge_machines.py; its airship, gorge_sky.py)
                  "gorgeworks",
                  # (its stacks' plumes, over them)
                  "gorgesteam",
                  # (the Mars base's giant dish, its rocket, its command dome and
                  # its radio tower, LANDMARK_VARIANTS)
                  "marsbase",
                  # (the north mountain's hermitage and its belfry, its watchtower,
                  # LANDMARK_VARIANTS)
                  "alpinesite",
                  # (Lava Works' stacks, blast furnace and gantry crane over the
                  # crater's rim, LANDMARK_VARIANTS)
                  "lavaworks",
                  # (la halle de l'usine de robots : ses murs, sa porte et son toit,
                  # LANDMARK_VARIANTS ; robot_factory.py)
                  "usineprop",
                  # (le palais de la Soirée de Gala : ses murs, ses portes, ses
                  # pavillons, ses toits, sa verrière ; gala_palace.py)
                  "palaisprop",
                  # (le bunker du Labo Toxique : ses murs, son plafond, son entrée,
                  # LANDMARK_VARIANTS ; toxic_lab.py)
                  "laboprop",
                  # (la butte de la Mine de cristaux : les dalles de son plafond, vues
                  # du désert ; crystal_mine.py)
                  "mineprop",
                  # (les tours de Retro City, les façades et les toits de la Visite
                  # Urbaine, LANDMARK_VARIANTS)
                  "villeprop", "parisprop"]
# (of those drawn in variants, the ones of which only some variants stand out: those
# variants' bits (of their hue), the others left to the props' range)
LANDMARK_VARIANTS = {"orbitpad": 1, "tourplace": 1, "soupprop": 1, "castlekeep": 1,
                     "roofspire": 1, "harbourkit": 16,
                     "dragonbone": 1 | 2 | 4 | 8 | 64,
                     # (not its stands: gorge_works.py WHEEL, PROPELLER, TOWER, GEARS;
                     # gorge_machines.py CLIFF, STACK; gorge_sky.py AIRSHIP)
                     "gorgeworks": 1 | 2 | 4 | 8 | 64 | 1024 | 8192,
                     # (the stacks' plumes: gorge_machines.py S_STACK; Lava
                     # Works' smoke from its stacks and its blast furnace)
                     "gorgesteam": 1 | 2048 | 4096 | 8192,
                     # (Lava Works' tall stack, twin stacks, blast furnace and
                     # gantry crane: hub-props.ts LAVA_WORKS)
                     "lavaworks": 1 | 2 | 4 | 8,
                     # (mars_base.py DISH, ROCKET, HUB, TOWER)
                     "marsbase": 8 | 64 | 2048 | 4096,
                     # (alpine_north.py HERMITAGE, BELFRY, WATCHTOWER)
                     "alpinesite": 1 | 2 | 8,
                     # (sandstone_biome.py NEEDLE, TOWER, ARCH, CLAW)
                     "sandstoneprop": 1 | 2 | 8 | 16,
                     # (robot_factory.py : les murs, la porte, le toit, ses pignons ;
                     # hub-props.ts USINE)
                     "usineprop": 1 | 2 | 8 | 128,
                     # (gala_palace.py : les murs, les portes, les pavillons, les toits,
                     # la verrière ; hub-props.ts PALAIS)
                     "palaisprop": 1 | 2 | 4 | 8 | 16,
                     # (toxic_lab.py : les murs, le plafond, l'entrée ; hub-props.ts
                     # LABO)
                     "laboprop": 1 | 2 | 4,
                     # (crystal_mine.py : la montagne au-dessus, le portique ;
                     # hub-props.ts MINE)
                     "mineprop": 1 | 4,
                     # (retro_city.py : les cinq sortes de tours ; hub-props.ts VILLE)
                     "villeprop": 1 | 2 | 4 | 8 | 16,
                     # (visite_urbaine.py : les façades, les rotondes, la verrière, les
                     # portails, le toit du restaurant, les îlots ; hub-props.ts PARIS)
                     "parisprop": 1 | 2 | 4 | 8 | 1024 | 2048 | 16384 | 2097152}
# The buildings' footprints: half width (model x), half depth (model y), model units
# (as the engine's SOLID_PROPS); a model's front faces its +y
FOOTPRINTS = {"tower": (22, 22), "tower2": (20, 20), "block": (26, 18),
              "block2": (24, 16), "shop": (20, 14), "warehouse": (32, 22),
              "house": (15, 12), "house2": (15, 12), "cottage": (12, 10),
              "barn": (18, 13), "stall": (8, 5), "well": (5, 5), "windmill": (9, 9)}
HUB_PROP_SCALE = 1.5
# The shore map: a pixel every SHORE_STRIDE points, SHORE_SCALE values per cell
SHORE_STRIDE = 2
#: The shore map's green per shallows' level (0: deep .. 3: the shore's edge)
SHORE_WADE = (0, 150, 205, 255)
#: A pixel of the green with no wadeable point of its own: this share of the
#: shallowest one beside it
SHORE_NEAR = 0.6
#: The shallows on the minimap (minimap.png): the fords seen from the map
SHALLOW_COLOR = (128, 204, 216)
SHORE_SCALE = 4
SHORE_BLUR = 1.2  # cells: the shore field's blur (the waterline's smoothness)  # the engine draws the props this much bigger
CITY_LOT = 150  # px between two city lots' centres
CITY_BUILDINGS = ("tower", "tower2", "block", "block2", "shop", "warehouse", "house2")
CITY_ROAD_CLEAR = 72  # px from a road's centreline to a building (the lampposts)
VILLAGE_RINGS = (460, 660)  # px: the houses around the village square
VILLAGE_SQUARE = 390  # px: the square's edge (its stalls and well within)
HAMLET = (700, 2400, 175)  # px along the roads leaving the village: from, to, step
FARMS = 9
# The ground's decals (hub-decals.ts, packed into atlas pages by decal_atlas.py: 32 at
# most, MAX_DECALS there): the circuits', the fields' (a group of farms each, the
# biggest groups first), the village's paths, the city's streets
FIELD_DECALS = 2
GARDEN_DECALS = 1
STREET_DECALS = 1
# The dunes: the wind's direction (degrees, map: 0 east, 90 south) they face, their
# spacing (cells), their highest (height units: 900 px each), the crest's place along
# a dune (0..1: the windward slope's share, the rest is the slip face)
DUNE_WIND = 20
DUNE_LENGTH = 44
DUNE_HEIGHT = 0.055
DUNE_CREST = 0.8
# The ripples riding on them, a little roughness (height units)
DUNE_RIPPLE = 0.0035
DUNE_ROUGH = 0.0015
# Small plants: biome -> [(type, grid spacing px, keep probability)] (the grass is
# grown by the engine around the kart, moving with the wind: only flowers here)
GROUND_COVER = {
    "meadow": [("flowers", 84, 0.3)],
    "sakura": [("flowers", 76, 0.45)],
    "forest": [("flowers", 120, 0.15)],
}
# biome: (grid spacing px, keep probability, [(type, weight, (min scale, max scale))])
PROP_RULES = {
    "forest": (90, 0.85, [("oak", 4, (85, 130)), ("birch", 2, (85, 125)),
                          ("pine", 2, (85, 130)), ("bush", 2, (70, 120))]),
    "taiga": (85, 0.85, [("pine", 7, (85, 140)), ("birch", 1, (85, 120)),
                         ("bush", 1, (70, 110)), ("rock", 0.5, (60, 120))]),
    "jungle": (80, 0.9, [("jungletree", 6, (85, 140)), ("palm", 1, (85, 125)),
                         ("bush", 3, (80, 140))]),
    "meadow": (110, None, [("oak", 3, (85, 130)), ("bush", 4, (70, 120)),
                           ("birch", 1, (85, 120)), ("rock", 0.5, (50, 100))]),
    "sakura": (110, 0.6, [("sakura", 6, (85, 130)), ("bush", 2, (70, 110)),
                          ("rock", 0.5, (50, 100))]),
    "desert": (260, 0.45, [("cactus", 5, (70, 130)), ("rock", 2, (60, 130)),
                           ("deadtree", 0.5, (80, 120)), ("boulder", 0.5, (70, 120))]),
    "snow": (240, 0.4, [("snowpine", 3, (80, 130)), ("boulder", 2, (70, 140))]),
    "rock": (220, 0.45, [("boulder", 4, (70, 150)), ("rock", 3, (60, 130)),
                         ("pine", 1, (75, 110))]),
    "beach": (180, 0.5, [("palm", 5, (85, 130)), ("rock", 1, (50, 100))]),
    "swamp": (110, 0.7, [("reed", 5, (70, 130)), ("deadtree", 2, (80, 125)),
                         ("bush", 1, (70, 110))]),
    "volcano": (240, 0.35, [("rock", 3, (60, 140)), ("deadtree", 1, (80, 120)),
                            ("boulder", 1, (70, 140))]),
    "wasteland": (200, 0.35, [("deadtree", 2, (80, 120)), ("rock", 2, (60, 120)),
                              ("bush", 2, (60, 100)), ("boulder", 1, (70, 120))]),
}
SITE_CLEAR = 320  # px without props around a site
ROAD_CLEAR = 40  # px without props from a road's centerline
LAMP_STEP, LAMP_OFFSET = 160, 48  # px along / beside the city roads
WATER_MIN_POINTS = 6  # smaller bits of pond or river are dropped (land)
# The banks: the land beside the water (px above its surface, at least / at most more
# on the first ring), how fast it may rise beyond (px per cell), up to how far (cells)
BANK_LIP = 2.5
BANK_LIP_MAX = 4.0
BANK_SLOPE = 10.0
BANK_REACH = 4
MUSHROOM_RADIUS = 2600  # px around the Forêt Potage
PALM_SHORE = 10  # cells from the sea for the beach palms


def export_color(rgb):
    """The biome colours, a touch brighter: they are flat-shaded in 3D"""
    return [int(min(255, c * 1.06 + 8)) for c in rgb]


def sample(arr, x, y, order=1):
    """arr at cell coordinates (x, y) (arrays), bilinear by default"""
    return ndimage.map_coordinates(arr, [np.asarray(y), np.asarray(x)], order=order,
                                   mode="nearest")


def resample_px(points, step_px=64):
    """A polyline (fractions of the box) as int map px, a point every ~step_px"""
    pts = np.array([cell(p) for p in points]) * CELL
    seg = np.hypot(*np.diff(pts, axis=0).T)
    s = np.concatenate([[0], np.cumsum(seg)])
    n = max(2, int(round(s[-1] / step_px)) + 1)
    t = np.linspace(0, s[-1], n)
    xs, ys = np.interp(t, s, pts[:, 0]), np.interp(t, s, pts[:, 1])
    return [[int(round(x)), int(round(y))] for x, y in zip(xs, ys)]


def finalize(data):
    """The runtime heights (px: water surfaces on water, decks on bridges) and the
    flags (water / road / bridge / lava bits; the biome: its own array) of every grid
    point"""
    names = data["names"]
    biome = data["biome"].copy()
    land = data["land"]
    h = data["height"].copy()

    # --- Water surfaces (fractions of HEIGHT_MAX)
    sea = ~land
    lakes = data["lakes"] & ~sea & ~np.isnan(data["lake_level"])
    ponds = data["ponds"] & data["lakes"] & ~sea & ~lakes
    rivers = data["rivers"] & ~sea & ~lakes & ~ponds
    # (no specks nor 1-point slivers of water: they only make spikes of water)
    for m in (ponds, rivers):
        keep = ndimage.binary_opening(m) if m is ponds else m
        lab, n = ndimage.label(keep)
        sizes = np.bincount(lab.ravel())
        keep &= (sizes >= WATER_MIN_POINTS)[lab] & (lab > 0)
        m &= keep
    surface = np.full((H, W), np.nan)
    surface[sea] = 0.0
    surface[lakes] = data["lake_level"][lakes]
    rl = data["river_level"]
    rivers &= ~np.isnan(rl)
    surface[rivers] = np.maximum(rl[rivers], 0.0)
    lab, n = ndimage.label(ponds)
    for k, sl in enumerate(ndimage.find_objects(lab), start=1):
        sl = tuple(slice(max(0, a.start - 3), a.stop + 3) for a in sl)
        comp = lab[sl] == k
        ring = ndimage.binary_dilation(comp, iterations=2) & ~comp & ~sea[sl]
        level = np.percentile(h[sl][ring], 25) if ring.any() else h[sl][comp].mean()
        surface[sl][comp] = level - 0.002
    # A lake crossed by (or feeding) a river: at the river's highest surface beside
    # it, so the water never steps up from the lake into the river
    lab, n = ndimage.label(lakes)
    for k, sl in enumerate(ndimage.find_objects(lab), start=1):
        sl = tuple(slice(max(0, a.start - 2), a.stop + 2) for a in sl)
        comp = lab[sl] == k
        ring = ndimage.binary_dilation(comp, iterations=2) & rivers[sl]
        if ring.any():
            surface[sl][comp] = np.minimum(surface[sl][comp], surface[sl][ring].max())
    water = ~np.isnan(surface)

    # --- Land: no isolated spike or pit outside the mountains
    med = ndimage.median_filter(h, size=3)
    all_land = ndimage.minimum_filter(~water, size=3)
    calm = all_land & (h < 0.3) & (biome != names.index("volcano"))
    h = np.where(calm, med, h)

    # --- The lava: the crater's pools, level at their surface (volcano_crater.py)
    lava = data["lava"].copy()
    level = CRATER_LAVA_H / HEIGHT_MAX
    h[lava] = level

    # --- Roads: a smooth profile along each road, decks over the water
    wet_near = ndimage.binary_dilation(water, iterations=2)
    s_near = ndimage.grey_dilation(np.where(water, surface, -1.0), size=5)
    clear = BRIDGE_CLEARANCE / HEIGHT_MAX
    all_pts, all_prof, all_wet = [], [], []
    grade = ROAD_GRADE * CELL / HEIGHT_MAX  # height fraction per cell
    site_cells = np.array([cell((x, y)) for _, _, x, y in SITES] +
                          [cell(p) for p in FORMER_SITES.values()])
    max_cut = 0.0
    crossings = []  # (first, last sample over the water, the road's index)
    offset = 0
    # (the late roads laid after the props: lay_late_roads)
    for road_k, pts in enumerate(data["roads"][:len(data["roads"]) - LATE_ROADS]):
        path, _, _ = densify(pts, step=0.5)
        step = np.concatenate([[0], np.hypot(*np.diff(path, axis=0).T)])
        prof = sample(h, path[:, 0], path[:, 1])
        wet = sample(wet_near.astype(float), path[:, 0], path[:, 1], order=0) > 0.5
        req = sample(s_near, path[:, 0], path[:, 1], order=0) + clear
        over = sample(water.astype(float), path[:, 0], path[:, 1], order=0) > 0.5
        # land: smoothed (wet samples take the nearest land value first)
        if wet.any() and (~wet).any():
            k = np.arange(len(prof))
            prof = np.where(wet, np.interp(k, k[~wet], prof[~wet]), prof)
        prof = ndimage.gaussian_filter1d(prof, 10, mode="nearest")
        # never steeper than ROAD_GRADE: cut down through the passes (lower
        # envelope), raised only to meet the sites' plateaus (cones from them)
        terrain = prof.copy()
        env = prof.copy()
        for order in (range(1, len(env)), range(len(env) - 2, -1, -1)):
            for i in order:
                j = i - 1 if order.step > 0 else i + 1
                env[i] = min(env[i], env[j] + grade * step[max(i, j)])
        near_site = np.min(np.hypot(path[:, None, 0] - site_cells[:, 0],
                                    path[:, None, 1] - site_cells[:, 1]), axis=1) < 12
        cone = np.where(near_site, prof, -np.inf)
        for order in (range(1, len(cone)), range(len(cone) - 2, -1, -1)):
            for i in order:
                j = i - 1 if order.step > 0 else i + 1
                cone[i] = max(cone[i], cone[j] - grade * step[max(i, j)])
        prof = np.maximum(env, cone)
        max_cut = max(max_cut, (terrain - prof).max(), (prof - terrain).max())
        # bridges: a deck from bank to bank, lifted by a hump over the water
        lab1, nspans = ndimage.label(wet)
        ramp = 24  # samples (12 cells) of ramp on each bank
        arc = np.cumsum(step) * CELL
        decks = np.full(len(prof), np.nan)
        fixed = np.zeros(len(prof), bool)
        for span in range(1, nspans + 1):
            ids = np.nonzero(lab1 == span)[0]
            a, b = max(0, ids[0] - ramp), min(len(prof) - 1, ids[-1] + ramp)
            # (the road's centerline over the water: a real bridge, its deck level
            # from bank to bank and beyond its abutments, its ramps easing into it,
            # bridges.py; held through the smoothing below)
            if over[ids[0]:ids[-1] + 1].any():
                w = ids[0] + np.nonzero(over[ids[0]:ids[-1] + 1])[0]
                crossings.append((offset + w[0], offset + w[-1], road_k))
                held = fixed.copy()
                prof, level = level_deck(prof, req, arc, w[0], w[-1],
                                         ROAD_GRADE / HEIGHT_MAX, fixed)
                decks[fixed & ~held] = level
                continue
            if fixed[a:b + 1].any():
                continue
            t = np.linspace(0, 1, b - a + 1)
            lin = prof[a] + (prof[b] - prof[a]) * t
            bump = np.sin(np.pi * t) ** 0.7
            # (a span reaching the road's end: the deck flat on that side, never a
            # division by its zero hump)
            if ids[0] == 0:
                bump = np.where(t < 0.5, 1.0, bump)
            if ids[-1] == len(prof) - 1:
                bump = np.where(t > 0.5, 1.0, bump)
            need = (req[a:b + 1] - lin)[wet[a:b + 1]] / np.maximum(bump[wet[a:b + 1]],
                                                                  1e-3)
            amp = max(0.0, need.max()) if need.size else 0.0
            deck = lin + amp * bump
            prof[a:b + 1] = np.maximum(prof[a:b + 1], deck) if amp > 0 else \
                np.where(wet[a:b + 1], np.maximum(prof[a:b + 1], deck), prof[a:b + 1])
        prof = ndimage.gaussian_filter1d(prof, 2, mode="nearest")
        prof = np.where(wet, np.maximum(prof, req), prof)
        prof = np.where(np.isnan(decks), prof, decks)
        all_pts.append(path)
        all_prof.append(prof)
        all_wet.append(wet)
        offset += len(path)
    path = np.concatenate(all_pts)
    prof = np.concatenate(all_prof)
    mask = np.ones((H, W), dtype=bool)
    idx_img = np.full((H, W), -1, dtype=np.int64)
    xi = np.clip(path[:, 0].round().astype(int), 0, W - 1)
    yi = np.clip(path[:, 1].round().astype(int), 0, H - 1)
    mask[yi, xi] = False
    idx_img[yi, xi] = np.arange(len(path))
    rdist, (iy, ix) = ndimage.distance_transform_edt(mask, return_indices=True)
    # exact distance to the nearest sample (the samples are 0.5 cell apart)
    nearest = idx_img[iy, ix]
    rdist = np.hypot(XX - path[nearest, 0], YY - path[nearest, 1])
    P = prof[nearest]
    road = rdist <= ROAD_HALF
    bridge = road & (water | lava)
    shoulder = ~road & (rdist < 8) & ~water & ~lava
    t = smoothstep(ROAD_HALF, 8, rdist)
    h = np.where(road, P, np.where(shoulder, P + (h - P) * t, h))
    # (the water under a ribbon's edge's facets where the road passes by it, its
    # centerline dry, not crossing it: a causeway's bank, the road 20's over a channel
    # (6 256, 4 288); filled at the road's height, or the edge dives to the water)
    embank = water & ~lava & (rdist <= RIBBON_BAND) & ~np.concatenate(all_wet)[nearest]
    h = np.where(embank, P, h)
    water &= ~embank
    sea &= ~embank
    lakes &= ~embank
    water &= ~bridge
    lava &= ~bridge

    # --- Banks: the land next to the water just above it, then rising gently
    hpx, raised, lowered = shape_banks(np.where(water, surface, h) * HEIGHT_MAX, water,
                                       sea, bridge | lava, road | (rdist <= RIBBON_BAND))
    h = np.where(water, h, hpx / HEIGHT_MAX)
    l_max = ndimage.grey_dilation(np.where(lava, level, -1.0), size=3)
    lbank = ~lava & (l_max > -1) & (h < l_max + 2.5 / HEIGHT_MAX)
    h = np.where(lbank, l_max + 2.5 / HEIGHT_MAX, h)

    # --- Frozen water (the glacier's lake and stream): the snow biome
    frozen = water & ~sea & ((biome == names.index("snow")) | (surface > 0.25))
    biome[frozen] = names.index("snow")
    biome[sea] = names.index("sea")

    out_h = np.where(water, surface, h) * HEIGHT_MAX
    attrs = np.where(water, A_WATER, 0).astype(np.uint8)
    attrs |= np.where(road, A_ROAD, 0).astype(np.uint8)
    attrs |= np.where(bridge, A_BRIDGE, 0).astype(np.uint8)
    attrs |= np.where(lava, A_LAVA, 0).astype(np.uint8)
    return {"h": out_h, "attrs": attrs, "biome": biome, "water": water, "road": road,
            "bridge": bridge, "lava": lava, "frozen": frozen, "sea": sea,
            "road_dist": rdist, "road_x": path[nearest, 0], "road_y": path[nearest, 1],
            "road_i": nearest, "road_p": P * HEIGHT_MAX, "road_path": path,
            "crossings": crossings, "lakes": lakes,
            "raised": raised, "lowered": lowered,
            "max_cut": max_cut * HEIGHT_MAX}


def shape_banks(hpx, water, sea, fixed, no_cut, skip=None):
    """The banks (px heights, water points at their surface): every land point within
    BANK_REACH cells of the water at least BANK_LIP above the nearest surface (the
    highest one next to it on the first ring, diagonals included); and at most
    BANK_LIP_MAX more on the first ring, rising by BANK_SLOPE per cell beyond (the
    sea's coast: the first ring only), so no water facet climbs up a bank. `fixed`
    points never change, `no_cut` ones (roads) are only raised, `skip` ones (the
    buildings' ground) are left alone. Returns the heights and the counts raised,
    lowered."""
    dist, (iy, ix) = ndimage.distance_transform_edt(~water, return_indices=True)
    s_near = hpx[iy, ix]
    s_max = ndimage.grey_dilation(np.where(water, hpx, -1e9), size=3)
    by_sea = sea[iy, ix]
    lip = np.where(by_sea, 1.5, BANK_LIP)
    zone = ~water & ~fixed & (dist <= BANK_REACH)
    if skip is not None:
        zone &= ~skip
    low = np.where(s_max > -1e8, s_max, s_near) + lip
    cap = s_near + lip + BANK_LIP_MAX + BANK_SLOPE * np.maximum(dist - 1.5, 0)
    cut = zone & ~no_cut & (np.where(by_sea, dist <= 1.5, True)) & (hpx > cap)
    # The sea's cliffs: the cut ring follows the coast's cell-sized jags, which left a
    # lone point of cliff standing on the beach (a column) or a lone notch cut into the
    # cliff (a pit). Smoothed: a cliff point with 5 of its 8 neighbours cut (or sea)
    # is cut too; a cut point with 5 of its 8 neighbours uncut cliff and the sea only
    # at a corner (no side) stays with the cliff
    cliff = zone & ~no_cut & by_sea & (hpx > cap)
    k8 = np.ones((3, 3))
    k8[1, 1] = 0
    k4 = np.array([[0, 1, 0], [1, 0, 1], [0, 1, 0]])
    sea_side = ndimage.convolve(sea.astype(np.int32), k4, mode="constant") > 0
    for _ in range(4):
        low_n = ndimage.convolve((cut | sea).astype(np.int32), k8, mode="constant")
        high = cliff & ~cut
        high_n = ndimage.convolve(high.astype(np.int32), k8, mode="constant")
        grow = high & (low_n >= 5)
        pits = cut & cliff & ~sea_side & (high_n >= 5)
        if not (grow.any() or pits.any()):
            break
        cut = (cut | grow) & ~pits
    out = np.where(cut, cap, hpx)
    lift = zone & (out < low)
    out = np.where(lift, low, out)
    return out, int(lift.sum()), int(cut.sum())


def facing(dx, dy):
    """The rotation (degrees) turning a model's front (+y) toward map direction (dx, dy)
    (the engine turns the models about z, the map's y going down)"""
    return math.degrees(math.atan2(-dx, -dy)) % 360


def footprint_cells(x, y, rot, hx, hy, margin=0.0):
    """The cells (j, i arrays) under a footprint at (x, y) px turned by rot degrees,
    half extents hx, hy px (plus a margin, px)"""
    r = math.radians(rot)
    reach = math.hypot(hx, hy) + margin
    i0, i1 = int((x - reach) // CELL), int((x + reach) // CELL) + 1
    j0, j1 = int((y - reach) // CELL), int((y + reach) // CELL) + 1
    ii, jj = np.meshgrid(np.arange(max(0, i0), min(W, i1 + 1)),
                         np.arange(max(0, j0), min(H, j1 + 1)))
    ox = ii * CELL - x
    wy = -(jj * CELL - y)
    lx = math.cos(r) * ox + math.sin(r) * wy
    ly = -math.sin(r) * ox + math.cos(r) * wy
    inside = (np.abs(lx) <= hx + margin) & (np.abs(ly) <= hy + margin)
    return jj[inside], ii[inside]


def place_buildings(data, fin):
    """The city's blocks and the village (its houses, its hamlet, the farms around):
    [type, x, y, scale, rot] per building, the cells they take (with a margin), the
    ground flattened under them (fin["h"] changed). Its own random numbers: the other
    props stay where they were."""
    names = data["names"]
    biome = fin["biome"]
    h = fin["h"]
    rng = np.random.default_rng(SEED + 900)
    taken = np.zeros((H, W), dtype=bool)
    blocked = ndimage.binary_dilation(fin["water"]) | fin["lava"] | fin["road"] | \
        fin["bridge"]
    sites = {sid: np.array(cell((x, y))) * CELL for sid, _, x, y in kept_places()}
    site_pts = np.array(list(sites.values()))
    sea_dist = ndimage.distance_transform_edt(~fin["sea"]) * CELL
    flatten = []  # (cells j, i of the core, of the ring, target height)
    out = []

    def try_place(kind, x, y, rot, scale, allowed, road_clear, max_slope=48):
        hx, hy = (v * HUB_PROP_SCALE * scale / 100 for v in FOOTPRINTS[kind])
        if np.min(np.hypot(site_pts[:, 0] - x, site_pts[:, 1] - y)) < SITE_CLEAR + max(hx, hy):
            return False
        jj, ii = footprint_cells(x, y, rot, hx, hy, CELL)
        if len(jj) == 0 or blocked[jj, ii].any() or taken[jj, ii].any():
            return False
        if not np.isin(biome[jj, ii], allowed).all():
            return False
        if (fin["road_dist"][jj, ii] * CELL < road_clear).any():
            return False
        core = h[jj, ii]
        if core.max() - core.min() > max_slope:
            return False
        out.append([PROP_TYPES.index(kind), int(x), int(y), int(scale), int(rot) % 360])
        tj, ti = footprint_cells(x, y, rot, hx, hy, CELL * 1.5)
        taken[tj, ti] = True
        rj, ri = footprint_cells(x, y, rot, hx, hy, CELL * 3)
        flatten.append((jj, ii, rj, ri, float(np.median(core))))
        return True

    def toward_road(x, y, snap):
        i = min(W - 1, max(0, round(x / CELL)))
        j = min(H - 1, max(0, round(y / CELL)))
        dx = fin["road_x"][j, i] * CELL - x
        dy = fin["road_y"][j, i] * CELL - y
        rot = facing(dx, dy)
        return round(rot / 90) * 90 if snap else rot

    # --- The city: lots on a grid, towers in the centre, shops on the edges,
    # warehouses by the sea, a few small parks
    city = names.index("city")
    cx, cy = sites["city"]
    parks = []
    for gy in np.arange(CITY_LOT / 2, H * CELL, CITY_LOT):
        for gx in np.arange(CITY_LOT / 2, W * CELL, CITY_LOT):
            i, j = int(gx // CELL), int(gy // CELL)
            if biome[j, i] != city or blocked[j, i]:
                continue
            x = gx + rng.uniform(-8, 8)
            y = gy + rng.uniform(-8, 8)
            d = math.hypot(x - cx, y - cy)
            if rng.uniform() < 0.1:
                parks.append((x, y))
                continue
            if sea_dist[j, i] < 600 and rng.uniform() < 0.6:
                kinds, scale = ["warehouse"], rng.uniform(85, 110)
            elif d < 1300:
                kinds, scale = ["tower", "tower", "tower2", "block"], rng.uniform(95, 130)
            elif d < 2600:
                kinds, scale = ["block", "block2", "tower2", "shop"], rng.uniform(90, 115)
            else:
                kinds, scale = ["shop", "block2", "block", "house2"], rng.uniform(88, 110)
            kind = kinds[rng.integers(len(kinds))]
            near = fin["road_dist"][j, i] * CELL < 420
            rot = toward_road(x, y, True) if near else 90 * rng.integers(4)
            if not try_place(kind, x, y, rot, scale, [city], CITY_ROAD_CLEAR):
                # (a smaller one, or a park)
                if not try_place("shop", x, y, rot, 90, [city], CITY_ROAD_CLEAR):
                    parks.append((x, y))

    # --- The village: houses around its square facing it, market stalls, a well
    village_from = len(out)
    vx, vy = sites["village"]
    meadow = names.index("meadow")
    village_biomes = [meadow, names.index("forest"), names.index("beach")]
    houses = ["house", "house", "house2", "house2", "cottage"]
    for k in range(9):
        a = 2 * math.pi * k / 9 + 0.2
        x, y = vx + math.cos(a) * 350, vy + math.sin(a) * 350
        try_place("stall", x, y, facing(vx - x, vy - y), 130, village_biomes, 50)
    for k in range(12):
        a = 2 * math.pi * k / 12 + 0.45
        if try_place("well", vx + math.cos(a) * 345, vy + math.sin(a) * 345, 0, 110,
                     village_biomes, 50):
            break
    for radius in VILLAGE_RINGS:
        n = int(2 * math.pi * radius / 118)
        offset = rng.uniform(0, 2 * math.pi)
        for k in range(n):
            a = offset + 2 * math.pi * k / n
            x, y = vx + math.cos(a) * radius, vy + math.sin(a) * radius
            kind = houses[rng.integers(len(houses))]
            try_place(kind, x, y, facing(vx - x, vy - y), rng.uniform(128, 145),
                      village_biomes, 60)
    # Its hamlet along the roads leaving it
    for pts in data["roads"]:
        px = np.array([cell(p) for p in pts]) * CELL
        ends = [px, px[::-1]]
        for path in ends:
            if math.hypot(path[0, 0] - vx, path[0, 1] - vy) > 64:
                continue
            seg = np.hypot(*np.diff(path, axis=0).T)
            s_along = np.concatenate([[0], np.cumsum(seg)])
            for d in np.arange(HAMLET[0], min(HAMLET[1], s_along[-1]), HAMLET[2]):
                rx_, ry_ = np.interp(d, s_along, path[:, 0]), np.interp(d, s_along, path[:, 1])
                dx = np.interp(d + 8, s_along, path[:, 0]) - np.interp(d - 8, s_along, path[:, 0])
                dy = np.interp(d + 8, s_along, path[:, 1]) - np.interp(d - 8, s_along, path[:, 1])
                norm = math.hypot(dx, dy) or 1
                nx, ny = -dy / norm, dx / norm
                for side in (1, -1):
                    if rng.uniform() > 0.6:
                        continue
                    off = 115 + rng.uniform(0, 20)
                    x, y = rx_ + nx * off * side, ry_ + ny * off * side
                    kind = houses[rng.integers(len(houses))]
                    try_place(kind, x, y, facing(-nx * side, -ny * side),
                              rng.uniform(125, 140), village_biomes, 60)
    village_to = len(out)
    # Farms around: a barn facing a road nearby, a windmill beside it
    placed = 0
    barns = []
    for _ in range(400):
        if placed >= FARMS:
            break
        a = rng.uniform(0, 2 * math.pi)
        dist = rng.uniform(1100, 3400)
        x, y = vx + math.cos(a) * dist, vy + math.sin(a) * dist
        i = min(W - 1, max(0, round(x / CELL)))
        j = min(H - 1, max(0, round(y / CELL)))
        rd = fin["road_dist"][j, i] * CELL
        if biome[j, i] != meadow or not 160 < rd < 520:
            continue
        rot = toward_road(x, y, False)
        if not try_place("barn", x, y, rot, rng.uniform(130, 145), [meadow], 120, 30):
            continue
        placed += 1
        back = math.radians(rot)
        # (behind the barn: away from the road)
        bx, by = math.sin(back) * 150, math.cos(back) * 150
        wind = None
        for side in (1, -1):
            sx, sy = -by * 0.9 * side, bx * 0.9 * side
            if try_place("windmill", x + bx + sx, y + by + sy, rot, 140, [meadow], 100, 30):
                wind = (x + bx + sx, y + by + sy)
                break
        barns.append((x, y, rot, wind))
    # Each made a whole farm: its house, yard, paddock, garden and fields (farms.py: its
    # own random numbers; the fields' decals exported with the circuits')
    farm_props, fin["farm_decals"], fin["farm_taken"], fin["farm_fields"] = place_farms(
        barns, fin, names, taken, blocked, try_place, site_pts, SITE_CLEAR, PROP_TYPES,
        CELL, FIELD_DECALS, SEED + 2006, SEED + 6300)
    # The village's and the hamlet's houses given a garden and a path to the road
    # (gardens.py: its own random numbers; the cells taken marked with the farms')
    homes = [p for p in out[village_from:village_to] if PROP_TYPES[p[0]] in HOUSES]
    garden_props, fin["garden_decals"], garden_taken = place_gardens(
        homes, (vx, vy, VILLAGE_SQUARE), fin, names, taken, blocked, fin["farm_taken"], PROP_TYPES, CELL,
        FOOTPRINTS, HUB_PROP_SCALE, footprint_cells,
        GARDEN_DECALS + FIELD_DECALS - len(fin["farm_decals"]), SEED + 2017, SEED + 6301)
    fin["farm_taken"] |= garden_taken
    out += farm_props + garden_props

    # Flatten the ground under each building (the ring around blending in)
    for jj, ii, rj, ri, target in flatten:
        free = ~(blocked[rj, ri])
        h[rj[free], ri[free]] = h[rj[free], ri[free]] * 0.5 + target * 0.5
        h[jj, ii] = target
    return out, taken, parks


# The desert's ruins: (model half extents for the cells they take, model units)
RUIN_FOOTPRINTS = {"ruincolumn": (4, 4), "ruinbroken": (4, 4), "ruinfallen": (10, 4),
                   "ruinwall": (16, 3), "ruinpillar": (3.5, 3.5), "ruinlintel": (14, 3),
                   "obelisk": (5, 5), "ruinsteps": (17, 13), "ruinblock": (4, 4)}
RUIN_SITES = 16  # ruined sites in the desert
RUIN_APART = 1600  # px between two of them
RUIN_LONE = (700, 0.18)  # lone pieces: grid spacing px, keep probability
RUIN_FLAT = 30  # px: the ground's height range allowed under a site


def place_ruins(fin, names, taken):
    """Ruins here and there in the desert: a few sites (a temple's steps and its
    colonnade, a walled enclosure with its gate, a ring of columns, obelisks), many
    columns broken or fallen, and lone pieces in the sand. [type, x, y, scale, rot]
    each; the cells they take marked in `taken`. Their own random numbers."""
    rng = np.random.default_rng(SEED + 1200)
    biome = fin["biome"]
    h = fin["h"]
    desert = biome == names.index("desert")
    sites = np.array([cell(FORMER_SITES.get(sid, (x, y))) for sid, _, x, y in SITES]) \
        * CELL
    blocked = ndimage.binary_dilation(fin["water"] | fin["lava"] | fin["road"] |
                                      fin["bridge"], iterations=2)
    out = []

    def put(kind, x, y, rot, scale=100, mark=True):
        hx, hy = (v * HUB_PROP_SCALE * scale / 100 for v in RUIN_FOOTPRINTS[kind])
        jj, ii = footprint_cells(x, y, rot, hx, hy, 4)
        if len(jj) == 0 or blocked[jj, ii].any() or not desert[jj, ii].all():
            return False
        if mark and taken[jj, ii].any():
            return False
        taken[jj, ii] = True
        out.append([PROP_TYPES.index(kind), int(x), int(y), int(scale), int(rot) % 360])
        return True

    def column(x, y, rot, broken):
        """A column: standing, broken, or fallen (its drums in the sand)"""
        roll = rng.uniform()
        if roll < broken * 0.5:
            put("ruinfallen", x, y, rot + rng.uniform(-40, 40), int(rng.uniform(90, 110)))
        elif roll < broken:
            put("ruinbroken", x, y, rng.uniform(0, 360), int(rng.uniform(85, 115)))
        else:
            put("ruincolumn", x, y, rng.uniform(-6, 6), int(rng.uniform(95, 110)))

    def frame(cx, cy, theta):
        c, s_ = math.cos(math.radians(theta)), math.sin(math.radians(theta))
        # (local x, y: the site's axes, y up; the map's y down)
        return lambda lx, ly: (cx + c * lx - s_ * ly, cy - (s_ * lx + c * ly))

    def temple(cx, cy, theta):
        at = frame(cx, cy, theta)
        put("ruinsteps", cx, cy, theta, 130)
        for side in (-1, 1):
            for k in range(6):
                x, y = at(side * 62, -100 + k * 40)
                column(x, y, theta, 0.45)
        x, y = at(0, 150)
        put("obelisk", x, y, theta, 110)

    def enclosure(cx, cy, theta):
        at = frame(cx, cy, theta)
        size = 4  # wall sections per side (each ~72 px)
        half = size * 36
        for side in range(4):
            a = theta + side * 90
            fx = frame(cx, cy, a)
            for k in range(size):
                if rng.uniform() < 0.25:
                    continue  # a breach
                if side == 0 and k in (1, 2):
                    continue  # the gate
                x, y = fx(-half + 36 + k * 72, half)
                put("ruinwall", x, y, a + rng.uniform(-4, 4), int(rng.uniform(95, 110)))
        # The gate: two pillars, the lintel (or fallen)
        for gx in (-34, 34):
            x, y = at(gx, half)
            put("ruinpillar", x, y, theta)
        x, y = at(0, half)
        if rng.uniform() < 0.6:
            put("ruinlintel", x, y, theta, mark=False)
        else:
            x, y = at(rng.uniform(-30, 30), half + 40)
            put("ruinfallen", x, y, theta + rng.uniform(-30, 30))
        for _ in range(int(rng.integers(3, 6))):
            x, y = at(rng.uniform(-half + 30, half - 30), rng.uniform(-half + 30, half - 30))
            put(["ruinblock", "ruinfallen", "ruinbroken"][rng.integers(3)], x, y,
                rng.uniform(0, 360), int(rng.uniform(80, 120)))

    def ring(cx, cy, theta):
        n = int(rng.integers(7, 11))
        radius = rng.uniform(90, 130)
        for k in range(n):
            a = math.radians(theta + k * 360 / n)
            x, y = cx + math.cos(a) * radius, cy - math.sin(a) * radius
            column(x, y, theta + k * 360 / n + 90, 0.5)
        put("obelisk", cx, cy, theta, int(rng.uniform(100, 130)))

    def obelisks(cx, cy, theta):
        at = frame(cx, cy, theta)
        for gx in (-50, 50):
            x, y = at(gx, 0)
            if rng.uniform() < 0.7:
                put("obelisk", x, y, theta, int(rng.uniform(100, 125)))
            else:
                put("ruinblock", x, y, rng.uniform(0, 360), 120)
        for _ in range(int(rng.integers(2, 5))):
            x, y = at(rng.uniform(-120, 120), rng.uniform(-120, 120))
            put(["ruinblock", "ruinfallen"][rng.integers(2)], x, y, rng.uniform(0, 360),
                int(rng.uniform(80, 120)))

    # The sites: on fairly flat sand, away from the roads, the race sites, each other
    jj, ii = np.nonzero(desert & ~blocked)
    order = rng.permutation(len(jj))
    placed = []
    kinds = [temple, enclosure, ring, obelisks]
    for k in order:
        if len(placed) >= RUIN_SITES:
            break
        x, y = ii[k] * CELL + 8.0, jj[k] * CELL + 8.0
        if any(math.hypot(x - px, y - py) < RUIN_APART for px, py in placed):
            continue
        if np.min(np.hypot(sites[:, 0] - x, sites[:, 1] - y)) < SITE_CLEAR + 300:
            continue
        r = 14  # cells around (~220 px)
        j0, j1, i0, i1 = jj[k] - r, jj[k] + r + 1, ii[k] - r, ii[k] + r + 1
        if j0 < 0 or i0 < 0 or j1 > H or i1 > W:
            continue
        if not desert[j0:j1, i0:i1].all() or blocked[j0:j1, i0:i1].any():
            continue
        if fin["road_dist"][jj[k], ii[k]] * CELL < 260:
            continue
        area = h[j0:j1, i0:i1]
        if area.max() - area.min() > RUIN_FLAT:
            continue
        kinds[len(placed) % len(kinds)](x, y, rng.uniform(0, 360))
        placed.append((x, y))

    # Lone pieces in the sand
    step, keep = RUIN_LONE
    for y in np.arange(step / 2, H * CELL, step):
        for x in np.arange(step / 2, W * CELL, step):
            x1 = x + rng.uniform(-0.45, 0.45) * step
            y1 = y + rng.uniform(-0.45, 0.45) * step
            roll = rng.uniform()
            kind = ["ruinbroken", "ruinfallen", "ruinblock", "ruinwall",
                    "ruincolumn"][rng.integers(5)]
            if roll >= keep:
                continue
            if np.min(np.hypot(sites[:, 0] - x1, sites[:, 1] - y1)) < SITE_CLEAR:
                continue
            put(kind, x1, y1, rng.uniform(0, 360), int(rng.uniform(80, 115)))
    print("ruins: %d sites, %d pieces" % (len(placed), len(out)))
    return out


# The glowing mushroom forest: type -> (grid spacing px, keep, scale range %, its
# light: intensity, spread in cells)
GLOW_RULES = {"glowgiant": (210, 0.8, (85, 150), 1.0, 8.0),
              "glowtall": (120, 0.6, (80, 130), 0.45, 4.5),
              "glowshroom": (72, 0.5, (70, 140), 0.2, 2.5),
              "glowcluster": (56, 0.5, (70, 130), 0.14, 2.0)}
# Their colors (hub-props.ts GLOW_TINTS: the same order)
GLOW_TINTS = [(200, 255, 58), (57, 255, 122), (46, 230, 214), (155, 92, 255),
              (255, 79, 216), (255, 138, 42), (255, 225, 74)]
GLOW_ROAD_CLEAR = 60  # px from a road's centerline
GLOW_EXPOSURE = 1.6  # the light's exposure (light = 1 - exp(-sum * exposure))
GLOW_MAX = 0.55  # the light's strongest (linear)
GLOW_TILE = 32  # the glow map's tiles (cells; hub-light.ts reads a point's tile)
GLOW_GUTTER = 1  # their border of their neighbours' light (px)


def place_glow_forest(fin, names, taken):
    """The glowing mushroom forest: giants, tall ones, smaller ones and clusters on
    jittered grids in its biome, their colors in patches (a smooth noise, a little
    random), and the light they cast: their colors splashed and blurred on a map (a
    pixel per cell over the biome's box). Returns the props (6 numbers: the 6th their
    color), the light (linear RGB) and its box (cells)."""
    rng = np.random.default_rng(SEED + 1300)
    biome = fin["biome"] == names.index("mushroom")
    if not biome.any():
        return [], None, None
    blocked = ndimage.binary_dilation(fin["water"] | fin["lava"] | fin["bridge"],
                                      iterations=1)
    blocked |= fin["road_dist"] * CELL < GLOW_ROAD_CLEAR
    js, is_ = np.nonzero(biome)
    margin = 24
    j0, j1 = max(0, js.min() - margin), min(H, js.max() + margin + 1)
    i0, i1 = max(0, is_.min() - margin), min(W, is_.max() + margin + 1)
    g = rng.uniform(0, 1, ((j1 - j0) // 40 + 3, (i1 - i0) // 40 + 3))
    patches = ndimage.zoom(g, 40, order=3)[:j1 - j0, :i1 - i0]
    light = np.zeros((len(GLOW_RULES), j1 - j0, i1 - i0, 3))
    tints = (np.array(GLOW_TINTS, float) / 255) ** 2.2
    props = []
    for k, (kind, (spacing, keep, (s0, s1), power, _)) in enumerate(GLOW_RULES.items()):
        gx, gy = np.meshgrid(np.arange(i0 * CELL + spacing / 2, i1 * CELL, spacing),
                             np.arange(j0 * CELL + spacing / 2, j1 * CELL, spacing))
        x = (gx + rng.uniform(-0.45, 0.45, gx.shape) * spacing).ravel()
        y = (gy + rng.uniform(-0.45, 0.45, gy.shape) * spacing).ravel()
        roll = rng.uniform(0, 1, x.shape)
        u = rng.uniform(0, 1, x.shape)
        rot = rng.integers(0, 360, x.shape)
        jitter = rng.uniform(0, 2.2, x.shape)
        for n in range(len(x)):
            i = int(round(x[n] / CELL))
            j = int(round(y[n] / CELL))
            if not (0 <= i < W and 0 <= j < H) or roll[n] >= keep:
                continue
            if not biome[j, i] or blocked[j, i] or taken[j, i]:
                continue
            if kind in ("glowgiant", "glowtall"):
                taken[j, i] = True
            hue = int(patches[j - j0, i - i0] * len(GLOW_TINTS) + jitter[n]) % len(GLOW_TINTS)
            scale = int(s0 + (s1 - s0) * u[n])
            props.append([PROP_TYPES.index(kind), int(x[n]), int(y[n]), scale,
                          int(rot[n]), hue])
            light[k, j - j0, i - i0] += tints[hue] * power * scale / 100
    total = np.zeros((j1 - j0, i1 - i0, 3))
    for k, (_, (_, _, _, _, spread)) in enumerate(GLOW_RULES.items()):
        for c in range(3):
            # (a splash's peak is its power: the blur times its area)
            total[..., c] += ndimage.gaussian_filter(light[k, ..., c], spread) * \
                (2 * math.pi * spread * spread)
    glow = GLOW_MAX * (1 - np.exp(-total * GLOW_EXPOSURE))
    print("glowing mushrooms: %d, glow map %d x %d" % (len(props), i1 - i0, j1 - j0))
    return props, glow, tuple(int(v) for v in (i0, j0, i1 - i0, j1 - j0))


def glow_atlas(layers, over=None):
    """The island's one glow map: its lights (linear RGB, a pixel per cell, each over
    its box in cells; where boxes overlap, the first one's where it shines, the next
    one's where it is dark) laid on the
    whole map, cut in tiles of GLOW_TILE cells, the lit ones kept side by side in one
    image (slot 0: a black one), each with a GLOW_GUTTER pixel border of its
    neighbours' (the light blends across the tiles). Returns the image and the map's
    lights: per light, its box (map px), and the tiles (their size in map px, the grid's
    columns and rows, the image's columns of slots, per tile row by row its slot):
    the shaders look a point's tile up, then its light (two reads, whatever the
    number of lights). `over`: a light over the whole map ADDED to the others' (the
    roads' lamps, road_lights.py light: their pools run into the places')"""
    layers = [(light, box) for light, box in layers if light is not None]
    if not layers:
        return None, None
    canvas = np.zeros((H, W, 3))
    for light, (i0, j0, w, h) in layers:
        a0, b0 = max(i0, 0), max(j0, 0)
        a1, b1 = min(i0 + w, W), min(j0 + h, H)
        part = canvas[b0:b1, a0:a1]
        dark = ~part.any(axis=2)
        part[dark] = light[b0 - j0:b1 - j0, a0 - i0:a1 - i0][dark]
    if over is not None:
        canvas = 1 - (1 - np.clip(canvas, 0, 1)) * (1 - over)
        layers = layers + [(over, (0, 0, W, H))]
    img = np.clip(np.round((canvas ** (1 / 2.2)) * 255), 0, 255).astype(np.uint8)
    g, t = GLOW_GUTTER, GLOW_TILE
    padded = np.pad(img, ((g, g), (g, g), (0, 0)))
    cols, rows = W // t, H // t
    side = t + 2 * g
    lit = [(ty, tx) for ty in range(rows) for tx in range(cols)
           if padded[ty * t:ty * t + side, tx * t:tx * t + side].any()]
    slots = len(lit) + 1
    across = int(math.ceil(math.sqrt(slots)))
    atlas = np.zeros((int(math.ceil(slots / across)) * side, across * side, 3), np.uint8)
    index = [0] * (cols * rows)
    for k, (ty, tx) in enumerate(lit, 1):
        u, v = (k % across) * side, (k // across) * side
        atlas[v:v + side, u:u + side] = padded[ty * t:ty * t + side, tx * t:tx * t + side]
        index[ty * cols + tx] = k
    boxes = [{"x": i0 * CELL, "y": j0 * CELL, "width": w * CELL, "height": h * CELL}
             for _, (i0, j0, w, h) in layers]
    print("glow map: %d lights, %d of %d tiles lit, %d x %d" % (
        len(layers), len(lit), cols * rows, atlas.shape[1], atlas.shape[0]))
    return Image.fromarray(atlas), {
        "boxes": boxes, "tiles": {"size": t * CELL, "columns": cols, "rows": rows,
                                  "across": across, "gutter": g, "index": index}}


def lay_lampposts(fin, names, roads, sites):
    """Lampposts along the city roads (`roads`: polylines, fractions of the box), both
    sides, every LAMP_STEP px (no random numbers); none on the water, a road or by a
    site (`sites`: px)"""
    city = names.index("city")
    lamp = PROP_TYPES.index("lamppost")
    out = []
    for pts in roads:
        px = np.array([cell(p) for p in pts]) * CELL
        seg = np.hypot(*np.diff(px, axis=0).T)
        s = np.concatenate([[0], np.cumsum(seg)])
        for d in np.arange(LAMP_STEP / 2, s[-1], LAMP_STEP):
            cx, cy = np.interp(d, s, px[:, 0]), np.interp(d, s, px[:, 1])
            dx = np.interp(d + 8, s, px[:, 0]) - np.interp(d - 8, s, px[:, 0])
            dy = np.interp(d + 8, s, px[:, 1]) - np.interp(d - 8, s, px[:, 1])
            norm = math.hypot(dx, dy) or 1
            nx, ny = -dy / norm, dx / norm
            heading = math.degrees(math.atan2(dx, dy)) % 360
            for side in (1, -1):
                x = int(cx + nx * LAMP_OFFSET * side)
                y = int(cy + ny * LAMP_OFFSET * side)
                i = min(W - 1, max(0, round(x / CELL)))
                j = min(H - 1, max(0, round(y / CELL)))
                if fin["biome"][j, i] != city or fin["water"][j, i] or \
                        fin["road"][j, i]:
                    continue
                if np.min(np.hypot(sites[:, 0] - x, sites[:, 1] - y)) < SITE_CLEAR:
                    continue
                out.append([lamp, int(x), int(y), 100,
                            int(heading + (90 if side > 0 else 270)) % 360])
    return out


def place_props(data, fin, fall_props=()):
    """[type, x, y, scale, rot] per prop, deterministic (`fall_props`: the rivers' falls
    and rapids, place_falls: the banks keep off their white water)"""
    names = data["names"]
    biome = fin["biome"]
    buildings, taken, parks = place_buildings(data, fin)
    # (check_locality.py's hole: nothing placed in it from here on)
    if "hole" in fin:
        taken |= fin["hole"]
    # (the alien ship in its crater first: the others keep out of it)
    buildings += place_crash(fin, taken, PROP_TYPES, CELL,
                             np.array(cell(ALIEN_CRATER["center"])) * CELL,
                             ALIEN_CRATER["radius"] * W * CELL,
                             site_dressed(fin, "alien-ship"), HUB_PROP_SCALE,
                             SEED + 2009)
    # (before the plants: they keep out of the ruins)
    buildings += place_ruins(fin, names, taken)
    # (the oases, statues and camps: their own random numbers, kept off the ruins)
    sites = np.array([cell((x, y)) for _, _, x, y in kept_places()]) * CELL
    buildings += place_desert_sites(fin, names, taken, PROP_TYPES, CELL, sites,
                                    footprint_cells, HUB_PROP_SCALE, A_WATER, SEED + 2003)
    # (the gorge's zone and the red canyon cut out of the desert around them: the sites
    # keep their ground, the desert's plants keep out; their own random numbers)
    desert_zones = carve_desert_biomes(fin, names, taken, sites, CELL, SEED + 2008)
    buildings += place_desert_biome_props(fin, desert_zones, taken, PROP_TYPES, CELL, sites,
                                          SITE_CLEAR, HUB_PROP_SCALE, SEED + 2008)
    glow_props, glow_light, glow_box = place_glow_forest(fin, names, taken)
    buildings += glow_props
    # (the lighthouses, fishing villages and wrecks: their own random numbers)
    # (the harbour's former site, its port: its circuit laid late, KEPT_PLACES)
    harbour = next((np.array(cell((x, y))) * CELL for s, _, x, y in kept_places()
                    if s == "harbour"), None)
    buildings += place_coast_sites(fin, names, taken, PROP_TYPES, CELL, sites, harbour,
                                   footprint_cells, HUB_PROP_SCALE, SEED + 2007)
    # (the mountain's hamlets, refuges and cable car: their own random numbers)
    # (Frost Peak's track laid after them, KEPT_PLACES: no room kept round its square)
    late = np.zeros_like(fin["circuit"])
    for spec in CIRCUITS:
        if spec["id"] in KEPT_PLACES:
            late[square_cells(spec, CELL)] = True
    buildings += place_mountain_sites(fin, names, taken, PROP_TYPES, CELL, sites,
                                      footprint_cells, HUB_PROP_SCALE, SEED + 2013,
                                      late)
    # (the crystal waste cut out of the desert's east, after all the sites: they keep
    # their places and their ground; its own random numbers)
    crystal_zone, crystal_depth = carve_crystal_waste(fin, names, taken, sites, CELL,
                                                      SEED + 2019)
    crystal_props, crystal_light, crystal_box = place_crystal_waste_props(
        fin, crystal_zone, crystal_depth, taken, PROP_TYPES, CELL, sites, SITE_CLEAR,
        GLOW_TINTS, SEED + 2019)
    buildings += crystal_props
    # (the Mars of the south-west's red ground cut out of the wasteland, its light
    # dunes: before the plants, the wasteland's keep out, their draws unchanged;
    # mars_ground.py, its own random numbers)
    paint_mars_ground(fin, names, taken, CELL, SEED + 5300)
    # (the indoor races' buildings at their sites, their doors facing the road: no
    # random numbers; after the other sites: they stay where they were, the plants
    # keep out)
    race_buildings, placed = place_race_buildings(
        fin, taken, PROP_TYPES, CELL,
        {s: tuple(np.array(cell((x, y))) * CELL) for s, _, x, y in SITES},
        [resample_px(r) for r in data["roads"]], footprint_cells, HUB_PROP_SCALE)
    buildings += race_buildings
    print("race buildings: " + ", ".join("%s (%d, %d)" % (s, x, y)
                                         for s, (x, y) in placed.items()))
    # (the flattening never undoes the banks: shaped again around the buildings; not
    # round Dédale Ninja's moat, its stone base standing straight out of the water:
    # circuits.py's banks_kept)
    fin["h"], _, _ = shape_banks(fin["h"], fin["water"], fin["sea"],
                                 fin["bridge"] | fin["lava"],
                                 fin["road"] | (fin["road_dist"] <= RIBBON_BAND),
                                 taken | fin["banks_kept"] if "banks_kept" in fin
                                 else taken)
    # (the farms' yards and fields: taken from here on, no plant in them)
    taken |= fin.pop("farm_taken")
    # (the glowing swamp: its trees, glowing reeds, wisps, boardwalks and cabins by its
    # ponds, after the banks are shaped; its own random numbers; the swamp's plants
    # below fill the cells left)
    swamp_props, swamp_light, swamp_box = place_swamp_glow(
        fin, names, data["ponds"] & ~fin["lakes"], taken, PROP_TYPES, CELL, sites,
        SITE_CLEAR, footprint_cells, HUB_PROP_SCALE, GLOW_TINTS, (A_WATER, A_BRIDGE),
        SEED + 2025)
    buildings += swamp_props
    # (one glow map for the island: the mushrooms' light, the crystals' below it, the
    # swamp's below them)
    # (Forêt Potage's fire, Circuit Tina's floodlights, Toit Néon's neon, Valhalla's
    # braziers and Visite Urbaine's squares added below them once placed: export)
    fin["glow_layers"] = [(glow_light, glow_box), (crystal_light, crystal_box),
                          (swamp_light, swamp_box)]
    # (Gorge rouage's lanterns warming the ground round them at night: the
    # machinery's, the paddock's, the stands', the stone decks' parapets'; a box of
    # its own, the last: below the others)
    if not fin.get("gorge_lit"):
        fin["glow_layers"].append(gorge_light(CELL, GLOW_EXPOSURE, GLOW_MAX))
        fin["gorge_lit"] = True
    # (the crater's lava lighting its walls and floor at night: an orange halo over
    # the volcano, a box of its own, volcano_crater.py)
    if not fin.get("crater_lit"):
        fin["glow_layers"].append(volcano_light(fin, CELL, GLOW_EXPOSURE, GLOW_MAX))
        fin["crater_lit"] = True
    fin["glow_map"], fin["glow_boxes"] = glow_atlas(fin["glow_layers"])
    local = np.random.default_rng(SEED + 500)
    blocked = ndimage.binary_dilation(fin["water"] | fin["lava"], iterations=1)
    blocked |= fin["road_dist"] * CELL < ROAD_CLEAR
    # (the circuits keep their own props)
    blocked |= ndimage.binary_dilation(fin["circuit"], iterations=2)
    sea_dist = ndimage.distance_transform_edt(~fin["sea"])
    # (its soup kitchen at its former site, the crossroads)
    soup = np.array(cell(FORMER_SITES["soup-forest"])) * CELL
    # Meadow clumps: a local smooth noise
    g = local.uniform(-1, 1, (H // 24 + 3, W // 24 + 3))
    clumps = ndimage.zoom(g, 24, order=3)[:H, :W]

    def free(x, y):
        i = np.clip(np.round(x / CELL).astype(int), 0, W - 1)
        j = np.clip(np.round(y / CELL).astype(int), 0, H - 1)
        ok = ~blocked[j, i] & ~taken[j, i]
        d = np.min(np.hypot(x[:, None] - sites[:, 0], y[:, None] - sites[:, 1]), axis=1)
        return ok & (d >= SITE_CLEAR), i, j

    props = []
    for name, (spacing, keep, kinds) in PROP_RULES.items():
        b = names.index(name)
        gx, gy = np.meshgrid(np.arange(spacing / 2, W * CELL, spacing),
                             np.arange(spacing / 2, H * CELL, spacing))
        x = (gx + local.uniform(-0.45, 0.45, gx.shape) * spacing).ravel()
        y = (gy + local.uniform(-0.45, 0.45, gy.shape) * spacing).ravel()
        x = np.clip(np.floor(x), 0, W * CELL - 1)
        y = np.clip(np.floor(y), 0, H * CELL - 1)
        ok, i, j = free(x, y)
        ok &= biome[j, i] == b
        roll = local.uniform(0, 1, x.shape)
        if keep is None:  # meadow: clumps
            ok &= roll < np.where(clumps[j, i] > 0.35, 0.8, 0.03)
        else:
            ok &= roll < keep
        if name == "beach":
            ok &= sea_dist[j, i] < PALM_SHORE
        weights = np.array([w for _, w, _ in kinds], dtype=float)
        pick = local.choice(len(kinds), size=x.shape, p=weights / weights.sum())
        u = local.uniform(0, 1, x.shape)
        rot = local.integers(0, 360, x.shape)
        mush = local.uniform(0, 1, x.shape)
        for k in np.nonzero(ok)[0]:
            kind, _, (s0, s1) = kinds[pick[k]]
            if name == "forest" and mush[k] < 0.35 and \
                    math.hypot(x[k] - soup[0], y[k] - soup[1]) < MUSHROOM_RADIUS:
                kind, s0, s1 = "mushroom", 80, 150
            props.append([PROP_TYPES.index(kind), int(x[k]), int(y[k]),
                          int(s0 + (s1 - s0) * u[k]), int(rot[k])])

    # Lampposts along the city roads, both sides (the late roads' laid with them:
    # lay_lampposts)
    city = names.index("city")
    props += lay_lampposts(fin, names, data["roads"][:len(data["roads"]) - LATE_ROADS],
                           sites)

    # The city's parks: a few trees and bushes in the lots left empty (each park its
    # own numbers, by its place: a lot more or less changes no other)
    for x, y in parks:
        rng = local_rng(SEED + 950, x, y)
        for _ in range(rng.integers(2, 5)):
            px_, py_ = x + rng.uniform(-50, 50), y + rng.uniform(-50, 50)
            i = min(W - 1, max(0, round(px_ / CELL)))
            j = min(H - 1, max(0, round(py_ / CELL)))
            if blocked[j, i] or taken[j, i] or fin["road_dist"][j, i] * CELL < 60:
                continue
            kind = ["oak", "birch", "bush", "bush"][rng.integers(4)]
            props.append([PROP_TYPES.index(kind), int(px_), int(py_),
                          int(rng.uniform(80, 115)), int(rng.integers(360))])

    # Grass tufts and flowers (their own numbers, a fixed grid over the island: by
    # place)
    rng = np.random.default_rng(SEED + 951)
    for name, covers in GROUND_COVER.items():
        b = names.index(name)
        for kind, spacing, keep in covers:
            gx, gy = np.meshgrid(np.arange(spacing / 2, W * CELL, spacing),
                                 np.arange(spacing / 2, H * CELL, spacing))
            x = (gx + rng.uniform(-0.5, 0.5, gx.shape) * spacing).ravel()
            y = (gy + rng.uniform(-0.5, 0.5, gy.shape) * spacing).ravel()
            x = np.clip(np.floor(x), 0, W * CELL - 1)
            y = np.clip(np.floor(y), 0, H * CELL - 1)
            i = np.clip(np.round(x / CELL).astype(int), 0, W - 1)
            j = np.clip(np.round(y / CELL).astype(int), 0, H - 1)
            ok = (biome[j, i] == b) & ~blocked[j, i] & ~taken[j, i]
            ok &= fin["road_dist"][j, i] * CELL > 32
            ok &= rng.uniform(0, 1, x.shape) < keep
            scale = rng.uniform(45, 90, x.shape)
            rot = rng.integers(0, 360, x.shape)
            for k in np.nonzero(ok)[0]:
                props.append([PROP_TYPES.index(kind), int(x[k]), int(y[k]),
                              int(scale[k]), int(rot[k])])
    # The city's streets: their sidewalks, zebra crossings and footpaths painted, their
    # furniture (city_streets.py: its own random numbers; the small things keep off)
    city_buildings = [[PROP_TYPES[p[0]]] + p[1:5] for p in buildings
                      if PROP_TYPES[p[0]] in CITY_BUILDINGS and
                      biome[min(H - 1, round(p[2] / CELL)), min(W - 1, round(p[1] / CELL))] == city]
    street_props, fin["street_decals"], street_cells = lay_city_streets(
        fin, names, city_buildings, parks, buildings + props,
        # (the late roads not yet laid: lay_late_roads, clear_late_ground)
        [np.array([cell(p) for p in pts], float) * CELL
         for pts in data["roads"][:len(data["roads"]) - LATE_ROADS]],
        PROP_TYPES, CELL, CITY_LOT, FOOTPRINTS, HUB_PROP_SCALE, sites, SITE_CLEAR,
        STREET_DECALS + FIELD_DECALS + GARDEN_DECALS - len(fin.get("farm_decals", [])) -
        len(fin.get("garden_decals", [])), SEED + 2020,
        # (the late roads joined as the others, the late circuits' squares kept off:
        # their streets never cut short by them, clear_late_ground)
        late_dist=np.min([path_distance(densify(pts, step=0.5)[0])[0]
                          for pts in data["roads"][len(data["roads"]) - LATE_ROADS:]],
                         axis=0),
        keep_off=late_squares(),
        # (every road as the hub draws its ribbon, the late ones too: through the town
        # the city's avenues, fin["road_town"], no ribbon there)
        ribbons=[(k, resample_px(pts)) for k, pts in enumerate(data["roads"])])
    fin["road_town_paths"] = {k: resample_px(data["roads"][k]) for k in fin["road_town"]}
    props += street_props
    taken |= street_cells
    # (the city's signposts keep off its streets and sidewalks: signposts.py)
    fin["street_cells"] = street_cells
    # The small things on the ground (their own random numbers, last)
    props += place_details(fin, names, taken, buildings + props, PROP_TYPES, CELL,
                           sites, SITE_CLEAR, SEED + 2000)
    # The banks' reeds, water lilies and wet pebbles (their own random numbers, after
    # the small things: they stay where they were)
    # (round its valley of forges: its former place, FORMER_SITES)
    lava_works = np.array(cell(FORMER_SITES["lava-works"])) * CELL
    props += place_banks(fin, names, taken, buildings + props + list(fall_props),
                         PROP_TYPES, CELL, sites, SITE_CLEAR, lava_works, SEED + 2023)
    # The wildlife: birds, butterflies, fish, crabs (their own random numbers, after all)
    props += place_fauna(fin, names, taken, buildings + props, PROP_TYPES, CELL, sites,
                         SITE_CLEAR, SEED + 2011)
    # The dinosaur egg on the desert's little island of grass (its own random numbers,
    # after all: the small things under its nest taken away)
    props = place_dino_egg(fin, names, buildings + props, PROP_TYPES, CELL, SEED + 2630)
    # The dragon's skeleton in the rock waste (its own random numbers, after all: the
    # props in its way taken away), the snow waste round it (its own too)
    props = place_dragon_bones(fin, names, props, PROP_TYPES, CELL, SEED + 2640,
                              SEED + 2645)
    # Skjaldvik, the Viking village by the forest's lake (its own random numbers, after
    # all: the props in its way taken away)
    props = place_viking_village(fin, names, props, PROP_TYPES, CELL, SEED + 2670)
    # The Mars of the south-west's wasteland: its outpost, its sights, its craters dug
    # and its red rocks (mars_base.py: its own random numbers, after all: the props in
    # its way taken away, the ground flattened under its pieces)
    props = place_mars_base(fin, names, props, PROP_TYPES, CELL, SEED + 5200)
    # Tharsis' relief between its places: mesas and buttes, their scree and chimneys,
    # fresh craters, dust devils (mars_relief.py: its own random numbers, after all)
    return place_mars_relief(fin, names, props, PROP_TYPES, CELL, SEED + 6600)


def _axis_distance(tunnel, x, y):
    """A point's distance (px) to a tunnel's axis (island.json's "tunnels")"""
    a, b = np.array(tunnel["a"][:2], float), np.array(tunnel["b"][:2], float)
    ab = b - a
    k = np.clip(np.dot((x, y) - a, ab) / max(1e-9, np.dot(ab, ab)), 0, 1)
    return float(np.hypot(*((x, y) - (a + k * ab))))


def _axis_floor(tunnel, x, y):
    """A tunnel's floor (px) abreast of a point, along its grade (island.json's
    "tunnels": a level one's, its portals')"""
    a, b = np.array(tunnel["a"][:2], float), np.array(tunnel["b"][:2], float)
    ab = b - a
    k = np.dot((x, y) - a, ab) / max(1e-9, np.dot(ab, ab))
    return round(float(tunnel["a"][2] + (tunnel["b"][2] - tunnel["a"][2]) * k), 1)


#: The maps' lines: the roads, the dirt trails and their rim
ROAD_INK, TRAIL_INK, TRAIL_RIM = (44, 40, 42), (250, 232, 190), (112, 78, 50)


def minimap(data, fin, circuit_roads=(), trails=(), approaches=(), tunnels=(),
            scale=32):
    names = data["names"]
    palette = np.array([export_color(BIOMES[n]) for n in names], dtype=np.float64)
    color = palette[fin["biome"]]
    shade = hillshade(fin["h"] / HEIGHT_MAX)[..., None]
    color = color * (0.55 + 0.6 * shade)
    color = np.where(fin["water"][..., None], np.array(WATER_COLOR), color)
    if fin.get("wade") is not None:
        color = np.where((fin["water"] & (fin["wade"] > 0))[..., None],
                         np.array(SHALLOW_COLOR), color)
    color = np.where(fin["sea"][..., None], np.array([48, 112, 176]), color)
    color = np.where(fin["frozen"][..., None], np.array(ICE_COLOR), color)
    color = np.where(fin["lava"][..., None], np.array(LAVA_COLOR), color)
    img = Image.fromarray(np.clip(color, 0, 255).astype(np.uint8))
    f = scale // CELL
    if f > 1:
        img = img.resize((color.shape[1] // f, color.shape[0] // f), Image.BOX)
    draw = ImageDraw.Draw(img)
    # (the lines as wide on the map whatever its scale: twice the pixels at 16)
    k = max(1, 32 // scale)
    # (two styles: the dirt trails thin and pale on a brown rim, under the roads thick
    # and dark)
    for ink, wide in ((TRAIL_RIM, k + 2), (TRAIL_INK, k)):
        for pts in trails:
            draw.line([(x / scale, y / scale) for x, y in pts], fill=ink, width=wide)
    for pts in data["roads"]:
        draw.line([(x * W / f, y * H / f) for x, y in pts], fill=ROAD_INK, width=3 * k)
    for pts in circuit_roads:
        draw.line([(x / scale, y / scale) for x, y in pts], fill=ROAD_INK, width=3 * k)
    for pts in approaches:
        draw.line([(x / scale, y / scale) for x, y in pts], fill=ROAD_INK, width=3 * k)
    # (the tunnels: dashed, under the ground)
    for tunnel in tunnels:
        (ax, ay, _), (bx, by, _) = tunnel["a"], tunnel["b"]
        n = max(2, int(math.hypot(bx - ax, by - ay) / scale / 3))
        for dash in range(0, n, 2):
            t0, t1 = dash / n, min(1, (dash + 1) / n)
            draw.line([((ax + (bx - ax) * t0) / scale, (ay + (by - ay) * t0) / scale),
                       ((ax + (bx - ax) * t1) / scale, (ay + (by - ay) * t1) / scale)],
                      fill=ROAD_INK, width=2 * k)
    return img


#: The gorge's ground poking through its decks, by this much at least and at most (px),
#: is lowered to this far under them
DECK_POKE, DECK_UNDER = (0.15, 12.0), 0.2


def under_decks(hq, decks):
    """The heights (HEIGHT_UNIT), the ground brought just under the gorge's decks where
    it came up through their floor (on them and a cell beside)"""
    out = hq.copy()
    for deck in decks:
        if "line" not in deck or not deck["id"].startswith("gorge"):
            continue
        line = np.array(deck["line"], float)
        at = np.r_[0, np.cumsum(np.hypot(*np.diff(line[:, :2], axis=0).T))]
        s = np.arange(0, at[-1], CELL / 4)
        path = np.stack([np.interp(s, at, line[:, k]) for k in range(3)], axis=1)
        reach = float(deck["half"]) + CELL
        lo = np.maximum(((path[:, :2].min(axis=0) - reach) / CELL).astype(int), 0)
        hi = ((path[:, :2].max(axis=0) + reach) / CELL).astype(int) + 2
        jj, ii = np.mgrid[lo[1]:min(hi[1], hq.shape[0]), lo[0]:min(hi[0], hq.shape[1])]
        off, n = cKDTree(path[:, :2]).query(np.stack([ii.ravel(), jj.ravel()], 1) * CELL)
        # (a cell past its ends too: the facets there reach over its floor)
        inside = off <= np.where((n > 0) & (n < len(path) - 1), reach,
                                 np.hypot(deck["half"], CELL * 1.5))
        past = [np.dot(np.stack([ii.ravel(), jj.ravel()], 1) * CELL - path[e, :2],
                       (path[e, :2] - path[b, :2]) / math.dist(path[e, :2], path[b, :2]))
                for e, b in ((0, 4), (-1, -5))]
        inside &= (past[0] <= CELL * 1.5) & (past[1] <= CELL * 1.5)
        floor = path[n, 2] - DECK_UNDER
        ground = hq[jj.ravel(), ii.ravel()] * HEIGHT_UNIT
        above = ground - path[n, 2]
        low = inside & (above > DECK_POKE[0]) & (above < DECK_POKE[1])
        j, i = jj.ravel()[low], ii.ravel()[low]
        out[j, i] = np.minimum(out[j, i], np.floor(floor[low] / HEIGHT_UNIT))
    return out


def roads_kept(data):
    """The island's roads whose ground a circuit's ring keeps (`keep_roads`,
    circuits.py): a weight per cell, 1 on them and their banks (KEPT_BANKS cells),
    fading out beyond; the roads ending in a circuit's square (their spur roads, laid
    down into it) left out"""
    squares = np.zeros((H, W), bool)
    for spec in CIRCUITS:
        squares[square_cells(spec, CELL)] = True
    mask = np.zeros((H, W), bool)
    for pts in data["roads"]:
        ends = [cell(pts[0]), cell(pts[-1])]
        if any(squares[min(H - 1, int(y)), min(W - 1, int(x))] for x, y in ends):
            continue
        mask |= polyline_mask(pts, width=3)
    band = ndimage.binary_dilation(mask, iterations=KEPT_BANKS)
    return np.clip(ndimage.gaussian_filter(band.astype(float), 2) * 2, 0, 1)


#: Cells round a late road's centreline its props removed (its half and its shoulder)
LATE_ROAD_CLEAR = 3


def path_distance(path):
    """A path's distance (cells) at every cell and its nearest point's index there"""
    mask = np.ones((H, W), dtype=bool)
    idx_img = np.full((H, W), -1, dtype=np.int64)
    xi = np.clip(path[:, 0].round().astype(int), 0, W - 1)
    yi = np.clip(path[:, 1].round().astype(int), 0, H - 1)
    mask[yi, xi] = False
    idx_img[yi, xi] = np.arange(len(path))
    _, (iy, ix) = ndimage.distance_transform_edt(mask, return_indices=True)
    nearest = idx_img[iy, ix]
    return np.hypot(XX - path[nearest, 0], YY - path[nearest, 1]), nearest


def late_squares():
    """The late circuits' squares (LATE_CIRCUITS: the city's streets kept off)"""
    out = np.zeros((H, W), bool)
    for spec in CIRCUITS:
        if spec["id"] in LATE_CIRCUITS:
            out[square_cells(spec, CELL)] = True
    return out


def lay_late_roads(fin, roads):
    """The late roads (LATE_ROADS) laid into fin as finalize lays the others, on the
    ground as the props left it: a smooth profile (never steeper than ROAD_GRADE), the
    road at it and its shoulder eased into the ground, the road's flags and its distance
    (where nearer than the others'); no water crossed (no bridge). Returns the cells
    their props are removed from"""
    h = fin["h"]
    gone = np.zeros((H, W), bool)
    grade = ROAD_GRADE * CELL
    site_cells = np.array([cell((x, y)) for _, _, x, y in SITES] +
                          [cell(p) for p in FORMER_SITES.values()])
    for pts in roads:
        path, _, _ = densify(pts, step=0.5)
        if (sample(fin["water"].astype(float), path[:, 0], path[:, 1], order=0) > 0.5).any():
            raise ValueError("a late road crosses the water")
        step = np.concatenate([[0], np.hypot(*np.diff(path, axis=0).T)])
        prof = ndimage.gaussian_filter1d(sample(h, path[:, 0], path[:, 1]), 10,
                                         mode="nearest")
        env = prof.copy()
        for order in (range(1, len(env)), range(len(env) - 2, -1, -1)):
            for i in order:
                j = i - 1 if order.step > 0 else i + 1
                env[i] = min(env[i], env[j] + grade * step[max(i, j)])
        near_site = np.min(np.hypot(path[:, None, 0] - site_cells[:, 0],
                                    path[:, None, 1] - site_cells[:, 1]), axis=1) < 12
        cone = np.where(near_site, prof, -np.inf)
        for order in (range(1, len(cone)), range(len(cone) - 2, -1, -1)):
            for i in order:
                j = i - 1 if order.step > 0 else i + 1
                cone[i] = max(cone[i], cone[j] - grade * step[max(i, j)])
        prof = ndimage.gaussian_filter1d(np.maximum(env, cone), 2, mode="nearest")
        rdist, nearest = path_distance(path)
        P = prof[nearest]
        road = rdist <= ROAD_HALF
        dry = ~fin["water"] & ~fin["lava"] & ~fin["bridge"]
        shoulder = ~road & ~fin["road"] & (rdist < 8) & dry
        t = smoothstep(ROAD_HALF, 8, rdist)
        h[:] = np.where(road & dry, P, np.where(shoulder, P + (h - P) * t, h))
        nearer = rdist < fin["road_dist"]
        offset = len(fin["road_path"])
        fin["road_dist"] = np.where(nearer, rdist, fin["road_dist"])
        fin["road_x"] = np.where(nearer, path[nearest, 0], fin["road_x"])
        fin["road_y"] = np.where(nearer, path[nearest, 1], fin["road_y"])
        fin["road_i"] = np.where(nearer, offset + nearest, fin["road_i"])
        fin["road_p"] = np.where(nearer, P, fin["road_p"])
        fin["road_path"] = np.concatenate([fin["road_path"], path])
        fin["road"] |= road & dry
        fin["attrs"] |= np.where(road & dry, A_ROAD, 0).astype(np.uint8)
        gone |= rdist <= LATE_ROAD_CLEAR
        print("late road: %d px, its profile %.0f..%.0f px" % (
            step.sum() * CELL, prof.min(), prof.max()))
    return gone


def lay_gorge_track(fin):
    """Gorge rouage's track on the ground (gorge_track.py lay_bed: its bed in the
    heights, its pieces), recorded as lay_late_roads records a late road: the road's
    flags, its distance, its nearest point and its profile where it is the nearest
    road. Returns the cells its props are removed from, its pieces as roads (px: their
    ribbons) and their half widths"""
    road, gone, laid = lay_gorge_bed(fin["h"], fin["attrs"], CELL)
    road &= ~fin["water"] & ~fin["lava"] & ~fin["bridge"]
    fin["road"] |= road
    fin["attrs"] |= np.where(road, A_ROAD, 0).astype(np.uint8)
    roads, halves = [], []
    for piece in laid:
        path = piece["xy"][::4] / CELL
        rdist, nearest = path_distance(path)
        nearer = rdist < fin["road_dist"]
        offset = len(fin["road_path"])
        fin["road_dist"] = np.where(nearer, rdist, fin["road_dist"])
        fin["road_x"] = np.where(nearer, path[nearest, 0], fin["road_x"])
        fin["road_y"] = np.where(nearer, path[nearest, 1], fin["road_y"])
        fin["road_i"] = np.where(nearer, offset + nearest, fin["road_i"])
        fin["road_p"] = np.where(nearer, piece["z"][::4][nearest], fin["road_p"])
        fin["road_path"] = np.concatenate([fin["road_path"], path])
        roads.append(gorge_ribbon(piece))
        halves.append(int(piece["half"]))
    return gone, roads, halves


def lay_lava_track(fin):
    """Lava Works' track on the crater's floor (lava_track.py lay_bed: its pieces on the
    ground, their bed in the heights, the lava taken out under them), recorded as
    lay_gorge_track records Gorge rouage's. Returns the cells its props are removed
    from, its pieces as roads (px: their ribbons) and their half widths"""
    road, gone, laid = lay_lava_bed(fin["h"], fin["attrs"], fin["lava"], CELL)
    # (TEMPORARY: the pads under its decks' ends at the tunnel 3 and the tower's wall,
    # until they are laid)
    gone |= lay_lava_landings(fin["h"], CELL)
    road &= ~fin["water"] & ~fin["lava"] & ~fin["bridge"]
    fin["road"] |= road
    fin["attrs"] |= np.where(road, A_ROAD, 0).astype(np.uint8)
    roads, halves = [], []
    for piece in laid:
        path = piece["xy"][::4] / CELL
        rdist, nearest = path_distance(path)
        nearer = rdist < fin["road_dist"]
        offset = len(fin["road_path"])
        fin["road_dist"] = np.where(nearer, rdist, fin["road_dist"])
        fin["road_x"] = np.where(nearer, path[nearest, 0], fin["road_x"])
        fin["road_y"] = np.where(nearer, path[nearest, 1], fin["road_y"])
        fin["road_i"] = np.where(nearer, offset + nearest, fin["road_i"])
        fin["road_p"] = np.where(nearer, piece["z"][::4][nearest], fin["road_p"])
        fin["road_path"] = np.concatenate([fin["road_path"], path])
        # (the right twisted ribbon's none along its ridge: its curled road's mesh is
        # the road there, the rock under its edge, lava_tower.py)
        for ribbon in lava_tower_ribbons(piece["id"], lava_ribbon(piece)):
            roads.append(ribbon)
            halves.append(int(piece["half"]))
    return gone, roads, halves


#: px: the ground under a building moved more than this by the late circuits and roads
#: (their squares eased into the island's, their roads' profiles): the building gone
LATE_MOVED = 2.0


def clear_late_ground(fin, props, gone, ground_before, unpainted):
    """After the late circuits and roads: the buildings (FOOTPRINTS) whose footprint (and
    a cell round it) reaches their ground (`gone`) or ground they moved (their lot's
    flattening undone: they would float or sink) removed, and the city's streets painted
    off their squares and roads (`unpainted`: their decal's alpha; the streets already
    kept off the squares and joined to the late roads, lay_city_streets, their
    sidewalks kept). Returns the props kept"""
    moved = gone | (np.abs(fin["h"] - ground_before) > LATE_MOVED)
    kept, removed = [], 0
    for p in props:
        kind = PROP_TYPES[p[0]]
        if kind in FOOTPRINTS:
            hx, hy = (v * HUB_PROP_SCALE * p[3] / 100 for v in FOOTPRINTS[kind])
            jj, ii = footprint_cells(p[1], p[2], p[4], hx, hy, CELL)
            if moved[jj, ii].any():
                removed += 1
                continue
        kept.append(p)
    decals = []
    for img, x, y, size in fin.get("street_decals", []):
        rgba = np.array(img.convert("RGBA"))
        rows, cols = rgba.shape[:2]
        u = np.clip(((x + (np.arange(cols) + 0.5) * size / cols) / CELL).astype(int), 0,
                    W - 1)
        v = np.clip(((y + (np.arange(rows) + 0.5) * size / rows) / CELL).astype(int), 0,
                    H - 1)
        rgba[..., 3] = np.where(unpainted[np.ix_(v, u)], 0, rgba[..., 3])
        decals.append((Image.fromarray(rgba), x, y, size))
    fin["street_decals"] = decals
    print("late ground: %d buildings removed" % removed)
    return kept


def site_arch(sid):
    """A site's arch (px): on its road (SITES_ON_ROAD), or the site itself"""
    x, y = SITES_ON_ROAD.get(sid) or next((x, y) for s, _, x, y in SITES if s == sid)
    return np.array(cell((x, y))) * CELL


def site_dressed(fin, sid, kept=True):
    """A site's position (px), the site recorded as dressed (soft_steps.dressed_site:
    with `kept`, its ground left as its module laid it when the steps are rounded off);
    a site moved onto its circuit dressed at its former place (FORMER_SITES)"""
    x, y = FORMER_SITES.get(sid) or next((x, y) for s, _, x, y in SITES if s == sid)
    return dressed_site(fin, sid, np.array(cell((x, y))) * CELL, kept)


def grow_south(fin, *grids, rows=None):
    """The island's points grown south to `rows` (ROWS): every array of `fin` and every
    grid given that has a point's value ((H, W, ...)) padded with copies of its last
    row (the open sea all along the frame's south edge: water, the sea's biome, its
    shore's distance), nothing above changed. Returns `fin` and the grids, in order"""
    rows = ROWS if rows is None else rows

    def grown(v):
        if not isinstance(v, np.ndarray) or v.ndim < 2 or v.shape[:2] != (H, W):
            return v
        pad = [(0, rows - H)] + [(0, 0)] * (v.ndim - 1)
        return np.pad(v, pad, mode="edge")

    for key in list(fin):
        fin[key] = grown(fin[key])
    return (fin, *(grown(g) for g in grids))


def shore_field(fin):
    """The smooth shore (Int8 per point): the water mask blurred, 0 on the waterline,
    > 0 in the water, < 0 on land (always the sign of the point's own water flag): the
    engine cuts the shore's facets where it crosses 0, a smooth line instead of the
    cells' stairs (all water counts, frozen included: ice is cut the same way; the
    water under the bridges' decks too)"""
    water = fin["water"] | fin.get("deck", False)
    f = ndimage.gaussian_filter(water.astype(np.float64), SHORE_BLUR) - 0.5
    v = np.round(f * 254)
    v = np.where(water, np.maximum(v, 4), np.minimum(v, -4))
    # (the city's quays: their walls right on the waterline, quays.py)
    v = quay_shore(fin, v)
    return np.clip(v, -127, 127).astype(np.int8)


def shore_green(wade):
    """The shore map's green: the wadeable water (shallows.py's levels), the lighter
    the shallower (SHORE_WADE per level, 0 the deep water: the water's color,
    hub-water.ts). A pixel as its own point, or SHORE_NEAR x the shallowest point
    round it when that is more: a brook running between the pixels kept (as its
    deepest level), the shallows' edge not carried a cell out over the deep water"""
    own = np.array(SHORE_WADE, np.float64)[wade]
    near = ndimage.maximum_filter(own, size=SHORE_STRIDE + 1) * SHORE_NEAR
    lit = np.round(np.maximum(own, near)).astype(np.uint8)
    return lit[::SHORE_STRIDE, ::SHORE_STRIDE]


def shore_map(fin):
    """The water's signed distance to the shore (cells: + in the water, - on land),
    128 + SHORE_SCALE * d, every SHORE_STRIDE points: the engine's foam and shallows
    (frozen water and the old bridges count as land, the water under a bridge's deck
    as water)"""
    water = (fin["water"] & ~fin["bridge"] | fin.get("deck", False)) & ~fin["frozen"]
    inside = ndimage.distance_transform_edt(water)
    outside = ndimage.distance_transform_edt(~water)
    d = np.where(water, inside - 0.5, 0.5 - outside)
    value = np.clip(np.round(128 + SHORE_SCALE * d), 0, 255).astype(np.uint8)
    red = value[::SHORE_STRIDE, ::SHORE_STRIDE]
    wade = fin.get("wade")
    if wade is None:
        return Image.fromarray(red)
    green = shore_green(wade)
    return Image.fromarray(np.dstack([red, green, np.zeros_like(red)]), "RGB")


def road_town(fin, all_roads):
    """Each road's stretches through the town ([[from, to] px along it], city_streets.py
    town_roads), the roads changed since left out (their ribbon drawn over the avenue)"""
    out = [[] for _ in all_roads]
    for k, stretches in fin.get("road_town", {}).items():
        if fin["road_town_paths"][k] == all_roads[k]:
            out[k] = stretches
        else:
            print("road %d moved after the city's streets: its ribbon kept in town" % k)
    return out


def farm_decals(fin):
    """The farms' fields painted on the ground (farms.py), the village's paths
    (gardens.py), the city's streets (city_streets.py) and the gala's garden
    (gala_gardens.py): [(their image, their decal
    entry)] (`bare`: no wild grass; `soft`: flat paint, the facets' light softened
    under it, hub-decals.ts; the images packed by decal_atlas.py)"""
    out = []
    for key, fade in (("farm_decals", FIELD_FADE), ("garden_decals", GARDEN_FADE),
                      ("street_decals", STREET_FADE), ("gala_decals", GALA_FADE)):
        for img, x, y, size in fin.get(key, []):
            out.append((img, {"x": x, "y": y, "size": size, "fade": fade,
                              "bare": True, "soft": True,
                              # (the streets' edges across the texels smoothed:
                              # hub-decals.ts reads it between its texels)
                              **({"smooth": True} if key == "street_decals" else {})}))
    return out


def export(data, out_dir, holes=()):
    """The runtime data. `holes`: [(i, j, size)] cells, empty squares (check_locality.py:
    nothing placed in them, no stream through them, their ground kept)"""
    os.makedirs(out_dir, exist_ok=True)
    names = data["names"]
    fin = finalize(data)
    if holes:
        fin["hole"] = np.zeros((H, W), bool)
        for i0, j0, n in holes:
            fin["hole"][j0:j0 + n, i0:i0 + n] = True
        fin["keep"] = fin["hole"].copy()
    # The circuits laid into the island (their relief, road, lava, water, props)
    fin["roads_kept"] = roads_kept(data)
    # (Frost Peak's spur road cut into its relief: its points, circuits.py `cut`;
    # Dédale Ninja's on its causeway over the moat, ninja_castle.py, its trees turned
    # by position: their own random numbers)
    circuit_props, circuit_roads, circuit_halves, fin["circuit"] = stamp_circuits(
        fin, CELL, names, PROP_TYPES, (A_WATER, A_ROAD, A_BRIDGE, A_LAVA),
        [c["id"] for c in CIRCUITS if c["id"] not in LATE_CIRCUITS],
        {"frost-peak": resample_px(data["roads"][ROADS.index(
            [FROST_ROAD, FROST_BEND, FROST_TRACK])], 16),
         "ninja-maze": resample_px(data["roads"][ROADS.index(
             [NINJA_ROAD, NINJA_STREET, NINJA_GATE])], 16),
         # (Valhalla's through its crater's wall: valhalla_crater.py)
         "valhalla": resample_px(data["roads"][ROADS.index(
             [VALHALLA_ROAD, VALHALLA_BEND, VALHALLA_TRACK])], 16)},
        SEED + 2069)
    if "hel_gate" in fin:
        # (Valhalla's spur road bored under its crater's wall, valhalla_gate.py: its
        # road now the outer approach alone, up to the outer portal's apron; ROADS
        # as it was: the relief round it, the other roads' meanders unchanged)
        spur = ROADS.index([VALHALLA_ROAD, VALHALLA_BEND, VALHALLA_TRACK])
        data["roads"][spur] = [(x / CELL / W, y / CELL / H)
                               for x, y in gate_roads(fin, None)]
    # Lava Works' crater (volcano_crater.py; its relief drawn with the island's): the
    # plunge cut down its inner wall from the belvedere to the floor (a road's flag, its
    # ribbon among the approaches), the floor a circuit's ground to the modules after
    # it (no plant, stone, trail, stream nor animal: its race's track comes next)
    plunge_ribbon, _ = lay_plunge(fin, CELL, A_ROAD)
    fin["circuit"] |= crater_reserved(fin, CELL)
    # (its rim no lookout of the trails': the belvedere is its own)
    fin["no_lookout"] = crater_rim(fin, CELL)
    # The rivers' falls (their steep stretches terraced) and rapids, before the banks
    # are shaped again around the buildings
    fall_props, falls = place_falls(
        fin, [densify(c, step=1.0)[0] for c in data["river_paths"]], CELL, PROP_TYPES,
        SEED + 2005, mist_seed=SEED + 2029)
    # (the props first: the ground is flattened under the buildings)
    props = place_props(data, fin, fall_props) + circuit_props + fall_props
    # The late roads and circuits (LATE_CIRCUITS: after the props, whose places are
    # drawn in turn over the whole desert; the props on their ground removed)
    n_roads = len(data["roads"])
    ground_before = fin["h"].copy()
    # Gorge rouage's relief over its zone (gorge.py; before its two late roads, laid on
    # it: its access road and its provisional ramp; the zone's props removed, its own
    # plants and rocks placed)
    gorge_roads = [resample_px(data["roads"][ROADS.index(r)]) for r in UNMEANDERED]
    props, gorge_mask = lay_gorge(
        fin, CELL, names, props, PROP_TYPES,
        [resample_px(r) for r in data["roads"][:n_roads - LATE_ROADS]], gorge_roads,
        HUB_PROP_SCALE, A_WATER)
    # (its crossroads recorded as the dressed site it was, Route des illusions'
    # garden: the ground round it left as it is by the steps' rounding, soft_steps.py:
    # the desert round the gorge stays as it was)
    site_dressed(fin, "gorge")
    late_road = lay_late_roads(
        fin, data["roads"][n_roads - LATE_ROADS:n_roads - LATE_ROADS_AFTER])
    # (the gorge's cliffs and its west wall as laid beside its access road)
    settle_gorge(fin)
    # (Toit Néon's spur road to its tower's main door, the late road before Neon
    # Harbour's; its building's façades drawn by position, their own random numbers)
    late_props, late_roads, late_halves, late_mask = stamp_circuits(
        fin, CELL, names, PROP_TYPES, (A_WATER, A_ROAD, A_BRIDGE, A_LAVA), LATE_CIRCUITS,
        {"rooftop-arena": resample_px(data["roads"][n_roads - LATE_ROADS_AFTER - 1], 16)},
        SEED + 2062)
    # (its spur road's ribbon ending at the door, not on into the tower: its end
    # DOOR_GAP px short of the door, circuits.py _door; its ribbon's corners off the
    # tower's sheer foot, chunks.ts: the ground under them raised up the wall was the
    # grey spike before the door)
    door_x, door_y, _ = fin["door_faces"]["rooftop-arena"]
    spur = n_roads - LATE_ROADS_AFTER - 1
    tower = next(c for c in CIRCUITS if c["id"] == "rooftop-arena")
    tower_x, tower_y = (v + map_size(tower) / 2 for v in (tower["x0"], tower["y0"]))
    face = max(abs(door_x - tower_x), abs(door_y - tower_y))
    kept = [p for p in data["roads"][spur]
            if max(abs(cell(p)[0] * CELL - tower_x), abs(cell(p)[1] * CELL - tower_y)) >
            face + DOOR_GAP + CELL]
    last = np.array(cell(kept[-1])) * CELL
    way = np.array((door_x, door_y)) - last
    end = np.array((door_x, door_y)) - way / np.hypot(*way) * DOOR_GAP
    data["roads"][spur] = kept + [(end[0] / CELL / W, end[1] / CELL / H)]
    # (the last late roads on the ground the late circuits eased round their squares)
    late_road |= lay_late_roads(fin, data["roads"][n_roads - LATE_ROADS_AFTER:])
    # (and beside its ramp: its cutting's sides)
    print("gorge: %d points put back beside its roads" % settle_gorge(fin))
    # Gorge rouage's track on the ground (gorge_track.py: step 4 of its project; the
    # pieces between its decks and its tunnel, their bed, their road, their props
    # removed), on the gorge's relief as laid
    track_gone, track_roads, track_halves = lay_gorge_track(fin)
    late_road |= track_gone
    # Lava Works' track on the crater's floor (lava_track.py: step 2 of its project;
    # the pieces on the ground: the straight, the twisted ribbons, the foot of 9; their
    # bed over the lava, their road, their props removed; the decks come later)
    lava_gone, lava_roads, lava_halves = lay_lava_track(fin)
    late_road |= lava_gone
    track_roads += lava_roads
    track_halves += lava_halves
    # (its anti-gravity, lava_tower.py: the ridge the right twisted ribbon climbs, the
    # furnace tower's forecourt and block at the ribbons' end, the roads' flags on its
    # top and on its lane's flat start, its roof's road's ribbon; the props there
    # removed)
    tower_gone, tower_ribbon, tower_half, _ = lay_lava_tower(fin, CELL)
    late_road |= tower_gone
    track_roads.append(tower_ribbon)
    track_halves.append(tower_half)
    gone = late_mask | late_road
    props = [p for p in props if not gone[min(H - 1, max(0, int(round(p[2] / CELL)))),
                                          min(W - 1, max(0, int(round(p[1] / CELL))))]]
    props = clear_late_ground(fin, props, gone, ground_before, late_mask)
    # (the gorge's relief a circuit's square to the modules after it: no trail, stream,
    # landmark nor animal on it, its steps left as laid)
    late_mask |= gorge_mask
    # (their lampposts in the city, on the ground as they left it)
    props += lay_lampposts(
        fin, names, data["roads"][n_roads - LATE_ROADS:],
        np.array([cell((x, y)) for _, _, x, y in kept_places()]) * CELL)
    fin["circuit"] |= late_mask
    props += late_props
    circuit_roads += late_roads + track_roads
    circuit_halves += late_halves + track_halves
    # The bridges over the rivers and the lakes (after the props: they stay in place)
    props += lay_bridges(fin, CELL, names, PROP_TYPES, (A_WATER, A_BRIDGE), ROAD_HALF,
                         TRAIL_ROAD)
    # The mountain roads' parapets, retaining walls and avalanche galleries (after the
    # bridges: the other props stay in place)
    props += lay_mountain_roads(
        fin, CELL, names, PROP_TYPES, props,
        [(cell((x, y))[0] * CELL, cell((x, y))[1] * CELL)
         for _, _, x, y in kept_places()],
        ROAD_HALF, SEED + 2015)
    # The dirt trails to the lookouts, lone ruins, falls, lighthouses... (last: the
    # roads, bridges and every other prop stay where they were; the plants along them
    # removed, a narrow band of ground eased under them)
    # (the sites moved onto their circuit kept clear at their former places too: the
    # trails stay where they were)
    props, lookout_props, trails = lay_trails(
        fin, CELL, names, PROP_TYPES, props, falls,
        [(cell((x, y))[0] * CELL, cell((x, y))[1] * CELL) for _, _, x, y in SITES] +
        [(cell(p)[0] * CELL, cell(p)[1] * CELL) for p in FORMER_SITES.values()],
        SEED + 2018)
    props += lookout_props
    # (Skjaldvik's path from its palisade's lake gap down to its pier: a trail more)
    pier_trail = pier_path(props, PROP_TYPES)
    if pier_trail:
        trails = trails + [pier_trail]
    # Lava Works' valley of forges at its site (last: every other site, road, trail and
    # prop stays where it was; the valley's plants removed)
    props = dress_forge_valley(
        fin, names, props, PROP_TYPES, CELL,
        site_dressed(fin, "lava-works"),
        [resample_px(r) for r in data["roads"]], trails, footprint_cells,
        HUB_PROP_SCALE, A_LAVA, SEED + 2024)
    # Dédale Ninja's hidden village at its site (after the forge valley, last: every
    # other site, road, trail and prop stays where it was; the plants under its pieces
    # removed)
    props = dress_ninja_village(
        fin, names, props, PROP_TYPES, CELL,
        site_dressed(fin, "ninja-maze"),
        [resample_px(r) for r in data["roads"]], trails, footprint_cells,
        HUB_PROP_SCALE, (A_WATER, A_BRIDGE), SEED + 2026)
    # The woods' variety: a few of the generic woods' trees replaced by birch clumps,
    # autumn trees, dead trees, fallen trunks and stumps, a few resized (last: every
    # site, road, trail and other prop stays where it was)
    props, _ = dress_woodland(
        fin, names, props, PROP_TYPES, CELL,
        [(s, np.array(cell((x, y))) * CELL) for s, _, x, y in SITES] +
        [(s, np.array(cell(p)) * CELL) for s, p in FORMER_SITES.items()],
        trails, HUB_PROP_SCALE, SEED + 2030)
    # The countryside's landmarks: water mills by the rivers, a ruined castle on a hill
    # and its trail (last of the trails; after the sites are dressed: every other site,
    # road, trail and prop stays where it was)
    props, trails = place_country_landmarks(
        fin, names, props, PROP_TYPES, CELL,
        [(s, np.array(cell((x, y))) * CELL) for s, _, x, y in SITES] +
        [(s, np.array(cell(p)) * CELL) for s, p in FORMER_SITES.items()],
        trails, HUB_PROP_SCALE, SEED + 2033)
    # Forêt Potage's soup kitchen at its site (after the other sites, the woods' variety
    # and the countryside's landmarks: every other site, road, trail and prop stays
    # where it was; the plants under its pieces removed)
    props = dress_soup_forest(
        fin, props, PROP_TYPES, CELL,
        site_dressed(fin, "soup-forest"),
        trails, HUB_PROP_SCALE, SEED + 2035, pot=False)
    # Its circuit grown into a forest of giant carrots and broccoli trees, the great
    # pot on the knoll in the middle of its loop (potage_forest.py; after its former
    # site: every other site, road, trail and prop stays where it was; the plants
    # under its pieces and on its anti-gravity section removed)
    potage = next(c for c in CIRCUITS if c["id"] == "soup-forest")
    potage_zones = (circuit_features(potage) or {}).get("antiGravity", [])
    props = dress_potage_forest(
        fin, names, props, PROP_TYPES, CELL, potage, track_px(potage), potage_zones,
        trails, HUB_PROP_SCALE, SEED + 2730)
    # Its leek lamps and gourd lanterns along its track, its low log walls outside a
    # few corners, cabbages, leeks and pumpkins (potage_lights.py, after its forest:
    # the vegetables under a lamp or a wall removed); their light on the ground at
    # night, one box of the glow map
    props, potage_spots = dress_potage_lights(
        fin, props, PROP_TYPES, CELL, potage, track_px(potage), potage_zones,
        resample_px(data["roads"][ROADS.index([SOUP_ROAD, SOUP_BEND, SOUP_TRACK])]),
        HUB_PROP_SCALE, SEED + 2740)
    fin["glow_layers"].append(potage_light(potage_spots, CELL, GLOW_EXPOSURE, GLOW_MAX))
    # (its great pot's fire lighting the hearth at night: a box of its own on the glow
    # map, below the others)
    fin["glow_layers"].append(hearth_light(props, PROP_TYPES, CELL, GLOW_EXPOSURE,
                                           GLOW_MAX))
    # (its anti-gravity section's neon washing the ground beside it at night, as
    # Circuit Tina's: tina_ring.py's spots, no floodlight)
    fin["glow_layers"].append(flood_light([], PROP_TYPES, CELL, GLOW_EXPOSURE, GLOW_MAX,
                                          potage_zones))
    # Valhalla's hall of the fallen at its site (after the other dressed sites, the
    # woods and the countryside's landmarks: every other site, road, trail and prop
    # stays where it was; the plants under its pieces removed)
    props = dress_valhalla(
        fin, props, PROP_TYPES, CELL,
        site_dressed(fin, "valhalla"),
        trails, footprint_cells, HUB_PROP_SCALE, SEED + 2034)
    # Frost Peak's high-altitude station on the pass at its site (after the other
    # dressed sites: every other site, road, trail and prop stays where it was; the
    # plants under its pieces removed, the bowl's pines snowed under)
    props = dress_frost_peak(
        fin, names, props, PROP_TYPES, CELL,
        site_dressed(fin, "frost-peak"),
        trails, footprint_cells, HUB_PROP_SCALE, SEED + 2038)
    # (its lanterns and lit windows warming the snow at night: a light of its own on
    # the glow map, below the others)
    fin["glow_layers"].append(station_light(props, PROP_TYPES, CELL, GLOW_EXPOSURE,
                                            GLOW_MAX))
    # Neon Harbour's container port at its site (after the other dressed sites: every
    # other site, road, trail and prop stays where it was; the plants under its pieces
    # removed)
    props = dress_harbour(
        fin, props, PROP_TYPES, CELL,
        site_dressed(fin, "harbour"),
        trails, footprint_cells, FOOTPRINTS, HUB_PROP_SCALE, SEED + 2037)
    # (its floodlight masts lighting the quay and the yard's lanes at night: a light of
    # its own on the glow map, below the others)
    fin["glow_layers"].append(mast_light(props, PROP_TYPES, CELL, GLOW_EXPOSURE,
                                         GLOW_MAX))
    # Circuit Tina's venue along its track's start straight, and its flags and
    # billboards at its former site, the crossroads (after the other dressed sites:
    # every other site, road, trail and prop stays where it was; the plants under the
    # crossroads' pieces removed)
    tina = next(c for c in CIRCUITS if c["id"] == "tina")
    props = dress_tina(
        fin, props, PROP_TYPES, CELL,
        site_dressed(fin, "tina"),
        track_px(tina), tina["road_half"], start_px(tina),
        trails, HUB_PROP_SCALE, SEED + 2040)
    # (its floodlights lighting the track at night, its anti-gravity sections' neon
    # beside them: a box of its own on the glow map, below the others)
    fin["glow_layers"].append(flood_light(
        props, PROP_TYPES, CELL, GLOW_EXPOSURE, GLOW_MAX,
        (circuit_features(tina) or {}).get("antiGravity", [])))
    # Toit Néon's tower and its neon block at its site, on the city's edge (after the
    # other dressed sites: every other site, road, trail and prop stays where it was;
    # the plants under its pieces removed)
    props = dress_rooftop(
        fin, props, PROP_TYPES, CELL,
        # (no relief of its own, its pieces on their footings: its ground kept, the
        # city's flat lots, nothing to round off there anyway, soft_steps.py)
        site_dressed(fin, "rooftop-arena"),
        [resample_px(r) for r in data["roads"]], trails, footprint_cells, FOOTPRINTS,
        HUB_PROP_SCALE, SEED + 2043, arch=site_arch("rooftop-arena"))
    # (its tower's neon washing the ground round its foot at night, pink in front, cyan
    # behind: a box of its own on the glow map, below the others; the map made now)
    fin["glow_layers"].append(tower_light(props, PROP_TYPES, CELL, HUB_PROP_SCALE,
                                          GLOW_EXPOSURE, GLOW_MAX))
    # (its arena's lamps and neon lighting its deck at night: a box of its own, below
    # the others)
    fin["glow_layers"].append(night_glow(
        next(c for c in CIRCUITS if c["id"] == "rooftop-arena"), CELL, GLOW_EXPOSURE,
        GLOW_MAX))
    # (and its immense tower's at the arena: its faces' neon, its corners' strips and
    # its main door's canopy washing the ground round its foot; a box of its own,
    # after the deck's: the deck's light first where it shines)
    fin["glow_layers"].append(spire_light(props, PROP_TYPES, CELL, HUB_PROP_SCALE,
                                          GLOW_EXPOSURE, GLOW_MAX))
    # (Valhalla's braziers lighting the ground round them at night: a box of its own,
    # below the others)
    fin["glow_layers"].append(brazier_light(props, PROP_TYPES, CELL, GLOW_EXPOSURE,
                                            GLOW_MAX))
    # (Skjaldvik's campfire and braziers likewise, viking_village.py)
    fin["glow_layers"].append(village_light(props, PROP_TYPES, CELL, GLOW_EXPOSURE,
                                            GLOW_MAX))
    # Station orbitale's space centre round its launch base, at the desert road's end
    # (after the other dressed sites: every other site, road, trail and prop stays
    # where it was; the plants under its pieces removed)
    # (and its service trail to the pad, through its fence's opening: last of the trails)
    props, service = dress_orbital(
        fin, props, PROP_TYPES, CELL,
        # (no relief of its own, its pieces on their footings: its ground rounded off
        # like the rest, soft_steps.py; NOT kept: within SITE_KEEP round it lie the
        # desert's dunes, whose crests and feet came back angular, up to 18 px, a
        # faceted dune right in front of the pad, the slopes steeper, p95 9 -> 16 px
        # per cell; the pad and the centre stand on their footings either way)
        site_dressed(fin, "orbital-station", kept=False),
        [resample_px(r) for r in data["roads"]], trails, footprint_cells, FOOTPRINTS,
        HUB_PROP_SCALE, SEED + 2044)
    if service is not None:
        trails = trails + [service]
    # Visite Urbaine's sightseeing quarter in the city's lots round its site, on the
    # city's south-east edge (after the other dressed sites: every other site, road,
    # trail and prop stays where it was; the plants under its squares removed)
    props = dress_urban_tour(
        fin, props, PROP_TYPES, CELL,
        # (no relief of its own, its pieces on their footings: its ground kept, the
        # city's flat lots and squares; only a few points on the city's east edge, a
        # kilometre off, stay as laid, 5 px at most, soft_steps.py)
        site_dressed(fin, "urban-tour"),
        CITY_LOT, trails, footprint_cells, FOOTPRINTS, HUB_PROP_SCALE, SEED + 2047,
        arch=site_arch("urban-tour"))
    # (its strings of lights, bandstand, fountain and clock tower washing the squares'
    # paving warm at night: a box of its own on the glow map, below the others; the map
    # made now)
    fin["glow_layers"].append(square_light(props, PROP_TYPES, CELL, HUB_PROP_SCALE,
                                           GLOW_EXPOSURE, GLOW_MAX))
    # The hills' landmarks: stone watchtowers on the crests, a sakura temple on its
    # mound and its trail (last of the trails; after every site is dressed: every
    # other site, road, trail and prop stays where it was)
    props, trails = place_hill_landmarks(
        fin, names, props, PROP_TYPES, CELL,
        [(s, np.array(cell((x, y))) * CELL) for s, _, x, y in SITES] +
        [(s, np.array(cell(p)) * CELL) for s, p in FORMER_SITES.items()],
        trails, HUB_PROP_SCALE, SEED + 2052)
    # (the watchtowers' signal fires and the temple's stone lanterns warming the ground
    # round them at night: a box of their own each on the glow map, below the others;
    # the map made once the gala's garden is laid)
    fin["glow_layers"] += hill_lights(props, PROP_TYPES, CELL, GLOW_EXPOSURE, GLOW_MAX)
    # The tunnel under Frost Peak's pass: its approaches cut, its portals, its tube on
    # its own floor under the ground (after the hill landmarks: every other site, road,
    # trail and prop stays where it was; before the steps are rounded off: its cut and
    # strips kept as they are, fin["keep"])
    props, approaches, tunnels = lay_tunnel(
        fin, CELL, PROP_TYPES, props, [resample_px(r) for r in data["roads"]], A_ROAD,
        SEED + 2051)
    # Valhalla's gate: the tunnel of the underworld under its crater's wall (its
    # ground shaped with the crater, valhalla_gate.py): its flags, portals and tube,
    # its inner approach a road more (after the signposts: no crossroads of the
    # island's)
    gate_approaches = []
    if "hel_gate" in fin:
        props, gate_approaches, gate_tunnels = lay_gate(fin, CELL, PROP_TYPES, props,
                                                        A_ROAD)
        tunnels = tunnels + gate_tunnels
    # Valhalla's crater dressed (valhalla_decor.py; after its gate: every other site,
    # road, trail and prop stays where it was): the hall on its peak, low walls of
    # rune blocks where its track's edge falls to the lake, braziers burning green,
    # dragon posts, banners, runestones, dead trees, spirits; the braziers' light on
    # the ground at night one box of the glow map
    crater = next(c for c in CIRCUITS if c["id"] == "valhalla")
    # Its island lap's two passages (valhalla_detour.py; their ground and their
    # bridges' decks shaped with the crater): their tunnels through the peak, one
    # under the other, their flags, portals and tubes, their wooden bridges' spans
    props, detour_tunnels = lay_detour(fin, CELL, PROP_TYPES, props, crater)
    tunnels = tunnels + detour_tunnels
    # Gorge rouage's tunnel through its massif (gorge_track.py: its flags, its two
    # portals, the west one a gear round the mouth, its sections) and the low walls
    # along its track where a fall is a long way back
    props, gorge_tunnel = lay_gorge_tunnel(fin, CELL, PROP_TYPES, props)
    tunnels = tunnels + [gorge_tunnel]
    # Its back way in (gorge_back.py): the tunnel climbing from the end of the road
    # from the desert (laid with the late roads) up through the east plateau's flank,
    # its approaches cut, the rock over its tube raised where too thin, its portals and
    # sections leaning with its grade (the last of the tunnels: the others keep their
    # indexes)
    # (its road from the desert road first, by the island's road generator as the late
    # roads are laid: a profile never steeper than ROAD_GRADE, cut and filled, its
    # props removed; a ribbon among the approaches, not one of ROADS: no other road's
    # index, site, trail nor landmark moves)
    back_road = catmull_rom(GORGE_BACK)
    back_gone = lay_late_roads(fin, [back_road])
    props = [p for p in props if PROP_TYPES[p[0]] in ("birds", "butterflies") or
             not back_gone[min(H - 1, max(0, int(round(p[2] / CELL)))),
                           min(W - 1, max(0, int(round(p[1] / CELL))))]]
    props, back_approaches, back_tunnel, back_route, back_head = lay_gorge_back(
        fin, CELL, PROP_TYPES, props, A_ROAD, SEED + 4000, own=gorge_mask)
    tunnels = tunnels + [back_tunnel]
    back_approaches = [resample_px(back_road)] + back_approaches
    # Its copper mine (gorge_mine.py): its galleries under the rock between the two
    # arms, open under a roof, their mouth on the west arm's east bank, the bank there
    # at their floor, the face's strip; its pieces (after the back way: the last of
    # the tunnels, the others keep their indexes)
    props, mine_tunnels = lay_gorge_mine(fin, CELL, PROP_TYPES, props, SEED + 4100,
                                         own=gorge_mask)
    tunnels = tunnels + mine_tunnels
    props += gorge_walls(PROP_TYPES)
    # (the low wall between Lava Works' two twisted ribbons, lava_track.py)
    props += lava_walls(PROP_TYPES)
    props, crater_spots = dress_crater(
        fin, props, PROP_TYPES, CELL, crater, track_px(crater),
        (circuit_features(crater) or {}).get("antiGravity", []), HUB_PROP_SCALE,
        SEED + 2810)
    # (its track's runes glowing faintly at night, where its decal has them)
    crater_runes = rune_spots(crater, SEED + 2860)
    print("Valhalla's runes: %d glowing squares" % len(crater_runes))
    fin["glow_layers"].append(crater_light(crater_spots + crater_runes, CELL,
                                           GLOW_EXPOSURE, GLOW_MAX))
    # The half tunnels along the cliffs' roads: the rock cut over the road, open on the
    # void by an arcade (after the tunnel: every other site, road, trail and prop stays
    # where it was; the plants and walls under them removed)
    props, _ = lay_half_tunnels(
        fin, CELL, PROP_TYPES, props,
        [(cell((x, y))[0] * CELL, cell((x, y))[1] * CELL)
         for _, _, x, y in kept_places()],
        trails, ROAD_HALF, SEED + 2053)
    # The crystal waste's two trails from a fork inside it, to Jungle Volcanique (over
    # the jungle's river on a footbridge) and to Station orbitale, a signpost at the
    # fork (after the half tunnels, before the crossroads' signposts: every other site,
    # road, trail and prop stays where it was; the plants along them removed)
    props, crystal_paths = lay_crystal_trails(
        fin, CELL, names, PROP_TYPES, props,
        [(s, np.array(cell((x, y))) * CELL) for s, _, x, y in SITES],
        (A_WATER, A_BRIDGE), trails, SEED + 2680)
    trails = trails + crystal_paths
    # Lava Works' tunnel of the forges (volcano_crater.py): from the island's road at
    # the valley of forges' mouth through the crater's ring to its floor, its approaches
    # cut, its industrial portals and sooty sections (after the valley is dressed: its
    # relief as laid, the props on its cuttings removed; before the signposts: its
    # route one road more, its end on the floor leading to Lava Works' site, as the
    # rim road's end, the belvedere, does); the belvedere's and the plunge's parapets
    props, forge_approaches, forge_tunnel, forge_route = lay_forge_tunnel(
        fin, CELL, PROP_TYPES, props, [resample_px(r) for r in data["roads"]], A_ROAD,
        SEED + 7100)
    props = dress_volcano_crater(fin, CELL, PROP_TYPES, props, footprint_cells)
    # Its walls and rim dressed (lava_walls.py; its benches cut with the crater's
    # relief, its falls' pools with its lava): stacks and blast furnaces on the high
    # benches standing over the rim, lava falls from the corniche into their pools, the
    # east wall's gears, the pipe runs, workshops and workers on the corniche, gantry
    # cranes on the crest, scree on the wall's lowest slope; their light added to the
    # crater's (volcano_crater.py light). Its floor left to the race's track
    props = dress_lava_walls(fin, CELL, PROP_TYPES, props)
    # The rock arch over its track's tunnel 3 (lava_arch.py: step 2 of its project):
    # a spur of dark rock raised on the floor's east side, the tunnel bored level
    # through it, its portals and dark rock sections, its two ledges at the tunnel's
    # floor where the decks meet it (its tunnel the last of the tunnels, below)
    props, arch_tunnel = lay_lava_arch(fin, CELL, PROP_TYPES, props, SEED + 8200)
    # Its floor dressed round the track (lava_floor.py: step 4 of its project): the
    # grandstands, the timing tower, flags and lamp posts along the start straight,
    # the ore line's rails and wagons from the forges' tunnel to the depot under the
    # gears, welding robots by the trestles and under the high deck, the foreman robot
    # at the tunnel's mouth, ladles on the lake's banks, workshops and workers; their
    # light added to the crater's (volcano_crater.py light)
    props = dress_lava_floor(fin, CELL, PROP_TYPES, props)
    lava_site = [s for s, _, _, _ in SITES].index("lava-works")
    rim_end = resample_px(data["roads"][ROADS.index(LAVA_RIM)])[-1]
    # The crossroads' signposts, their arrows toward the sites the roads lead to (after
    # every site is dressed, the last trail laid and the tunnel bored, its approaches
    # and tube one road more: every other site, road, trail and prop stays where it
    # was; the plants under their posts removed)
    # (Gorge rouage's back way: its tunnel and approaches one road more, its head on
    # the plateau leading to the gorge's site: an arrow « Gorge rouage » up it)
    # (l'usine de robots : le bout de route de la porte de sa halle, robot_factory.py
    # way_line, une route de plus ; ses flèches vers la porte et non plus vers l'ancien
    # site au bout de la route, ~750 px au sud ; SITES garde l'ancien point pour le
    # reste)
    # (la Soirée de Gala de même : l'allée de la route à la cour du palais agrandi,
    # gala_palace.py way_line, une route de plus ; ses flèches vers la cour)
    sign_roads_px = [resample_px(r) for r in data["roads"]]
    factory_way = [tuple(p) for p in robot_factory.way_line(sign_roads_px)]
    factory_door = factory_way[-1]
    gala_way = [tuple(p) for p in gala_palace.way_line(sign_roads_px)]
    # (le Labo Toxique de même : le bout de route de la route du prélude à la porte de
    # son entrée, toxic_lab.py door_way ; ses flèches vers la porte)
    lab_way = [tuple(p) for p in toxic_lab.door_way(sign_roads_px)]
    entrances = {robot_factory.ID: factory_door, gala_palace.ID: gala_way[-1],
                 toxic_lab.ID: lab_way[-1]}
    props = place_signposts(
        fin, names, props, PROP_TYPES, CELL,
        sign_roads_px + [sum(approaches, []), back_approaches[0], back_route,
                         forge_route, factory_way, gala_way, lab_way],
        [(s, np.asarray(entrances[s], float) if s in entrances
          else np.array(cell((x, y))) * CELL) for s, _, x, y in SITES], trails,
        FOOTPRINTS, HUB_PROP_SCALE, SEED + 2049,
        road_places=[([s for s, _, _, _ in SITES].index("gorge"), back_head),
                     (lava_site, forge_route[-1]),
                     (lava_site, rim_end)])
    # The north mountain's places (alpine_north.py): the hermitage, the refuge, the
    # watchtower, the mine and the sheepfold on their platforms, a path each to the
    # nearest road or path (after the crossroads' signposts: every other site, road,
    # trail, post and prop stays where it was, no post at their paths' ends; the
    # plants under them and along the paths removed)
    props, alpine_paths = lay_alpine_north(fin, names, props, PROP_TYPES, CELL,
                                           SEED + 5100)
    trails = trails + alpine_paths
    # The north-west heights' places (highlands_west.py): the fox shrine, the
    # semaphore, the sawmill and the hot springs on their platforms, a path each to the
    # nearest road or path (after the north mountain's: the same way, nothing else
    # moves; the plants under them and along the paths removed); cherry groves in the
    # sakura hills' emptiest squares
    props, highlands_paths = lay_highlands_west(fin, names, props, PROP_TYPES, CELL,
                                                SEED + 5500, trails=trails)
    trails = trails + highlands_paths
    # The open lands' places (open_lands.py): the roadside diner and the planted cars
    # in the south desert, the guinguette and the apiary by the lake between Tina and
    # the Gala, the volcano observatory, a path each to the nearest road or path (the
    # same way, nothing else moves; the plants under them and along the paths removed)
    props, open_paths = lay_open_lands(fin, names, props, PROP_TYPES, CELL, SEED + 6000,
                                       trails=trails)
    trails = trails + open_paths
    # The pirates' hideout on the north-east coast (pirate_cove.py): its canal cut
    # from the sea into the north massif's flank, the landing at its head, the cave
    # in the cliff (an open tunnel under a roof, the last of the tunnels), its ship,
    # the ramp and a path to the nearest road or path (the same way: nothing else
    # moves; the props in the carved ground removed)
    props, pirate_paths, pirate_tunnels = lay_pirate_cove(
        fin, names, props, PROP_TYPES, CELL, SEED + 7000, trails=trails)
    trails = trails + pirate_paths
    tunnels = tunnels + pirate_tunnels
    # (Lava Works' tunnel of the forges: the last of the tunnels, the others keep
    # their indexes)
    tunnels = tunnels + [forge_tunnel]
    # (Lava Works' tunnel 3 under its rock arch: after it, the others keep their
    # indexes)
    tunnels = tunnels + [arch_tunnel]
    # Those places named where their paths leave the roads, the Mars of the
    # south-west's (« Plaine de Tharsis ») where the lookout's trail does: an arrow on
    # the post standing there, else a post of their own (after the open lands' paths,
    # the last: every other post, arrow, road, trail and prop stays where it was; the
    # plants under the new posts removed)
    sign_roads = [resample_px(r) for r in data["roads"]] + [sum(approaches, []),
                                                             back_approaches[0], back_route,
                                                             forge_route]
    props = sign_late_places(
        fin, names, props, PROP_TYPES, CELL, sign_roads,
        trails, [np.array(cell((x, y))) * CELL for _, _, x, y in SITES],
        FOOTPRINTS, HUB_PROP_SCALE, len(SITES), SEED + 6100)
    approaches = approaches + gate_approaches + back_approaches + forge_approaches + \
        [plunge_ribbon]
    # The city's quays: its banks raised into walls, bollards and railings on them
    # (after the signposts, before the steps are rounded off: every road, bridge,
    # trail, site and other prop stays where it was; Neon Harbour's port left alone
    # from its first quay's section south: the bay's shore between it and the river's
    # mouth a quay too)
    port_px = np.array(cell(HARBOUR_PORT)) * CELL
    props = lay_quays(fin, names, props, PROP_TYPES, CELL, footprint_cells, FOOTPRINTS,
                      HUB_PROP_SCALE,
                      [(*port_px, HARBOUR_REACH,
                        port_px[1] + HARBOUR_QUAY[0] - PORT_FREE)],
                      SEED + 2065)
    # Their waterfront: a paved promenade on the quays (the street decal's grass strip
    # painted), its lamps and benches, a breakwater at the foot of the walls facing
    # the open sea (right after the quays: every other prop stays where it was; the
    # small things on the paving removed)
    props = lay_promenade(fin, props, PROP_TYPES, CELL, FOOTPRINTS, HUB_PROP_SCALE,
                          SEED + 2067)
    # The relief's steps rounded off (after every site is dressed, before the footings:
    # the roads, trails, water, circuits, dressed sites, cliffs and big props' ground
    # stay as they were)
    soften_steps(fin, props, PROP_TYPES, CELL, trails, footprint_cells,
                 {**FOOTPRINTS, **RUIN_FOOTPRINTS}, HUB_PROP_SCALE)
    # The big solid props' footings: the ground levelled under those on a slope (last:
    # every prop, road and trail stays where it was)
    lay_footings(fin, props, PROP_TYPES, CELL, trails, footprint_cells,
                 {**FOOTPRINTS, **RUIN_FOOTPRINTS}, HUB_PROP_SCALE)
    # The streams: brooks from their sources down to the rivers and lakes (last: every
    # road, bridge, trail, site, circuit and prop off their beds stays where it was;
    # the ground changed round their new water only)
    props, fin["streams"] = lay_streams(
        fin, names, props, PROP_TYPES, CELL,
        [(s, np.array(cell((x, y))) * CELL) for s, _, x, y in SITES] +
        [(s, np.array(cell(p)) * CELL) for s, p in FORMER_SITES.items()],
        trails, approaches, footprint_cells, {**FOOTPRINTS, **RUIN_FOOTPRINTS},
        HUB_PROP_SCALE, A_WATER, SEED + 2054)
    # Soirée de Gala's French garden round its palace (with the dressed sites, but
    # laid last, after the streams: their search for sources walks round every
    # prop, so the garden laid before would reroute the streams near it; every other
    # site, road, trail and prop stays where it was, the ground untouched; the plants
    # under the garden removed; its ground painted by decals of its own)
    props = dress_gala_gardens(
        fin, props, PROP_TYPES, CELL,
        # (no relief of its own; recorded kept, but dressed after the steps are
        # rounded off: its ground is the rounded one either way, soft_steps.py)
        site_dressed(fin, "gala"),
        [resample_px(r) for r in data["roads"]], trails, footprint_cells,
        HUB_PROP_SCALE, SEED + 2056, arch=site_arch("gala"))
    # (its lanterns warming the gravel round them at night: a box of its own on the
    # glow map, below the others; the map made now)
    fin["glow_layers"].append(gala_light(props, PROP_TYPES, CELL, GLOW_EXPOSURE,
                                         GLOW_MAX))
    # (sa place : remplacée par la lumière du nouveau domaine, gala_palace.py)
    fin["gala_glow"] = len(fin["glow_layers"]) - 1
    # Retro City's park, pond and course round its site, in the city's empty lots and
    # along its streets (last of the dressed sites, after the streams and the steps'
    # rounding: every other site, road, trail, stream and prop stays where it was; the
    # plants and furniture on its lots removed; its pond's water and the street decal's
    # texels in its loop changed)
    props = dress_city_park(
        fin, props, PROP_TYPES, CELL, site_dressed(fin, "city"), CITY_LOT,
        CITY_BUILDINGS, [resample_px(r) for r in data["roads"]], trails, HUB_PROP_SCALE,
        A_WATER, SEED + 2061, arch=site_arch("city"))
    # Neon Harbour's security fence round its circuit's square, open where its spur
    # road comes in (last: every other site, road, trail and prop stays where it was;
    # the fence inside the square, on its dry ground)
    harbour_rows, harbour_cols = square_cells(
        next(c for c in CIRCUITS if c["id"] == "harbour"), CELL)
    props = fence_harbour(
        fin, props, PROP_TYPES, CELL,
        (harbour_cols.start * CELL, harbour_rows.start * CELL,
         (harbour_cols.stop - 1) * CELL, (harbour_rows.stop - 1) * CELL),
        trails, HUB_PROP_SCALE, SEED + 2063)
    # Toit Néon's climbing lanes up its tower's west face (last: their flat starts'
    # ground levelled at the tower's foot, the façades' sections across them taken out,
    # every prop in their corridors or on their ends removed; their folds written to
    # features.json from these heights, facade_climb.py)
    props = lay_climbs(fin, props, PROP_TYPES, CELL, CIRCUITS)
    # Gorge rouage's west wall (gorge_wall.py: step 5 of its project): the props under
    # its sheet's foot and on its lane's two flat ends removed (its fold is written to
    # features.json with the gorge's group, from the heights as exported)
    props, wall_gone = clear_gorge_wall(props, PROP_TYPES)
    print("gorge wall: %d props removed at its foot and on its lane's ends" % wall_gone)
    # Lava Works' furnace tower (lava_tower.py): the props on it, its forecourt, the
    # twisted ribbons' ridge and its wall's sheet's foot and ends removed; its blast
    # furnace and its cyan lamp posts (its fold and the ribbons' zone are written to
    # features.json from the heights as exported)
    props = dress_lava_tower(fin, CELL, PROP_TYPES, props)
    # The ground under the circuits' anti-gravity sections flat (their walls are meshes
    # of their own over it, hub-features.ts: no relief through them; Circuit Tina's
    # square is flat already, nothing changes)
    flattened = flatten_zones(fin["h"], CELL)
    if flattened:
        print("anti-gravity sections: %d ground points flattened" % flattened)
    # (Gorge rouage's path on the east plateau from its back way's head to the
    # Belvédère and the lacets' head, gorge_back.py: a trail's ribbon after the
    # approaches, no other road's index moves)
    props, plateau_path = gorge_plateau_path(props, PROP_TYPES)
    late_paths = [plateau_path]
    # Wukong's clearing in the sakura hills (bamboo_grove.py: chosen now, its trail
    # from the nearest road into it the last of the late paths, evened with the
    # others; its grove dressed with the bosses' arenas below)
    grove_sites = [(sid, np.array(cell((x, y))) * CELL) for sid, _, x, y in SITES] + \
        [(sid, np.array(cell(p)) * CELL) for sid, p in FORMER_SITES.items()] + \
        [(s["id"], (s["x"], s["y"])) for s in highlands_sites(fin["h"], CELL) +
         alpine_sites(fin["h"], CELL) + open_sites(fin["h"], CELL)]
    props, wukong_grove = plan_grove(
        fin, names, props, PROP_TYPES, CELL,
        [resample_px(r) for r in data["roads"]] + trails + approaches, grove_sites,
        SEED + 9100)
    if wukong_grove:
        late_paths.append(wukong_grove["path"])
    # Every road the engine knows (its ribbons, chunks.ts): the island's, the circuits'
    # tracks, the trails, the tunnel's approaches, the late paths
    all_roads = [resample_px(r) for r in data["roads"]] + circuit_roads + trails + \
        approaches + late_paths
    # (each road's half width, map px: the circuits' are wider; its style)
    road_halves = [26] * len(data["roads"]) + circuit_halves + \
        [TRAIL_HALF] * len(trails) + [26] * len(approaches) + \
        [TRAIL_HALF] * len(late_paths)
    road_styles = ["road"] * (len(data["roads"]) + len(circuit_roads)) + \
        ["trail"] * len(trails) + ["road"] * len(approaches) + ["trail"] * len(late_paths)
    # The water and lava under their ribbons' edges where they run beside them (a
    # circuit's lake reaching under its track's edge: Valhalla's;
    # Volcano Jungle's lava stream along its track at (24 640, 10 070)) filled at the
    # road's height, or the ribbon's edge dives to it (road_surface.py; the plants of
    # the water on it removed)
    embanked = embank_roads(fin["h"], fin["attrs"], CELL, all_roads, road_halves,
                            road_styles)
    for key in ("water", "sea", "lakes", "frozen", "lava"):
        if key in fin:
            fin[key] &= ~embanked
    fin["attrs"] &= np.where(embanked, ~(A_WATER | A_LAVA) & 0xff, 0xff).astype(np.uint8)
    wet_types = {PROP_TYPES.index(t) for t in ("lilypads", "reeds", "glowreed", "fish")}
    props = [p for p in props if not (p[0] in wet_types and embanked[
        min(H - 1, max(0, int(round(p[2] / CELL)))),
        min(W - 1, max(0, int(round(p[1] / CELL))))])]
    print("roads embanked: %d water and lava points under their ribbons filled" %
          embanked.sum())
    # Their ground smooth under their ribbons, no bump through the kart nor edge across
    # it (last of the relief: road_surface.py; the props laid on it as it is kept)
    moved, most, before, after, bent, unbent = even_roads(
        fin["h"], fin["attrs"], CELL, all_roads, road_halves, road_styles, props,
        PROP_TYPES, fin.get("walls_kept"))
    print("roads evened: %d points moved (up to %.1f px), their ribbons' worst gap "
          "%.1f px, now %.1f; rows bending over their limit %d, now %d" % (
              moved, most, before, after, bent, unbent))
    # (Gorge rouage's lanterns warming the ground round them at night: the
    # machinery's, the paddock's, the stands', the stone decks' parapets'; a box of
    # its own, the last: below the others)
    if not fin.get("gorge_lit"):
        fin["glow_layers"].append(gorge_light(CELL, GLOW_EXPOSURE, GLOW_MAX))
        fin["gorge_lit"] = True
    # (the Mars base's greenhouses and masts and its meteorite, the north mountain's
    # lanterns and its watchtower's fire, warming the ground round them at night: a
    # box of their own each, below the others; mars_base.py, alpine_north.py)
    if not fin.get("far_places_lit"):
        fin["glow_layers"].append(mars_light(CELL, GLOW_EXPOSURE, GLOW_MAX))
        fin["glow_layers"].append(alpine_light(props, PROP_TYPES, CELL, GLOW_EXPOSURE,
                                               GLOW_MAX))
        # (the open lands' diner and sign, guinguette bulbs, observatory: a box per
        # land, open_lands.py)
        fin["glow_layers"] += open_light(props, PROP_TYPES, CELL, GLOW_EXPOSURE, GLOW_MAX)
        # (the pirates' lanterns on their landing and at their cave's mouth,
        # pirate_cove.py)
        fin["glow_layers"].append(pirate_light(props, PROP_TYPES, CELL, GLOW_EXPOSURE,
                                               GLOW_MAX))
        fin["far_places_lit"] = True
    fin["glow_map"], fin["glow_boxes"] = glow_atlas(fin["glow_layers"])
    # The sites (their arches: hub-markers.ts) and every road the engine knows
    print("arches on their road: %s" % ", ".join(
        "%s (%d, %d) slid %d px" % ((sid,) + tuple(site_arch(sid)) + (ARCH_SLIDES[sid],))
        for sid in ON_THEIR_ROAD))
    sites = []
    for sid, label, x, y in SITES:
        # (Gorge rouage: a place, no race yet: no arch)
        kind = "arena" if sid.endswith("-arena") else \
            "village" if sid == "village" else "place" if sid == "gorge" else "race"
        # (a site moved onto its circuit: its start, its arch's point on the road kept
        # for its dressing only)
        cx, cy = cell((x, y) if sid in FORMER_SITES else SITES_ON_ROAD.get(sid, (x, y)))
        sites.append({"id": sid, "name": label, "kind": kind,
                      "x": int(round(cx * CELL)), "y": int(round(cy * CELL)),
                      "h": round(float(fin["h"][int(round(cy)), int(round(cx))]), 1),
                      # (entered by driving onto its teleport pad, hub-markers.ts)
                      **({"entry": "pad"} if sid in PAD_SITES else {}),
                      # (its doors taking the kart up to it and back down: Toit
                      # Néon's tower, circuits.py ROOF_SPIRE, hub-doors.ts)
                      **({"doors": fin["doors"][sid]} if sid in fin.get("doors", {})
                         else {})})
    # (Gorge rouage's race, « Cité rouage »: its arch over its start line; a race of
    # the island alone, not one of SITES: no road is drawn to it, nothing is dressed
    # round it, the last of the sites: the signposts' indexes hold; gorge_race.py)
    sites.append(gorge_race_site(fin["h"], CELL))
    # Frost Peak's and Patinoire Glacier's snow thinned out into the rock, their snowed
    # firs round them (once every road, trail and site is laid: every other prop stays
    # where it was; the arches and the run cleared after it)
    props = snow_fringe(fin, names, props, PROP_TYPES, CELL, all_roads, road_halves, sites,
                        SEED + 2130)
    # Nothing in the sites' arches nor in their passage (last: every other prop stays
    # where it was)
    props = clear_arches(props, sites, all_roads, road_halves, PROP_TYPES)
    # No plant nor stone through Frost Peak's nets and vaults (last: every other prop
    # stays where it was; the firs and rocks of its race and of the island alike)
    props = clear_run(props, PROP_TYPES, HUB_PROP_SCALE)
    # The tremplins over the deep rivers: a take-off ramp and a landing ramp facing it
    # (last of the relief: their ground raised to their decks; the plants under them
    # removed; every other road, site and prop stays where it was)
    # (switched off on 2026-12-11: the player will choose their spots and size)
    if RIVER_JUMPS:
        props, _ = lay_river_jumps(fin, names, [GROUND[n] for n in names], props,
                                   PROP_TYPES, CELL, A_WATER, A_BRIDGE, A_LAVA,
                                   SEED + 2710)
    # The fords of the three rivers (fords.py): a shallow band from bank to bank
    # every ~600 px, their banks cut down to a gentle slope (last of the relief: only
    # the ground and the plants in their bands change)
    props, ford_level, fords = lay_fords(
        fin, names, props, PROP_TYPES, [resample_px(r) for r in data["river_paths"]],
        CELL, SEED + 2750)
    hq = np.round(fin["h"] / HEIGHT_UNIT).astype(np.int16)
    attrs = fin["attrs"]
    # The falls' veils settled on the relief as written (waterfalls.py settle_falls:
    # placed early, the pools under them moved since; their mist and foam moved with
    # them onto the lower pool; the foam on their slopes removed)
    props, settled, unsettled, sunk, misted, cleared, foamed = settle_falls(
        hq * HEIGHT_UNIT, ((attrs & A_WATER) > 0) & ((attrs & (A_BRIDGE | A_LAVA)) == 0),
        props, PROP_TYPES, CELL)
    print("falls settled: %d veils moved onto their pools, %d off any step removed, "
          "%d foam patches on a slope removed; %d mist and %d foam patches moved to "
          "their veils' feet, %d mist patches with no pool removed" % (
              settled, unsettled, sunk, misted, foamed, cleared))
    # (a byte per point: up to 255 biomes, NO_BIOME kept for "none")
    assert len(names) < NO_BIOME and fin["biome"].min() >= 0, "too many biomes"
    biomes = fin["biome"].astype(np.uint8)
    shore = shore_field(fin)
    # The shallows the kart wades through (shallows.py): their depth levels in the
    # flags' bits 2..3, the wadeable water in the shore map's green
    wade = wade_levels(attrs, hq * HEIGHT_UNIT, fin["biome"], names, fin.get("quay"),
                       A_WATER, A_BRIDGE, A_LAVA, ford=ford_level)
    attrs = attrs | wade_bits(wade)
    fin["wade"] = wade
    print("shallows: %d wadeable water points (%d %% of the liquid water)" % (
        int((wade > 0).sum()), round(100 * (wade > 0).sum() / max(1, int(
            ((attrs & A_WATER) > 0).sum())))))
    # The animals in their biomes (wildlife.py: its own random numbers, once every
    # road, site, water and prop is where it stays: nothing else moves)
    props += place_wildlife(fin, names, props, PROP_TYPES, CELL, all_roads, road_halves,
                            sites, SEED + 2880)
    # The north mountain's yaks, wolves and eagles, and more ibex, hares and reindeer in
    # its empty corners (alpine_north.py: its own random numbers, after the others:
    # nothing else moves)
    props += alpine_wildlife(fin, names, props, PROP_TYPES, CELL, all_roads, road_halves,
                             sites + alpine_sites(fin["h"], CELL), SEED + 5101)
    # The north-west heights' foxes, reindeer, hares, ibex, wolves, yaks, eagle and owls
    # in its empty corners (highlands_west.py: its own random numbers, after the
    # others: nothing else moves)
    props += highlands_wildlife(fin, names, props, PROP_TYPES, CELL, all_roads,
                                road_halves, sites + alpine_sites(fin["h"], CELL) +
                                highlands_sites(fin["h"], CELL), SEED + 5501)
    # The open lands' scorpions, lizards, jerboas, foxes, butterflies and bats in their
    # empty corners, the guinguette lake's ducks (open_lands.py: its own random
    # numbers, after the others: nothing else moves)
    props += open_wildlife(fin, names, props, PROP_TYPES, CELL, all_roads, road_halves,
                           sites + open_sites(fin["h"], CELL), SEED + 6001)
    # The poorest biomes' pigeons, fire salamanders and giant snails, the desert's
    # jerboas and the forge valley's bats (biome_fauna.py: its own random numbers,
    # after the others: nothing else moves)
    props += biome_wildlife(fin, names, props, PROP_TYPES, CELL, all_roads, road_halves,
                            sites + open_sites(fin["h"], CELL), SEED + 6500)
    # The mushroom forest's treants strolling along their clear lanes (treant.py: its
    # own random numbers, after the others: nothing else moves)
    props += treants(fin, names, props, PROP_TYPES, CELL, all_roads, road_halves,
                     sites + open_sites(fin["h"], CELL), SEED + 6700)
    # The fords' marks on their banks (fords.py place_ford_marks: stakes with a
    # pennant, a cairn in the stony biomes; after the animals: they move nothing)
    props += place_ford_marks(fin, names, props, PROP_TYPES, fords, all_roads,
                              road_halves, CELL, SEED + 2890)
    # Les pentes nues autour des sommets : éboulis, névés, herbes rases (bare_slopes.py :
    # ses propres nombres au hasard, après les autres : rien d'autre ne bouge)
    stones = bare_slopes.place(fin, names, props, PROP_TYPES, CELL,
                               sites + open_sites(fin["h"], CELL) +
                               alpine_sites(fin["h"], CELL) +
                               highlands_sites(fin["h"], CELL), SEED + 2264)
    props += stones
    # The rocks and boulders on Lava Works' crater's walls on the heights as written
    # (lava_walls.py): those hanging off the steep slope removed
    props = settle_lava_rocks(props, PROP_TYPES, hq * HEIGHT_UNIT, CELL)
    # The props driven onto (platforms.py): their strips and surfaces, the jumps of
    # their own placed, their landings cleared (last of the props, on the heights as
    # written: every other prop stays where it was)
    props, platforms = lay_platforms(props, PROP_TYPES, hq * HEIGHT_UNIT, attrs, CELL,
                                     SEED + 2900)
    # The decks along curved lines (decks.py: Gorge rouage's lacets on trestles, its
    # north-east viaduct; Lava Works' lacets, high deck, landing, spiral and grated
    # deck, lava_track.py DECK_SPECS): their points, rails and piers on the heights as written;
    # the plants and rocks that would stand through them removed, nothing else moves
    props, decks = lay_decks(props, PROP_TYPES, hq * HEIGHT_UNIT, attrs, CELL,
                             SEED + 3100)
    # Gorge rouage's machinery, stands and paddock (gorge_works.py: step 6 of its
    # project), the wheel carrying the shortcut's planks under them: after the decks
    props = lay_gorge_works(props, PROP_TYPES, hq * HEIGHT_UNIT, attrs, CELL, decks,
                            SEED + 3400)
    # Its enriched decor (gorge_machines.py): the great gears on its cliffs, its pipes,
    # gantries, stacks, engines, boilers, valves and vents and their steam, off the
    # track, its decks and the wall's sheet: after the works (their tower and gear
    # block steam too)
    props = lay_gorge_machines(props, PROP_TYPES, hq * HEIGHT_UNIT, attrs, CELL,
                               SEED + 3700)
    # (the gorge's flanks' scree given back to the desert, once the wildlife is placed)
    fin["biome"] = paint_scree(fin["biome"], fin, names)
    biomes = fin["biome"].astype(np.uint8)
    # Its places and its animals (gorge_places.py: the hamlet, the spring, the
    # lookout, the foundry and the mill off the lap; marmots, dippers and falcons on
    # the biome as exported, off the track, its decks and the wall's sheet): last of
    # the props, nothing else moves (their sites added to island.json's last)
    props = lay_gorge_places(props, PROP_TYPES, hq * HEIGHT_UNIT, attrs, biomes, names,
                             decks, CELL, SEED + 3800)
    # Its sky (gorge_sky.py): the airship going round the canyon high over its rims,
    # moved in the shader, its foot the loop's centre on the machinery's terrace
    props = lay_gorge_sky(props, PROP_TYPES)
    # The wasteland's robots, jerboas, scorpions and lizards (mars_base.py: on the
    # biome as exported, off the roads, the water and the pieces; nothing else moves)
    props = lay_mars_fauna(props, PROP_TYPES, hq * HEIGHT_UNIT, attrs, biomes, names,
                           CELL, SEED + 5202)
    # The last signposts (signposts.py sign_forks_and_gorge): a small post at each fork
    # of the trails up to the late places, its arrows to each way's place, and Gorge
    # rouage's places named from the roads they are driven to from (last of the props,
    # after the gorge's places are laid: every other post, arrow and prop stays where
    # it was; the plants under the new posts removed)
    props = sign_forks_and_gorge(
        fin, names, props, PROP_TYPES, CELL, sign_roads, trails + late_paths,
        [np.array(cell((x, y))) * CELL for _, _, x, y in SITES],
        FOOTPRINTS, HUB_PROP_SCALE, len(SITES), SEED + 6200)
    # The bosses' arenas (boss_arenas.py: a flat clear disc in their biome, its ground
    # levelled, the props in it removed; its own random numbers: last of the props)
    boss_squares = []
    for spec in CIRCUITS:
        br, bc = square_cells(spec, CELL)
        boss_squares.append((bc.start * CELL, br.start * CELL, bc.stop * CELL,
                             br.stop * CELL))
    boss_h = hq * HEIGHT_UNIT
    props, boss_arenas = place_boss_arenas(props, PROP_TYPES, boss_h, attrs, biomes,
                                           names, sites, boss_squares, CELL,
                                           SEED + 6900,
                                           planned={"wukong": wukong_grove}
                                           if wukong_grove else {},
                                           trail_half=TRAIL_HALF, grove_seed=SEED + 9101,
                                           lantern_seed=SEED + 9103,
                                           glade_seed=SEED + 9700,
                                           aerie_seed=SEED + 16000)
    # (the grove's paper lanterns warming its clearing, its shrine and its trail at
    # night: a box of its own on the glow map, below the others; the map made again)
    if wukong_grove and not fin.get("grove_lit"):
        fin["glow_layers"].append(grove_light(props, PROP_TYPES, wukong_grove, CELL,
                                              GLOW_EXPOSURE, GLOW_MAX))
        fin["grove_lit"] = True
        fin["glow_map"], fin["glow_boxes"] = glow_atlas(fin["glow_layers"])
    # The talking characters (npcs.py: Brumaire by the hidden village's street, Lava
    # Works' foreman already laid; their own random numbers, last of the props:
    # nothing else moves, the small things under Brumaire taken away)
    props, npcs = place_npcs(props, PROP_TYPES, boss_h, attrs,
                             [resample_px(r) for r in data["roads"]], CELL, SEED + 8700)
    levelled = np.abs(boss_h - hq * HEIGHT_UNIT) > 1e-6
    fin["h"][levelled] = boss_h[levelled]
    hq = np.round(boss_h / HEIGHT_UNIT).astype(np.int16)
    # The hint steles by the roads (hint_steles.py: a flat spot by an island's road in
    # its biome, far from its animal's site, the plants under it removed; its own
    # random numbers: last of the props, on the ground as written)
    # (every site island.json lists: the places' too, the shrine its stele hints at)
    listed_sites = sites + gorge_place_sites(hq * HEIGHT_UNIT, CELL) + \
        [gorge_mine_site(hq * HEIGHT_UNIT, CELL)] + \
        mars_sites(hq * HEIGHT_UNIT, CELL) + alpine_sites(hq * HEIGHT_UNIT, CELL) + \
        highlands_sites(hq * HEIGHT_UNIT, CELL) + open_sites(hq * HEIGHT_UNIT, CELL) + \
        [pirate_site(hq * HEIGHT_UNIT, CELL)]
    props, hint_steles = place_hint_steles(
        props, PROP_TYPES, hq * HEIGHT_UNIT, attrs, biomes, names,
        [resample_px(r) for r in data["roads"]], all_roads, road_halves, listed_sites,
        CELL, SEED + 8600)
    # The bamboo grove's biome (bamboo_biome.py: a part of the sakura hills round
    # Wukong's clearing repainted, its cherry trees given way to bamboo; its own
    # random numbers, by place: last of the props, nothing else moves)
    if wukong_grove:
        bamboo_mask = bamboo_biome.zone(
            fin, names, wukong_grove, [(s["x"], s["y"]) for s in listed_sites],
            boss_squares, CELL, SEED + 9200)
        biomes = bamboo_biome.paint(fin, biomes, names, bamboo_mask)
        props = bamboo_biome.dress(props, PROP_TYPES, attrs, bamboo_mask, wukong_grove,
                                   all_roads, CELL, SEED + 9201)
        # (its discoveries on their platforms, the ground levelled under them)
        bamboo_h = hq * HEIGHT_UNIT
        props, bamboo_places = bamboo_biome.places(props, PROP_TYPES, bamboo_h, fin,
                                                   CELL)
        # (the Oratoire's garden: a path of stepping stones, a carp pond dug across it,
        # a footbridge; the pond's water, shore and shallows set in its window alone)
        props, pond, pond_deck, _ = bamboo_biome.garden(props, PROP_TYPES, bamboo_h,
                                                         fin, CELL)
        fin["h"] += bamboo_h - hq * HEIGHT_UNIT
        hq = np.round(bamboo_h / HEIGHT_UNIT).astype(np.int16)
        if pond.any():
            fin["water"] |= pond
            ys, xs = np.nonzero(pond)
            pad = 12
            sub = (slice(ys.min() - pad, ys.max() + pad + 1),
                   slice(xs.min() - pad, xs.max() + pad + 1))
            local = {k: v[sub] for k, v in fin.items()
                     if k in ("water", "deck", "quay", "bridge", "frozen") and
                     isinstance(v, np.ndarray) and v.shape[:2] == hq.shape}
            shore = shore.copy()
            shore[sub] = shore_field(local)
            a_sub = (attrs[sub] | np.where(pond[sub], A_WATER, 0)).astype(np.uint8)
            wade = wade_levels(a_sub & ~np.uint8(0x0c), hq[sub] * HEIGHT_UNIT,
                               fin["biome"][sub], names, None, A_WATER, A_BRIDGE,
                               A_LAVA)
            near_pond = ndimage.binary_dilation(pond[sub], iterations=pad // 2)
            a_sub = np.where(near_pond, (a_sub & ~np.uint8(0x0c)) | wade_bits(wade),
                             a_sub).astype(np.uint8)
            attrs = attrs.copy()
            attrs[sub] = a_sub
            fin["attrs"][sub] |= np.where(pond[sub], A_WATER, 0).astype(np.uint8)
            fin["wade"][sub] = np.where(near_pond, wade, fin["wade"][sub])
            # (the footbridge's deck: water under a deck, as the bridges')
            lay_walkway(fin, (A_WATER, A_BRIDGE), pond_deck, bamboo_h)
            attrs[pond_deck] |= A_WATER | A_BRIDGE
        props = bamboo_biome.fauna(props, PROP_TYPES, attrs, bamboo_mask, wukong_grove,
                                   all_roads, CELL, SEED + 9204)
    # The tundra (tundra_biome.py: the north-east taiga's upper edge and the rock band
    # under the snows repainted, its trees given way to a low plain; its own random
    # numbers, by place: last of the props, nothing else moves)
    tundra_mask = tundra_biome.zone(
        fin, names, [(s["x"], s["y"]) for s in listed_sites], boss_squares, CELL,
        SEED + 9300)
    biomes = tundra_biome.paint(fin, biomes, names, tundra_mask)
    props = tundra_biome.dress(props, PROP_TYPES, attrs, hq * HEIGHT_UNIT, tundra_mask,
                               all_roads, CELL, SEED + 9301)
    tundra_h = hq * HEIGHT_UNIT
    props, tundra_places = tundra_biome.places(props, PROP_TYPES, tundra_h, fin, CELL)
    fin["h"] += tundra_h - hq * HEIGHT_UNIT
    hq = np.round(tundra_h / HEIGHT_UNIT).astype(np.int16)
    props = tundra_biome.fauna(props, PROP_TYPES, attrs, tundra_mask, all_roads, CELL,
                               SEED + 9304)
    # The basalt coast (basalt_biome.py: the jungle's east shore under the volcano
    # raised into cliffs of basalt organ pipes, its trees given way to a salt heath;
    # its own random numbers, by place: last of the props, nothing else moves)
    basalt_mask = basalt_biome.zone(
        fin, names, [(s["x"], s["y"]) for s in listed_sites], boss_squares, CELL,
        SEED + 9400)
    biomes, basalt_ground = basalt_biome.paint(fin, biomes, names, basalt_mask, CELL,
                                               SEED + 9405)
    basalt_h = hq * HEIGHT_UNIT
    basalt_sea = basalt_biome.cliffs(basalt_h, fin, names, basalt_mask, CELL, SEED + 9401)
    props = basalt_biome.dress(props, PROP_TYPES, attrs, basalt_h, basalt_mask, basalt_sea,
                               all_roads, CELL, SEED + 9402)
    props, basalt_places = basalt_biome.places(props, PROP_TYPES, basalt_h, fin, names,
                                               basalt_sea, CELL, SEED + 9403)
    fin["h"] += basalt_h - hq * HEIGHT_UNIT
    hq = np.round(basalt_h / HEIGHT_UNIT).astype(np.int16)
    props = basalt_biome.fauna(props, PROP_TYPES, attrs, basalt_h, basalt_ground, basalt_sea,
                               CELL, SEED + 9404)
    # The island grown south (grow_south: EXTRA_ROWS of open sea under the frame, the
    # sandstone pillars' new land; every point above as it was): from here on, its
    # points' arrays ROWS x W
    fin, hq, attrs, biomes, shore = grow_south(fin, hq, attrs, biomes, shore)
    rows, cols = hq.shape
    # The sandstone pillars (sandstone_biome.py: a new land raised in the south-east's
    # sea, tied to the island by a sand isthmus south of Station orbitale; its gorges,
    # rivers, falls, buttes, pillars, rope bridges, road and trails; its own random
    # numbers, by place: last of everything, nothing else moves but the beach the
    # isthmus meets and the desert under its road)
    sand = sandstone_biome.build(
        fin, hq, attrs, biomes, shore, props, PROP_TYPES, names, all_roads, CELL,
        HEIGHT_UNIT, SEED + 9500, shore_field, wade_levels, wade_bits, ford_level)
    hq, attrs, biomes, shore, props = (sand[k] for k in ("hq", "attrs", "biomes",
                                                         "shore", "props"))
    for pts, half, style in sand["ways"]:
        all_roads.append(pts)
        road_halves.append(half)
        road_styles.append(style)
    decks = decks + sand["decks"]
    # The Azure Dragon's terrace on its plateau (boss_arenas.py, dragon_terrace.py: its
    # own random numbers; nothing moves but the plants on it)
    terrace_h = hq * HEIGHT_UNIT
    props, terrace = place_dragon_terrace(props, PROP_TYPES, terrace_h, attrs, CELL,
                                          SEED + 15000)
    levelled = np.abs(terrace_h - hq * HEIGHT_UNIT) > 1e-6
    fin["h"][levelled] = terrace_h[levelled]
    hq = np.round(terrace_h / HEIGHT_UNIT).astype(np.int16)
    boss_arenas = boss_arenas + [terrace]
    # The prelude's island (prelude_island.py: the small island where the game begins,
    # in the sea the second row opened south of the swamp, its basin ringed by
    # sandstone cliffs, its lessons, its guardian's arena, the tunnel under the sea to
    # the Belvedere's mound on the swamp's coast; its own random numbers, by place:
    # last of everything, nothing else moves but the coast under the mound and its road)
    pre = prelude_island.build(
        fin, hq, attrs, biomes, shore, props, PROP_TYPES, names, all_roads, CELL,
        HEIGHT_UNIT, SEED + 9600, shore_field, wade_levels, wade_bits, ford_level,
        write=os.path.realpath(out_dir) == os.path.realpath(os.path.join(
            os.path.dirname(os.path.abspath(__file__)), "..", "..", "src", "assets",
            "hub", "island1")))
    hq, attrs, biomes, shore, props = (pre[k] for k in ("hq", "attrs", "biomes",
                                                        "shore", "props"))
    for pts, half, style in pre["ways"]:
        all_roads.append(pts)
        road_halves.append(half)
        road_styles.append(style)
    tunnels = tunnels + pre["tunnels"]
    boss_arenas = boss_arenas + pre["arenas"]
    # The Kraken's cove (kraken_cove.py: its arena out at sea off the basalt coast, its
    # organs, its channel's buoys; its own random numbers, nothing else moves)
    props, kraken_arena = kraken_cove.build(props, PROP_TYPES, attrs, CELL, SEED + 14000)
    boss_arenas = boss_arenas + [kraken_arena]
    npcs = npcs + [pre["npc"]]
    # L'usine de robots (robot_factory.py : la grande halle au nord de la base
    # Tharsis, son circuit intégré en huit, son tablier sur pilotis, son décor ; en
    # dernier, rien d'autre ne bouge que la halle, sa porte et son bout de route) ; le
    # site de sa course sur sa ligne de départ (island.json seulement : SITES garde
    # l'ancien point, ses routes et ses panneaux)
    usine = robot_factory.build(fin, hq, attrs, biomes, props, PROP_TYPES, names,
                                all_roads, CELL, HEIGHT_UNIT, SEED + 9700)
    hq, attrs, biomes, props = (usine[k] for k in ("hq", "attrs", "biomes", "props"))
    for pts, half, style in usine["ways"]:
        all_roads.append(pts)
        road_halves.append(half)
        road_styles.append(style)
    decks = decks + usine["decks"]
    circuit_roads = circuit_roads + usine["map"]
    approaches = approaches + [usine["door"]]
    listed_sites = [usine["site"] if s["id"] == robot_factory.ID else s
                    for s in listed_sites]
    # La Soirée de Gala (gala_palace.py : le palais agrandi et son jardin à la
    # française au nord-est de la route, son circuit intégré, son décor ; l'ancien
    # palais et l'ancien jardin retirés ; en dernier, rien d'autre ne bouge) ; le
    # site de sa course sur sa ligne de départ (island.json seulement) ; la lumière
    # de ses lanternes, guirlandes et lustres à la place de celle de l'ancien jardin
    gala = gala_palace.build(fin, hq, attrs, biomes, props, PROP_TYPES, names,
                             all_roads, CELL, HEIGHT_UNIT, SEED + 9800)
    hq, attrs, biomes, props = (gala[k] for k in ("hq", "attrs", "biomes", "props"))
    for pts, half, style in gala["ways"]:
        all_roads.append(pts)
        road_halves.append(half)
        road_styles.append(style)
    # (la ligne droite du tapis rouge : une route large sans ruban, que l'arche de la
    # course enjambe : hub-markers.ts choisit la route large la plus proche)
    for pts in gala["hidden"]:
        fin["road_town"][len(all_roads)] = [[0, gala_palace.length(pts)]]
        fin["road_town_paths"][len(all_roads)] = pts
        all_roads.append(pts)
        road_halves.append(int(gala_palace.HALF))
        road_styles.append("road")
    circuit_roads = circuit_roads + gala["map"]
    approaches = approaches + [gala["door"]]
    listed_sites = [gala["site"] if s["id"] == gala_palace.ID else s
                    for s in listed_sites]
    if "gala_glow" in fin:
        fin["glow_layers"][fin["gala_glow"]] = gala_palace.light(
            props, PROP_TYPES, CELL, GLOW_EXPOSURE, GLOW_MAX)
        fin["glow_map"], fin["glow_boxes"] = glow_atlas(fin["glow_layers"])
    # La Forêt des Champignons (mushroom_forest.py : le domaine au sud-est de la forêt
    # de champignons lumineux, son circuit intégré (troncs creux, rebonds guidés,
    # toboggan, cascade, pont de bois), son décor ; en dernier, rien d'autre ne bouge
    # que le domaine et son allée ; la lumière des champignons retirés ôtée de celle
    # de la forêt) ; le site de sa course AJOUTÉ (il n'y en avait pas) ; la lumière de
    # son eau, de ses lanternes, de ses champignons
    champi = mushroom_forest.build(fin, hq, attrs, biomes, props, PROP_TYPES, names,
                                   all_roads, CELL, HEIGHT_UNIT, SEED + 9900)
    hq, attrs, biomes, props = (champi[k] for k in ("hq", "attrs", "biomes", "props"))
    # (sa mare, son ruisseau et son bassin en eau, le pont de bois au-dessus : la ligne
    # du rivage refaite autour)
    if champi["water"].any():
        ys, xs = np.nonzero(champi["water"] | champi["deck"])
        pad = 12
        sub = (slice(ys.min() - pad, ys.max() + pad + 1),
               slice(xs.min() - pad, xs.max() + pad + 1))
        local = {k: v[sub] for k, v in fin.items()
                 if k in ("water", "deck", "quay", "bridge", "frozen") and
                 isinstance(v, np.ndarray) and v.shape[:2] == hq.shape}
        shore = shore.copy()
        shore[sub] = shore_field(local)
    for pts, half, style in champi["ways"]:
        all_roads.append(pts)
        road_halves.append(half)
        road_styles.append(style)
    # (la ligne droite du départ : une route large sans ruban, l'enseigne de la course
    # la prend pour sa route : hub-markers.ts)
    for pts in champi["hidden"]:
        fin["road_town"][len(all_roads)] = [[0, mushroom_forest.length(pts)]]
        fin["road_town_paths"][len(all_roads)] = pts
        all_roads.append(pts)
        road_halves.append(int(mushroom_forest.HALF))
        road_styles.append("road")
    circuit_roads = circuit_roads + champi["map"]
    approaches = approaches + [champi["door"]]
    listed_sites = listed_sites + [champi["site"]]
    # (ajoutée à celle de la forêt là où elles se recouvrent : mushroom_forest.lay_light)
    mushroom_forest.lay_light(fin, mushroom_forest.light(props, PROP_TYPES, CELL,
                                                         GLOW_EXPOSURE, GLOW_MAX))
    fin["glow_map"], fin["glow_boxes"] = glow_atlas(fin["glow_layers"])
    # Le Labo Toxique (toxic_lab.py : la fosse sous un bunker au sud-ouest du
    # carrefour du labo, ses deux niveaux, son poison, sa spirale, ses passerelles, sa
    # paroi anti-gravité, son entrée ; l'ancien bâtiment retiré ; en dernier, rien
    # d'autre ne bouge) ; le site de sa course sur sa ligne de départ (island.json)
    labo = toxic_lab.build(fin, hq, attrs, biomes, props, PROP_TYPES, names,
                           all_roads, CELL, HEIGHT_UNIT, SEED + 9900)
    hq, attrs, biomes, props = (labo[k] for k in ("hq", "attrs", "biomes", "props"))
    for pts, half, style in labo["ways"]:
        all_roads.append(pts)
        road_halves.append(half)
        road_styles.append(style)
    decks = decks + labo["decks"]
    circuit_roads = circuit_roads + labo["map"]
    approaches = approaches + [labo["door"]]
    listed_sites = [labo["site"] if s["id"] == toxic_lab.ID else s
                    for s in listed_sites]
    # (sa lumière la nuit : les néons au-dessus de la piste, les cuves, le poison ; en
    # tête de la carte des lueurs, la seule dans le bunker — nulle hors de lui ; la
    # carte refaite après la mine)
    fin["glow_layers"].insert(0, toxic_lab.light(props, PROP_TYPES, labo["map"], CELL,
                                                 GLOW_EXPOSURE, GLOW_MAX))
    # La Mine de cristaux (crystal_mine.py : la butte de grès dans le désert, sa
    # caverne sous un plafond de dalles (aucun surplomb dans la carte de hauteurs),
    # son circuit intégré en montagnes russes sur tréteaux, sa rivière turquoise, ses
    # cristaux géants ; en dernier, rien d'autre ne bouge que la butte et son allée) ;
    # le site de sa course AJOUTÉ ; la lumière de ses cristaux, lanternes et rivière
    mine = crystal_mine.build(fin, hq, attrs, biomes, props, PROP_TYPES, names,
                              all_roads, CELL, HEIGHT_UNIT, SEED + 10000)
    hq, attrs, biomes, props = (mine[k] for k in ("hq", "attrs", "biomes", "props"))
    for pts, half, style in mine["ways"]:
        all_roads.append(pts)
        road_halves.append(half)
        road_styles.append(style)
    for pts in mine["hidden"]:
        fin["road_town"][len(all_roads)] = [[0, crystal_mine.length(pts)]]
        fin["road_town_paths"][len(all_roads)] = pts
        all_roads.append(pts)
        road_halves.append(int(crystal_mine.HALF))
        road_styles.append("road")
    decks = decks + mine["decks"]
    circuit_roads = circuit_roads + mine["map"]
    approaches = approaches + [mine["door"]]
    listed_sites = listed_sites + [mine["site"]]
    # (ses panneaux : une flèche au départ de son allée et sur le premier poteau de
    # chaque côté de la route ; son nom après ceux de Gorge rouage dans signNames,
    # signposts.py sign_new_places)
    props = sign_new_places(
        fin, names, props, PROP_TYPES, CELL, sign_roads,
        trails + late_paths, [np.array(cell((x, y))) * CELL for _, _, x, y in SITES],
        FOOTPRINTS, HUB_PROP_SCALE,
        len(SITES) + len(SIGN_PLACES) + len(LATE_PLACES) + len(GORGE_PLACES),
        [(crystal_mine.NAME, mine["door"])], SEED + 10100)
    fin["glow_layers"].append(crystal_mine.light(props, PROP_TYPES, CELL, GLOW_EXPOSURE,
                                                 GLOW_MAX))
    fin["glow_map"], fin["glow_boxes"] = glow_atlas(fin["glow_layers"])
    # Retro City puis la Visite Urbaine (retro_city.py, visite_urbaine.py : les deux
    # quartiers de la ville, leurs circuits intégrés dans leurs rues ; en dernier, rien
    # d'autre ne bouge que leurs domaines et leurs allées) ; les sites de leurs courses
    # sur leurs lignes de départ (island.json seulement) ; leurs panneaux ; la lumière
    # de leurs fenêtres, néons et lampadaires
    quarters = []
    for k, quarter in enumerate((retro_city, visite_urbaine)):
        q = quarter.build(fin, hq, attrs, biomes, props, PROP_TYPES, names, all_roads,
                          CELL, HEIGHT_UNIT, SEED + 10200 + 100 * k)
        hq, attrs, biomes, props = (q[k] for k in ("hq", "attrs", "biomes", "props"))
        for pts, half, style in q["ways"]:
            all_roads.append(pts)
            road_halves.append(half)
            road_styles.append(style)
        for pts in q["hidden"]:
            fin["road_town"][len(all_roads)] = [[0, crystal_mine.length(pts)]]
            fin["road_town_paths"][len(all_roads)] = pts
            all_roads.append(pts)
            road_halves.append(int(quarter.HALF))
            road_styles.append("road")
        circuit_roads = circuit_roads + q["map"]
        approaches = approaches + [q["door"]]
        listed_sites = [q["site"] if s["id"] == quarter.ID else s for s in listed_sites]
        quarters.append(q)
    props = sign_new_places(
        fin, names, props, PROP_TYPES, CELL, sign_roads,
        trails + late_paths, [np.array(cell((x, y))) * CELL for _, _, x, y in SITES],
        FOOTPRINTS, HUB_PROP_SCALE,
        len(SITES) + len(SIGN_PLACES) + len(LATE_PLACES) + len(GORGE_PLACES) + 1,
        [(retro_city.NAME, quarters[0]["door"]),
         (visite_urbaine.NAME, quarters[1]["door"])], SEED + 10400)
    for quarter in (retro_city, visite_urbaine):
        fin["glow_layers"].append(quarter.light(props, PROP_TYPES, CELL, GLOW_EXPOSURE,
                                                GLOW_MAX))
    fin["glow_map"], fin["glow_boxes"] = glow_atlas(fin["glow_layers"])
    # Le Vaisseau alien (alien_mothership.py : le vaisseau mère dans le ciel au-dessus
    # du site du crash, son hangar, son circuit sur un tablier en l'air, le rayon
    # tracteur depuis le cratère ; en dernier, rien d'autre ne bouge au sol que les
    # débris autour du cercle du rayon) ; le site de sa course sur sa ligne de départ,
    # en l'air (island.json seulement : SITES garde l'ancien point, ses routes et ses
    # panneaux ; plus de plot de téléportation)
    ship = alien_mothership.build(fin, hq, attrs, props, PROP_TYPES, CELL, HEIGHT_UNIT,
                                  SEED + 10200)
    props = ship["props"]
    decks = decks + ship["decks"]
    platforms = platforms + ship["platforms"]
    circuit_roads = circuit_roads + ship["map"]
    listed_sites = [ship["site"] if s["id"] == alien_mothership.ID else s
                    for s in listed_sites]
    # La Station orbitale (orbital_station.py : un volume d'espace caché très haut
    # au-dessus de la mer du sud-ouest, son circuit sur un tablier en l'air, ses
    # rubans : looping, spirale, route tordue ; en dernier, rien ne bouge sur l'île,
    # rien sur la carte) ; le site de sa course sur sa ligne de départ, en l'air
    # (island.json seulement : SITES garde l'ancien point à la base spatiale)
    orbit = orbital_station.build(props, PROP_TYPES, hq, attrs, CELL, HEIGHT_UNIT,
                                  SEED + 10300)
    props = orbit["props"]
    decks = decks + orbit["decks"]
    platforms = platforms + orbit["platforms"]
    listed_sites = [orbit["site"] if s["id"] == orbital_station.ID else s
                    for s in listed_sites]
    # La ville entière : ses trottoirs en relief, ses lignes nettes, son décalque réduit
    # aux aplats (city_sidewalks.py ; en dernier, avant d'écrire les
    # décors : rien d'autre ne bouge ; les allées des
    # deux quartiers y deviennent des boulevards, sans ruban : fin["road_town"])
    for quarter in quarters:
        for pts, _, _ in quarter["ways"]:
            n = all_roads.index(pts)
            fin["road_town"][n] = [[0, crystal_mine.length(pts)]]
            fin["road_town_paths"][n] = pts
    street_plan = city_sidewalks.build(
        fin, props, PROP_TYPES, FOOTPRINTS, all_roads, road_halves, road_styles,
        [toxic_lab.pit()], CELL)
    city_sidewalks.write(street_plan, out_dir)
    # La ville vivante (city_life.py : ses commerces, ses immeubles et ses lieux à la
    # place des bâtiments génériques, hors des deux quartiers ; en dernier, seuls les
    # décors de la ville changent)
    city_boxes = []
    for spec in CIRCUITS:
        cr, cc = square_cells(spec, CELL)
        city_boxes.append((cc.start * CELL, cr.start * CELL, cc.stop * CELL,
                           cr.stop * CELL))
    props = city_life.build(fin, hq, attrs, biomes, props, PROP_TYPES, names, all_roads,
                            CELL, HEIGHT_UNIT, city_boxes)
    fin["glow_layers"].append(city_life.light(props, PROP_TYPES, CELL, GLOW_EXPOSURE,
                                              GLOW_MAX))
    fin["glow_map"], fin["glow_boxes"] = glow_atlas(fin["glow_layers"])
    # Les chemins des maisons (house_paths.py : de chaque porte habitée hors de la ville
    # à la rue de son village ou à la route ; en dernier, rien d'autre ne bouge que les
    # plantes et les clôtures qu'ils traversent) : des routes de plus, les dernières
    lanes = house_paths.build(fin, hq, attrs, biomes, props, PROP_TYPES, names, all_roads,
                              road_halves, road_styles, CELL, HEIGHT_UNIT, SEED + 2262)
    props, hq = lanes["props"], lanes["hq"]
    # (sur la carte : les ruelles et les pistes, pas les sentiers de pas)
    house_ways = [pts for pts, half, _ in lanes["ways"]
                               if half > house_paths.FOOT_HALF]
    own_surfaces = {}
    for pts, half, surface in lanes["ways"]:
        own_surfaces[len(all_roads)] = surface
        all_roads.append(pts)
        road_halves.append(half)
        road_styles.append("trail")
    # La traversée des Cimes (mountain_trails.py : trois étapes entre les lieux de la haute
    # montagne) : des sentiers de plus, après ceux des maisons
    summits = mountain_trails.build(fin, hq, attrs, biomes, props, PROP_TYPES, names,
                                    listed_sites, all_roads, road_halves, road_styles,
                                    CELL, HEIGHT_UNIT, SEED + 2300)
    props, hq = summits["props"], summits["hq"]
    for pts, half, surface in summits["ways"]:
        own_surfaces[len(all_roads)] = surface
        all_roads.append(pts)
        road_halves.append(half)
        road_styles.append("trail")
        house_ways.append(pts)
    # L'arène du Colosse de givre (frost_arena.py : un grand sol plat au sud de la toundra,
    # ses rochers, son sentier depuis Skjaldvik, le dernier des chemins)
    frost = frost_arena.build(fin, hq, attrs, biomes, props, PROP_TYPES, names, CELL,
                              HEIGHT_UNIT, SEED + 17000)
    hq, biomes, props = (frost[k] for k in ("hq", "biomes", "props"))
    boss_arenas = boss_arenas + [frost["arena"]]
    all_roads.append(frost["way"][0])
    road_halves.append(frost["way"][1])
    road_styles.append("trail")
    house_ways.append(frost["way"][0])
    # The Lava Titan's crater (titan_crater.py: a small crater of its own at the volcano's
    # south foot, its lake of lava, its ledge, its breach and its trail; its own random
    # numbers, after every place and path: nothing else moves)
    titan = titan_crater.build(fin, hq, attrs, biomes, props, PROP_TYPES, names, CELL,
                               HEIGHT_UNIT, SEED + 19200)
    hq, attrs, biomes, props = (titan[k] for k in ("hq", "attrs", "biomes", "props"))
    boss_arenas = boss_arenas + [titan["arena"]]
    for pts, half, style in titan["ways"]:
        all_roads.append(pts)
        road_halves.append(half)
        road_styles.append(style)
        house_ways.append(pts)
    # La Grève aux Fantômes (ghost_beach.py : l'arène du Capitaine fantôme, sous le camp des
    # Nomades, son sable aplani, son sentier ; après tout le reste, son propre aléatoire)
    ghost = ghost_beach.build(fin, hq, attrs, biomes, props, PROP_TYPES, names, CELL,
                              HEIGHT_UNIT, SEED + 21000)
    hq, biomes, props = (ghost[k] for k in ("hq", "biomes", "props"))
    boss_arenas = boss_arenas + [ghost["arena"]]
    all_roads.append(ghost["way"][0])
    road_halves.append(ghost["way"][1])
    road_styles.append("trail")
    house_ways.append(ghost["way"][0])
    # Le Grand Canyon des Vents (wind_canyon.py : le relief d'un canyon à traverser en
    # planeur, au nord du canyon rouge, son sentier et sa bouche, après tout le reste)
    canyon = wind_canyon.build(fin, hq, attrs, biomes, props, PROP_TYPES, names, CELL,
                               HEIGHT_UNIT, SEED + 23000, all_roads)
    hq, biomes, props = (canyon[k] for k in ("hq", "biomes", "props"))
    for pts, half, style in canyon["ways"]:
        all_roads.append(pts)
        road_halves.append(half)
        road_styles.append(style)
        house_ways.append(pts)
    # Le Clos des Rocs (harvest_field.py : l'arène de la Moissonneuse, au sud des fermes de
    # l'est, son pré aplani, ses meules, son sentier ; après tout le reste)
    close = harvest_field.build(fin, hq, attrs, biomes, props, PROP_TYPES, names, CELL,
                                HEIGHT_UNIT, SEED + 28000)
    hq, props = close["hq"], close["props"]
    boss_arenas = boss_arenas + [close["arena"]]
    all_roads.append(close["way"][0])
    road_halves.append(close["way"][1])
    road_styles.append("trail")
    house_ways.append(close["way"][0])
    # Le Bassin de la Carpe (carp_falls.py : l'arène de la Carpe céleste au pied de la crête du
    # Sémaphore, sa falaise, sa chute, son bassin et le ruisseau qui donne sa source au grand
    # fleuve, son sentier ; après tout le reste, son propre aléatoire)
    carp = carp_falls.build(fin, hq, attrs, biomes, shore, props, PROP_TYPES, names, CELL,
                            HEIGHT_UNIT, SEED + 29000, shore_field, wade_bits)
    hq, attrs, biomes, shore, props = (carp[k] for k in ("hq", "attrs", "biomes", "shore",
                                                         "props"))
    boss_arenas = boss_arenas + [carp["arena"]]
    all_roads.append(carp["way"][0])
    road_halves.append(carp["way"][1])
    road_styles.append("trail")
    house_ways.append(carp["way"][0])
    # Les Pilotis de Brumevase (brumevase.py : la lagune du village sur pilotis du marais du
    # sud-ouest, ses sentiers, ses arbres, ses lumières ; après tout le reste, son propre
    # aléatoire : le village lui-même est posé par le jeu)
    fishers = brumevase.build(fin, hq, attrs, biomes, shore, props, PROP_TYPES, names, CELL,
                              HEIGHT_UNIT, SEED + 32000, shore_field, wade_bits)
    hq, attrs, biomes, shore, props = (fishers[k] for k in ("hq", "attrs", "biomes", "shore",
                                                            "props"))
    for pts, half, style in fishers["ways"]:
        all_roads.append(pts)
        road_halves.append(half)
        road_styles.append(style)
        house_ways.append(pts)
    fin["glow_layers"].append(brumevase.light(CELL, GLOW_EXPOSURE, GLOW_MAX))
    # La Foire aux Mille Ampoules (prairie_fair.py : la grande prairie du centre-sud, son sol
    # aplani, ses champs, ses fermes, ses chemins vers le village et vers la route du désert ;
    # après tout le reste, son propre aléatoire)
    fair = prairie_fair.build(fin, hq, attrs, biomes, props, PROP_TYPES, names, CELL,
                              HEIGHT_UNIT, SEED + 31000)
    hq, props = fair["hq"], fair["props"]
    for pts, half, style in fair["ways"]:
        all_roads.append(pts)
        road_halves.append(half)
        road_styles.append(style)
        house_ways.append(pts)
    fin["glow_layers"].append(prairie_fair.light(CELL, GLOW_EXPOSURE, GLOW_MAX))
    # Le Golf des Géants (giants_golf.py : le sol du mini-golf des karts dans la prairie de
    # l'ouest, ses trois chemins, les fermes, les mares, les haies tout autour ; après tout le
    # reste, son propre aléatoire : le golf lui-même est posé par le jeu)
    golf = giants_golf.build(fin, hq, attrs, biomes, shore, props, PROP_TYPES, names, CELL,
                             HEIGHT_UNIT, SEED + 33000, shore_field, wade_bits)
    hq, attrs, biomes, shore, props = (golf[k] for k in ("hq", "attrs", "biomes", "shore",
                                                          "props"))
    for pts, half, style in golf["ways"]:
        all_roads.append(pts)
        road_halves.append(half)
        road_styles.append(style)
        house_ways.append(pts)
    fin["glow_layers"].append(giants_golf.light(CELL, GLOW_EXPOSURE, GLOW_MAX))
    # Ixcalune, la cité perdue (ixcalune.py : le sol, le puits, l'allée pavée et les sentiers de
    # la cité de la jungle du centre-est ; après tout le reste, son propre aléatoire : la
    # pyramide et les ruines sont posées par le jeu)
    lost = ixcalune.build(fin, hq, attrs, biomes, shore, props, PROP_TYPES, names, CELL,
                          HEIGHT_UNIT, SEED + 34000, shore_field, wade_bits)
    hq, attrs, biomes, shore, props = (lost[k] for k in ("hq", "attrs", "biomes", "shore",
                                                         "props"))
    for pts, half, look in lost["ways"]:
        own_surfaces[len(all_roads)] = look
        all_roads.append(pts)
        road_halves.append(half)
        road_styles.append("trail")
        house_ways.append(pts)
    fin["glow_layers"].append(ixcalune.light(CELL, GLOW_EXPOSURE, GLOW_MAX))
    # L'Allée des Mille Toriis (torii_coast.py : la côte nord-ouest, son allée en terrasse, son
    # gué, la cour de sa pagode ; après tout le reste, son propre aléatoire : les portiques,
    # les rochers et les ponts sont posés par le jeu)
    torii = torii_coast.build(fin, hq, attrs, biomes, shore, props, PROP_TYPES, names, CELL,
                              HEIGHT_UNIT, SEED + 35000, shore_field, wade_bits)
    hq, attrs, shore, props = (torii[k] for k in ("hq", "attrs", "shore", "props"))
    for pts, half, style in torii["ways"]:
        all_roads.append(pts)
        road_halves.append(half)
        road_styles.append(style)
        house_ways.append(pts)
    fin["glow_layers"].append(torii_coast.light(CELL, GLOW_EXPOSURE, GLOW_MAX))
    # La côte est (east_coast.py : l'avion-cargo échoué dans la jungle, puis la Côte noire sous
    # le volcan ; après tout le reste, chacun son propre aléatoire : l'avion, les arches, le
    # phare et les geysers sont posés par le jeu)
    for lay, more in ((east_coast.cargo, 36000), (east_coast.black, 36100)):
        shored = lay(fin, hq, attrs, biomes, shore, props, PROP_TYPES, names, CELL, HEIGHT_UNIT,
                     SEED + more, shore_field, wade_bits)
        hq, attrs, biomes, shore, props = (shored[k] for k in ("hq", "attrs", "biomes", "shore",
                                                               "props"))
        for pts, half, style in shored["ways"]:
            all_roads.append(pts)
            road_halves.append(half)
            road_styles.append(style)
            house_ways.append(pts)
    fin["glow_layers"].append(east_coast.cargo_light(CELL, GLOW_EXPOSURE, GLOW_MAX))
    fin["glow_layers"].append(east_coast.black_light(CELL, GLOW_EXPOSURE, GLOW_MAX))
    # Le Grand Dormeur (sandworm.py : la cuvette du ver des sables dans le désert du centre, ses
    # deux lignes de dunes, ses oasis, ses pistes vers le caravansérail et le vaisseau écrasé ;
    # après tout le reste, son propre aléatoire : le ver et le campement sont posés par le jeu)
    sleeper = sandworm.build(fin, hq, attrs, biomes, shore, props, PROP_TYPES, names, CELL,
                             HEIGHT_UNIT, SEED + 37000, shore_field, wade_bits)
    hq, attrs, biomes, shore, props = (sleeper[k] for k in ("hq", "attrs", "biomes", "shore",
                                                            "props"))
    for pts, half, style in sleeper["ways"]:
        all_roads.append(pts)
        road_halves.append(half)
        road_styles.append(style)
        house_ways.append(pts)
    fin["glow_layers"].append(sandworm.light(CELL, GLOW_EXPOSURE, GLOW_MAX))
    # Hautebranche, le village perché (canopy_village.py : son sol, ses mares, ses sentiers et le
    # sous-bois de la forêt du centre ; après tout le reste, son propre aléatoire : les arbres
    # géants, les passerelles et les cabanes sont posés par le jeu)
    perched = canopy_village.build(fin, hq, attrs, biomes, shore, props, PROP_TYPES, names, CELL,
                                   HEIGHT_UNIT, SEED + 38000, shore_field, wade_bits)
    hq, attrs, biomes, shore, props = (perched[k] for k in ("hq", "attrs", "biomes", "shore",
                                                            "props"))
    for pts, half, style in perched["ways"]:
        all_roads.append(pts)
        road_halves.append(half)
        road_styles.append(style)
        house_ways.append(pts)
    fin["glow_layers"].append(canopy_village.light(CELL, GLOW_EXPOSURE, GLOW_MAX))
    # Le Relais des Quatre Vents (wind_relay.py : la terrasse, les allées et le parking du relais
    # du carrefour central, les quatre paysages autour ; après tout le reste, son propre
    # aléatoire : le grand poteau, l'auberge et la station sont posés par le jeu)
    relay = wind_relay.build(fin, hq, attrs, biomes, props, PROP_TYPES, names, CELL,
                             HEIGHT_UNIT, SEED + 39000, all_roads, road_halves)
    hq, biomes, props = (relay[k] for k in ("hq", "biomes", "props"))
    for pts, half, look in relay["ways"]:
        own_surfaces[len(all_roads)] = look
        all_roads.append(pts)
        road_halves.append(half)
        road_styles.append("trail")
        house_ways.append(pts)
    fin["glow_layers"].append(wind_relay.light(CELL, GLOW_EXPOSURE, GLOW_MAX))
    # Le Grand Planétaire du Bout du Monde (north_orrery.py : sa terrasse taillée dans le cap
    # rocheux du nord, ses pistes, ses cratères de météorites et la lande autour ; après tout le
    # reste, son propre aléatoire : la coupole, les planètes et l'anneau sont posés par le jeu)
    orrery = north_orrery.build(fin, hq, attrs, biomes, shore, props, PROP_TYPES, names, CELL,
                                HEIGHT_UNIT, SEED + 40000, shore_field, wade_bits)
    hq, attrs, biomes, shore, props = (orrery[k] for k in ("hq", "attrs", "biomes", "shore",
                                                           "props"))
    for pts, half, style in orrery["ways"]:
        all_roads.append(pts)
        road_halves.append(half)
        road_styles.append(style)
        house_ways.append(pts)
    fin["glow_layers"].append(north_orrery.light(CELL, GLOW_EXPOSURE, GLOW_MAX))
    # Le Grand Barrage des castors (beaver_dam.py : ses deux niveaux, l'étang, le ruisseau et son
    # gué, la clairière du saut, les sentiers, le bois coupé autour ; après tout le reste, son
    # propre aléatoire : le barrage, la gouttière, la hutte et les castors sont posés par le jeu)
    dam = beaver_dam.build(fin, hq, attrs, biomes, shore, props, PROP_TYPES, names, CELL,
                           HEIGHT_UNIT, SEED + 41000, shore_field, wade_bits)
    hq, attrs, biomes, shore, props = (dam[k] for k in ("hq", "attrs", "biomes", "shore",
                                                        "props"))
    for pts, half, style in dam["ways"]:
        all_roads.append(pts)
        road_halves.append(half)
        road_styles.append(style)
        house_ways.append(pts)
    fin["glow_layers"].append(beaver_dam.light(CELL, GLOW_EXPOSURE, GLOW_MAX))
    # La Plage du Château de sable (sand_castle.py : le sable aplani, les sillons du râteau, les
    # mares, les sentiers, la plage semée autour ; après tout le reste, son propre aléatoire : le
    # château, la pelle, la serviette et les vacanciers sont posés par le jeu)
    sand = sand_castle.build(fin, hq, attrs, biomes, shore, props, PROP_TYPES, names, CELL,
                             HEIGHT_UNIT, SEED + 42000, shore_field, wade_bits)
    hq, attrs, biomes, shore, props = (sand[k] for k in ("hq", "attrs", "biomes", "shore",
                                                         "props"))
    for pts, half, style in sand["ways"]:
        all_roads.append(pts)
        road_halves.append(half)
        road_styles.append(style)
        house_ways.append(pts)
    fin["glow_layers"].append(sand_castle.light(CELL, GLOW_EXPOSURE, GLOW_MAX))
    # Le Grand Orchestre des Grenouilles (frog_orchestra.py : la vase aplanie, la fosse et la mare
    # où l'on patauge, les sentiers, le marais semé autour ; après tout le reste, son propre
    # aléatoire : le chef, les musiciens, les tambours et le xylophone sont posés par le jeu)
    frogs = frog_orchestra.build(fin, hq, attrs, biomes, shore, props, PROP_TYPES, names, CELL,
                                 HEIGHT_UNIT, SEED + 43000, shore_field, wade_bits)
    hq, attrs, biomes, shore, props = (frogs[k] for k in ("hq", "attrs", "biomes", "shore",
                                                          "props"))
    for pts, half, style in frogs["ways"]:
        all_roads.append(pts)
        road_halves.append(half)
        road_styles.append(style)
        house_ways.append(pts)
    fin["glow_layers"].append(frog_orchestra.light(CELL, GLOW_EXPOSURE, GLOW_MAX))
    # (les pierres et les névés des pentes nues, hors des chemins posés depuis)
    props = bare_slopes.off_roads(props, stones, all_roads, road_halves)
    # Le revêtement de chaque route selon le milieu (road_surfaces.py : terre, empierrée,
    # pavés, asphalte), le sol creusé sous celles de terre
    surfaces = road_surfaces.build(all_roads, road_halves, road_styles, biomes, names, CELL,
                                   props, PROP_TYPES, own_surfaces)
    hq, hollow = road_surfaces.carve(hq, HEIGHT_UNIT, attrs, fin["circuit"], all_roads,
                                     road_halves, road_styles, surfaces, CELL,
                                     road_surfaces.flat_floors(
                                         props, PROP_TYPES,
                                         {**FOOTPRINTS, **RUIN_FOOTPRINTS,
                                          "caravanserai": (30, 30), "castle": (60, 60)},
                                         boss_arenas, HUB_PROP_SCALE))
    print("revêtements : %s ; le sol creusé de %.1f px au plus" % (
        road_surfaces.lengths(all_roads, surfaces), hollow))
    # Le terrain sous les tabliers (decks.py) : là où il les perçait d'un rien, ramené
    # juste dessous
    hq = under_decks(hq, decks)
    # L'éclairage des routes (road_lights.py : des luminaires propres à chaque milieu au
    # bord des routes et des chemins, leur lumière au sol ; en dernier, rien d'autre ne
    # bouge)
    lit = np.zeros((H, W))
    for glow_layer, box in fin["glow_layers"]:
        if glow_layer is None:
            continue
        gi, gj, gw, gh = box
        a0, b0, a1, b1 = max(gi, 0), max(gj, 0), min(gi + gw, W), min(gj + gh, H)
        lit[b0:b1, a0:a1] = np.maximum(
            lit[b0:b1, a0:a1],
            np.asarray(glow_layer)[b0 - gj:b1 - gj, a0 - gi:a1 - gi].max(axis=2))
    lights = road_lights.build(
        fin, hq * HEIGHT_UNIT, attrs, biomes, props, PROP_TYPES, names, all_roads,
        road_halves, road_styles, surfaces, decks, tunnels,
        # (ni dans les bâtiments et les fosses des circuits, ni au prélude)
        [robot_factory.HALL, *gala["halls"], *champi["halls"], toxic_lab.pit(),
         *mine["halls"], *quarters[1]["halls"], toxic_lab.entrance_box()[:4],
         crystal_mine.entrance_box()[:4], pre["prelude"]["box"], *prairie_fair.UNLIT, *wind_relay.UNLIT,
         *north_orrery.UNLIT, *beaver_dam.UNLIT, *sand_castle.UNLIT,
         *frog_orchestra.UNLIT],
        lit, CELL, SEED + 2263, street_kit.Streets(street_plan).edge)
    props = lights["props"]
    # Les bords de piste illisibles de nuit, les faisceaux des phares (night_marks.py)
    edges, edge_spots = night_marks.build(CIRCUITS, hq * HEIGHT_UNIT, attrs, props,
                                          PROP_TYPES, CELL)
    print("bords de piste : %d" % len(edges))
    lights["spots"] += edge_spots
    props = props + edges
    # Les autres animaux rares, tous les décors posés : leurs places, les sapins du yéti
    # (rare_fauna.py), puis leurs stèles (hint_steles.py) ; rien d'autre ne bouge
    data_roads = [resample_px(r) for r in data["roads"]]
    props, more_rares = rare_fauna_more(hq * HEIGHT_UNIT, attrs, props, PROP_TYPES, CELL,
                                        data_roads + trails + late_paths, SEED + 8510)
    props, more_steles = place_hint_steles(
        props, PROP_TYPES, hq * HEIGHT_UNIT, attrs, biomes, names, data_roads, all_roads,
        road_halves, listed_sites, CELL, SEED + 8610, MORE_STELES)
    hint_steles = hint_steles + more_steles
    fin["glow_map"], fin["glow_boxes"] = glow_atlas(
        fin["glow_layers"], road_lights.light(lights["spots"], (H, W), CELL,
                                              GLOW_EXPOSURE))
    print("luminaires des routes : %d (%s)" % (len(lights["spots"]), ", ".join(
        "%s %d" % c for c in sorted(lights["counts"].items(), key=lambda c: -c[1]))))
    # Le sous-bois de toute la jungle (jungle_floor.py : des bouquets et des clairières, le
    # dernier des décors, son propre aléatoire : rien d'autre ne bouge)
    props = jungle_floor.sow(
        props, PROP_TYPES, hq * HEIGHT_UNIT, attrs, biomes, names, fin["circuit"], all_roads,
        road_halves, [d["line"] for d in decks if "line" in d],
        [door for *_, door, _ in house_paths.homes(props, PROP_TYPES)],
        [spot[:2] for one in more_rares for spot in one["spots"]],
        [(a["x"], a["y"], a["radius"]) for a in boss_arenas], CELL, SEED + 34500)
    # La mise à l'échelle (world_scale.py, sa table world_scale.json : les personnages,
    # les bêtes et le mobilier trop grands ramenés à leur taille ; rien ne bouge)
    props = world_scale.apply(props, PROP_TYPES)
    props = props + night_marks.beams(props, PROP_TYPES)
    rcols, rrows = cols // REGION, rows // REGION
    for ry in range(rrows):
        for rx in range(rcols):
            jj = np.minimum(np.arange(ry * REGION, ry * REGION + REGION + 1), rows - 1)
            ii = np.minimum(np.arange(rx * REGION, rx * REGION + REGION + 1), cols - 1)
            with open(os.path.join(out_dir, "r%d-%d.bin" % (rx, ry)), "wb") as f:
                f.write(hq[np.ix_(jj, ii)].astype("<i2").tobytes())
                f.write(attrs[np.ix_(jj, ii)].astype(np.uint8).tobytes())
                f.write(biomes[np.ix_(jj, ii)].tobytes())
                f.write(shore[np.ix_(jj, ii)].astype(np.int8).tobytes())

    size = REGION * CELL
    per_region = {}
    for p in props:
        key = (min(rcols - 1, p[1] // size), min(rrows - 1, p[2] // size))
        per_region.setdefault(key, []).append(p)
    for ry in range(rrows):
        for rx in range(rcols):
            with open(os.path.join(out_dir, "r%d-%d.props.json" % (rx, ry)), "w") as f:
                json.dump(per_region.get((rx, ry), []), f, separators=(",", ":"))
    # The landmarks seen from afar (hub-landmarks.ts: drawn beyond the props' range):
    # [type, x, y, scale, rot, hue, ground height (px), biome]
    landmark_types = {PROP_TYPES.index(t) for t in LANDMARK_TYPES}
    landmark_bits = {PROP_TYPES.index(t): bits for t, bits in LANDMARK_VARIANTS.items()}
    landmarks = []
    for p in props:
        if p[0] in landmark_bits and not (len(p) > 5 and p[5] & landmark_bits[p[0]]):
            continue
        if p[0] in landmark_types:
            j = min(rows - 1, int(round(p[2] / CELL)))
            i = min(cols - 1, int(round(p[1] / CELL)))
            ground, biome = round(float(hq[j, i]) * HEIGHT_UNIT, 1), int(biomes[j, i])
            if PROP_TYPES[p[0]] in ("tunnel", "tunnelsection") and tunnels:
                # (on the floor of the tunnel whose axis is nearest, at its point along
                # it: Gorge rouage's back way climbs; its tube, no biome)
                ground = _axis_floor(min(tunnels, key=lambda t: _axis_distance(
                    t, p[1], p[2])), p[1], p[2])
                biome = NO_BIOME if PROP_TYPES[p[0]] == "tunnelsection" else biome
            landmarks.append([*p[:5], p[5] if len(p) > 5 else 0, ground, biome])
    with open(os.path.join(out_dir, "landmarks.json"), "w") as f:
        json.dump(landmarks, f, separators=(",", ":"))

    if fin["glow_map"] is not None:
        fin["glow_map"].save(os.path.join(out_dir, "glow.png"))
    minimap(data, fin, circuit_roads, trails + late_paths + house_ways, approaches,
            tunnels).save(os.path.join(out_dir, "minimap.png"))
    shore_map(fin).save(os.path.join(out_dir, "shore.png"))

    # The spawn: the village, facing the road leaving it eastward
    village = next(s for s in sites if s["id"] == "village")
    east = max((resample_px(r) for r in data["roads"] if
                np.hypot(*(np.array(resample_px(r)[0]) - [village["x"], village["y"]])) < 32),
               key=lambda r: r[min(8, len(r) - 1)][0])
    far = next(p for p in east if math.hypot(p[0] - village["x"], p[1] - village["y"]) > 300)
    direction = math.degrees(math.atan2(far[0] - village["x"], far[1] - village["y"])) % 360
    # The ground's decals: the circuits' own ground (their maps, turned; the island's
    # roads crossing a track's square drawn through it), the fields', the paths', the
    # streets', packed into atlas pages (decal_atlas.py)
    decal_pages, decal_entries = write_atlas(
        [decal_image(c, [(resample_px(r), 26) for r in data["roads"]], SEED + 2860)
         for c in CIRCUITS] + [gorge_decal(SEED + 3200)] + lava_decals(SEED + 8000) +
        [lava_arch_decal(SEED + 8200), lava_tower_decal(SEED + 8300)] +
        farm_decals(fin) +
        # (l'usine de robots : son sol peint, puis sa ligne de départ et sa grille
        # par-dessus, robot_factory.py)
        [robot_factory.floor_decal(), robot_factory.decal()] +
        # (la Soirée de Gala : le sol de son domaine, gala_palace.py)
        gala_palace.decals() +
        # (la Forêt des Champignons : le sol de son domaine, mushroom_forest.py)
        mushroom_forest.decals() +
        # (le Labo Toxique : sa ligne de départ et sa grille, toxic_lab.py)
        [toxic_lab.decal()] +
        # (la Mine de cristaux : le sol de sa caverne, ses planches, crystal_mine.py)
        crystal_mine.decals() +
        # (Wukong's bamboo grove's moss and forest floor, bamboo_grove.py: last)
        ([grove_decal(wukong_grove, SEED + 9102, TRAIL_HALF, TRAIL_COLOR)] if wukong_grove else []) +
        # (le sol peint de Retro City et de la Visite Urbaine : retro_city.py,
        # visite_urbaine.py)
        retro_city.decals() + visite_urbaine.decals(), out_dir)
    # The boost pads on the long empty roads' straights (last: nothing else moves;
    # their ground's height the exported one, boost_pads.py)
    pad_boxes = []
    for spec in CIRCUITS:
        pr, pc = square_cells(spec, CELL)
        pad_boxes.append((pc.start * CELL, pr.start * CELL, pc.stop * CELL,
                          pr.stop * CELL))
    boost_pads = place_boost_pads(
        all_roads, len(data["roads"]), road_town(fin, all_roads), hq * HEIGHT_UNIT,
        attrs, biomes, names.index("city"), pad_boxes,
        [(s["x"], s["y"]) for s in sites], tunnels, CELL, SEED + 2700)
    print("boost pads: %d (%s...)" % (len(boost_pads), ", ".join(
        "(%d, %d)" % tuple(p[:2]) for p in boost_pads[:4])))
    # The rare animals' places (rare_fauna.py: the white fox by its shrine; once every
    # prop is laid, which it only reads; its own random numbers)
    rare = rare_fauna(hq * HEIGHT_UNIT, attrs, props, PROP_TYPES, CELL,
                      [resample_px(r) for r in data["roads"]] + trails + late_paths,
                      sites + highlands_sites(hq * HEIGHT_UNIT, CELL), SEED + 8500) + \
        more_rares
    island = {
        "format": ISLAND_FORMAT,
        "id": "island1", "name": "Île n°1",
        "cell": CELL, "cols": cols, "rows": rows,
        "region": REGION, "regionCols": rcols, "regionRows": rrows,
        "heightUnit": HEIGHT_UNIT,
        "biomes": [{"id": n, "name": BIOME_LABELS[n], "color": export_color(BIOMES[n]),
                    "ground": GROUND[n]} for n in names],
        "roadColor": list(ROAD_COLOR), "roadGround": 1.0,
        "bridgeColor": list(BRIDGE_COLOR), "lavaColor": list(LAVA_COLOR),
        "waterColor": list(WATER_COLOR), "iceColor": list(ICE_COLOR),
        # (Gorge rouage's places last, the north mountain's after them: `unsigned`,
        # `quiet`, nothing else read them)
        # (the Mars places' too, mars_base.py; the pirates' hideout's, pirate_cove.py:
        # listed_sites, before the hint steles)
        "sites": listed_sites,
        # (the places named on the signposts that are not sites: after the sites; the
        # late places' after them, sign_late_places; Gorge rouage's last,
        # sign_forks_and_gorge)
        "signNames": [name for _, name, _ in SIGN_PLACES + LATE_PLACES + GORGE_PLACES] +
        # (la Mine de cristaux, faite en dernier : crystal_mine.py, sign_new_places)
        [crystal_mine.NAME] +
        # (Retro City, la Visite Urbaine : leurs allées, sign_new_places)
        [retro_city.NAME, visite_urbaine.NAME],
        "spawn": {"x": village["x"], "y": village["y"], "direction": round(direction)},
        "roads": all_roads,
        # The circuits' own ground (their maps, turned)
        # (the island's roads crossing a track's square drawn through its ground)
        "decals": decal_entries,
        "decalPages": decal_pages,
        # The farms' sown plots: their crops grown in relief along their painted rows
        # near the kart (farms.py, hub-crops.ts)
        "fields": fin.get("farm_fields", []),
        # The glowing mushrooms' and crystals' light (a pixel per cell over each box,
        # stacked in one image: glow_atlas)
        **({"glow": {"image": "glow.png", **fin["glow_boxes"]}}
           if fin["glow_map"] is not None else {}),
        # (each road's half width, map px: the circuits' are wider)
        "roadHalves": road_halves,
        # (each road's style: the dirt trails drawn in their own colour, trails.py)
        "roadStyles": road_styles,
        # (le revêtement le long de chaque route : [[px, 1 terre .. 2 pavés .. 3
        # asphalte]...], null : une piste de course ; road_surfaces.py, chunks.ts)
        "roadSurfaces": surfaces,
        # (each road's stretches through the town, px along it: the city's avenues
        # painted on the streets' decal, no ribbon drawn there; city_streets.py)
        "roadTown": road_town(fin, all_roads),
        "trailColor": list(TRAIL_COLOR),
        # The tunnels: each its axis from portal to portal (a, b: x, y, its floor's
        # height, map px), the kart's lane's half width and the tube's (tunnels.py)
        "tunnels": tunnels,
        # The lakes of another tint (hub-water.ts): Valhalla's crater's, a spectral
        # green (its square: the only water there)
        # (and Gorge rouage's torrent, a clear blue green: its water's boxes, gorge.py;
        # `glow`: the crater's lake's light at night)
        "waterTints": [{"x": c["x0"], "y": c["y0"], "width": map_size(c),
                        "height": map_size(c), "color": list(c["crater"]["lake_tint"]),
                        "glow": True}
                       for c in CIRCUITS if "lake_tint" in c.get("crater", {})] +
        gorge_tints(fin) +
        # (la rivière souterraine de la Mine de cristaux, turquoise : crystal_mine.py)
        [mine["tint"]],
        # The boost pads: [x, y, their way (degrees, map px), the ground's height at
        # their back and front ends] (boost_pads.py, hub-boost.ts)
        "boostPads": boost_pads,
        # The bosses' arenas: their floor's middle, its radius (px), the kart's way in,
        # the notebook's zone that unlocks them (boss_arenas.py, hub-boss.ts)
        "bosses": boss_arenas,
        # The hint steles: their id, the species they hint at, their foot (map px), the
        # way they face (degrees, the props'); hint_steles.py, hint-steles.ts
        "hintSteles": hint_steles,
        # The props driven onto: strips from a to b (x, y, height, map px), half
        # their driven width, their rims; surfaces, their heights on a grid
        # (platforms.py, hub-platforms.ts)
        "platforms": platforms,
        # The decks along curved lines: their centre line's points (x, y, height),
        # half their width, their rails' stretches, their piers' feet (decks.py,
        # hub-platforms.ts, hub-decks.ts)
        "decks": decks,
        # (les grandes halles sous un toit : pas de pluie, pas de caméra de cinéma ;
        # robot_factory.py)
        "halls": [[int(v) for v in robot_factory.HALL]] + gala["halls"] +
        champi["halls"] + [toxic_lab.pit()] + mine["halls"] +
        quarters[1]["halls"],
        # (les fosses sous le niveau de la mer : la mer n'y est pas dessinée ; la lave
        # d'une autre teinte : le poison du Labo Toxique, toxic_lab.py)
        "pits": [toxic_lab.pit()],
        # (la mer pas dessinée au-dessus de la fosse du labo et de sa rampe, hub-water.ts ;
        # ni au-dessus du tunnel du prélude, la caméra dedans)
        "dryBox": toxic_lab.dry_box(),
        # (les abords d'un site de course où le HUD affiche son nom plutôt que celui du
        # biome : la rampe de l'entrée du labo, « Labo Toxique » et pas « Ville » ;
        # hub.service.ts zoneName)
        "siteBoxes": [toxic_lab.entrance_box(), crystal_mine.entrance_box()],
        "seaPassages": [pre["passage"]],
        "lavaTints": [toxic_lab.lava_tint()],
        # (les cavernes sous terre : le soleil n'y entre pas, leurs lanternes les
        # éclairent ; crystal_mine.py, hub-lamps.ts)
        "caves": crystal_mine.caves(),
        # (le vaisseau mère dans le ciel au-dessus du crash : sa coque, son hangar, son
        # rayon tracteur, le socle du téléporteur ; alien_mothership.py,
        # hub-mothership.ts)
        "mothership": ship["mothership"],
        # (la Station orbitale, cachée : son carré, ses hauteurs, sa plate-forme, son
        # téléporteur de retour, ses repères ; orbital_station.py, hub-station.ts)
        "station": orbit["station"],
        # The raised arenas' towers (Toit Néon's): their middle, their deck's reach
        # (px, a square) and the ground round them (px), left out of the coarse relief
        # (chunks.ts: a coarse facet would carry the deck's walls far out, hiding the
        # tower's model seen afar)
        "towers": [[round(cx), round(cy), round(reach), round(ground, 1)]
                   for cx, cy, reach, ground in raised_towers(fin["h"], CELL)],
        # The rare animals' places: [{species, spots: [[x, y, turn], ...]}] (map px,
        # degrees; rare_fauna.py, hub-rare-fox.ts)
        "rareFauna": rare,
        "rivers": [resample_px(r) for r in data["river_paths"]],
        # The big rivers' fords: [x, y, the stream's way there (degrees), the water's
        # width (px), the river's index] (fords.py)
        "fords": fords,
        "propTypes": PROP_TYPES,
        # The talking characters: their foot, their head's height, the kart's view
        # point, their name and lines (npcs.py, hub-talk.ts)
        "npcs": npcs,
        # The prelude's island: its box, its start, its mentor, its arenas, its tunnel's
        # gate and exit, its belvedere (prelude_island.py, hub/prelude/)
        "prelude": pre["prelude"],
        "minimap": "minimap.png", "minimapScale": 32,
        # (the big map's squares: painted_map.py, run after)
        "mapTiles": "map/index.json",
        "shore": "shore.png", "shoreStride": SHORE_STRIDE,
        "shoreScale": SHORE_SCALE,
    }
    with open(os.path.join(out_dir, "island.json"), "w", encoding="utf-8") as f:
        json.dump(island, f, ensure_ascii=False, separators=(",", ":"))
    # (the laid circuits' traps and belts, on the island: features.json; Frost Peak's
    # banks too steep to drive walled as in its race, clear of the island's own roads)
    feature_roads = list(zip(
        [resample_px(r) for r in data["roads"]] + trails + approaches + late_paths,
        [26] * len(data["roads"]) + [TRAIL_HALF] * len(trails) + [26] * len(approaches) +
        [TRAIL_HALF] * len(late_paths)))
    # (and Gorge rouage's cliffs too steep to climb: no circuit, a group of its own)
    gorge_group = gorge_features(hq * HEIGHT_UNIT, biomes, names, CELL, feature_roads,
                                 decks)
    if gorge_group:
        # (its west wall: the anti-gravity sheet folded up its face, gorge_wall.py)
        gorge_group["antiGravity"] = [gorge_wall_fold(hq * HEIGHT_UNIT, CELL)]
    # (Lava Works' twisted ribbon's zone on its ridge and its furnace tower's wall,
    # lava_tower.py: a group of their own, the circuit's id; its dangers, the pouring
    # ladles, the spouts, the chimney's bombs: lava_hazards.py, another group)
    write_features(out_dir, heights=fin["h"], cell=CELL, roads=feature_roads,
                   more=[gorge_group, lava_tower_group(hq * HEIGHT_UNIT, CELL),
                         lava_hazards_group(), robot_factory.group(),
                         # (la Soirée de Gala : ses serveurs qui circulent)
                         gala_palace.group(),
                         # (la Forêt des Champignons : le courant du toboggan, les
                         # rebonds guidés ; mushroom_forest.py)
                         mushroom_forest.group_from(hq * HEIGHT_UNIT, CELL),
                         toxic_lab.group(hq * HEIGHT_UNIT, CELL),
                         # (le Vaisseau alien : son rayon tracteur et sa descente)
                         alien_mothership.group(hq * HEIGHT_UNIT, CELL),
                         alien_mothership.dangers(),
                         # (la Station orbitale : son téléporteur de retour, ses
                         # rubans)
                         orbital_station.group(alien_mothership.teleporter_back())])
    # (the circuits raced on the island itself, under a dome: their race in the
    # island's frame, races.json, circuit_races.py)
    write_races(out_dir)
    # (the arenas' battles played on the island itself: arenas.json, arena_battles.py)
    write_arenas(out_dir)
    # The places' names (the big map's and the notebook's: island-places.ts), read back
    # from what was just written (place_names.py, its own random numbers: SEED + 2100);
    # only for the game's own island, not an export elsewhere
    import place_names
    if os.path.realpath(out_dir) == os.path.realpath(place_names.DEFAULT_DIR):
        place_names.write(out_dir)

    counts = np.bincount([p[0] for p in props], minlength=len(PROP_TYPES))
    print("props: %d (%s)" % (len(props), ", ".join(
        "%s %d" % (t, c) for t, c in zip(PROP_TYPES, counts))))
    print("falls: %s" % ", ".join("(%d, %d) %d px" % f for f in falls))
    print("roads cut/filled up to %.0f px to keep a %.0f%% grade" % (
        fin["max_cut"], ROAD_GRADE * 100))
    print("water %d, road %d, bridge %d, lava %d points; banks raised %d, lowered %d; "
          "heights %.0f..%.0f px; spawn %s" % (
              fin["water"].sum(), fin["road"].sum(), fin["bridge"].sum(),
              fin["lava"].sum(), fin["raised"], fin["lowered"], fin["h"].min(), fin["h"].max(),
              island["spawn"]))
    return fin, props


def main():
    parser = argparse.ArgumentParser()
    root = os.path.dirname(os.path.abspath(__file__))
    parser.add_argument("--out", default=os.path.join(root, "out"))
    parser.add_argument("--export", nargs="?", metavar="DIR",
                        const=os.path.join(root, "..", "..", "src", "assets", "hub",
                                           "island1"),
                        help="also write the runtime data (default DIR: "
                             "src/assets/hub/island1)")
    args = parser.parse_args()
    os.makedirs(args.out, exist_ok=True)
    data = generate()
    render(data, args.out)
    if args.export:
        export(data, os.path.normpath(args.export))
    h = data["height"]
    print("land %.0f%%, max height %.0f px, rivers %d cells, lakes %d cells" % (
        data["land"].mean() * 100, h.max() * HEIGHT_MAX,
        data["rivers"].sum(), data["lakes"].sum()))


if __name__ == "__main__":
    main()
