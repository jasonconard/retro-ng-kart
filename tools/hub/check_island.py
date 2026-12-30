"""
Checks the exported island (src/assets/hub/island1) for the artifacts that slipped
through before: height spikes (a point far from its neighbours: a giant column), bridge
decks or water far too high, bridges not level or stepping onto their ramps, props standing in the water or on a road, big props whose feet
float (footings.py), plants and stones through a circuit's solid pieces
(frost_run.py), a wall of a circuit with nothing to see (Frost Peak's walls and banks,
tools/check_frost_walls.py), props in a site's arch, its passage or through a pillar, an arch
off its road's centreline or a pillar on another road (arches.py), props of an
unknown type, biomes out of the island's list, missing files, Gorge rouage's mine (gorge_mine.py), a tunnel's tube under too
little ground or its mouths off its floor (tunnels.py), the city's streets running
into the water, joined to no road or stopping short of one (check_streets.py), a
signpost's destination lost (signposts.py, SIGNPOST_SITES), a road's ribbon off the
ground the kart rolls on (road_surface.py: bumps) or its slope breaking at a row (a
dihedral across it: kinks), Lava Works' valley of forges' lava cut
in pieces or its pieces in the lava (forge_valley.py), a fall's veil in the air over its
cliff or its pool (waterfalls.py settle_falls), a big river's stretch with no ford
where one could be or a ford not waded from bank to bank (fords.py), a narrow
watercourse deep (shallows.py narrow_water), land the game's chunks leave undrawn
(chunks.ts chunkSpans: a trench between two chunks); lists the ground's straight
steps (the squares' sides laid on the relief). Prints a report; exits 1 when something is beyond the tolerances (the
night's polishing runs it after each round).

usage: .venv/bin/python tools/hub/check_island.py [island dir] [--json]
"""

import json
import math
import os
import re
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

import house_paths
import night_marks
import road_lights
from arches import arch_faults, in_arches
from boost_pads import pad_faults
from platforms import platform_faults
from decks import deck_faults
from gorge_track import check as check_gorge_track
from lava_track import check as check_lava_track
from lava_tower import check as check_lava_tower
from gorge_works import check as check_gorge_works
from gorge_machines import check as check_gorge_machines
from gorge_places import check as check_gorge_places
from mars_base import check as check_mars_base
from alpine_north import check as check_alpine_north
from north_relief import check as check_north_relief
from highlands_west import check as check_highlands_west
from rare_fauna import check as check_rare_fauna
from open_lands import check as check_open_lands
from biome_fauna import check as check_biome_fauna
from treant import check as check_treants
from hint_steles import check as check_hint_steles
from bamboo_grove import check as check_bamboo_grove
from bourbeux_glade import check as check_bourbeux_glade
from kraken_cove import check as check_kraken_cove
from dragon_terrace import check as check_dragon_terrace
from eagle_aerie import check as check_eagle_aerie
from frost_arena import check as check_frost_arena
from titan_crater import check as check_titan_crater
from wind_canyon import check as check_wind_canyon
from ghost_beach import check as check_ghost_beach
from prairie_fair import check as check_prairie_fair
from harvest_field import check as check_harvest_field
from carp_falls import check as check_carp_falls
from brumevase import check as check_brumevase
from giants_golf import check as check_giants_golf
from east_coast import check as check_east_coast
from canopy_village import check as check_canopy_village
from north_orrery import check as check_north_orrery
from beaver_dam import check as check_beaver_dam
from sand_castle import check as check_sand_castle
from frog_orchestra import check as check_frog_orchestra
from ixcalune import check as check_ixcalune
from sandworm import check as check_sandworm
from wind_relay import check as check_wind_relay
from jungle_floor import check as check_jungle_floor
from torii_coast import check as check_torii_coast
from bamboo_biome import check as check_bamboo_biome
from tundra_biome import check as check_tundra_biome
from basalt_biome import check as check_basalt_biome
from sandstone_biome import check as check_sandstone_biome
from prelude_island import check as check_prelude_island
from pirate_cove import check as check_pirate_cove
from lava_walls import check as check_lava_walls
from lava_floor import check as check_lava_floor
from npcs import check as check_npcs
from world_scale import check as check_world_scale
from lava_arch import check as check_lava_arch
from mars_relief import check as check_mars_relief
from gorge_sky import check as check_gorge_sky
from gorge_back import check as check_gorge_back
from gorge_mine import check as check_gorge_mine
from bridges import BRIDGE_TYPES
from circuit_features import check as check_features
from circuit_races import check as check_races
from arena_battles import check as check_arenas
from river_jumps import check_pairs as check_jumps
from fords import FORD_RIVERS, ford_faults
from shallows import narrow_water
from circuits import CIRCUITS, _shell_inner, check_grids, map_size
from decal_atlas import (ATLAS_ALIGN, ATLAS_MAX, MAX_DECAL_PAGES, MAX_DECALS, half_name,
                         half_page)
from footings import floating
from gorge import check as check_gorge
from frost_run import run_crossings
from road_surface import EVEN_TOL, frozen_points, frozen_rows, ribbon_creases, ribbon_gaps
from signposts import APART, GORGE_PLACES, LATE_PLACES, SIGN_PLACES, signed_sites
from waterfalls import (FOOT_GAP, MIST_GAP, MIST_NEAR, PLUNGE_MIN, PLUNGE_THROUGH,
                        TOP_GAP, mist_gaps, plunge_gaps, veil_gaps)
from island1_map import FOOTPRINTS, HUB_PROP_SCALE, RUIN_FOOTPRINTS

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from check_frost_walls import island as frost_walls  # noqa: E402

#: A point this far (px) from the median of its 3x3 neighbours is a spike
SPIKE = 60.0
#: Known spikes (none: the sea cliffs' lone columns and notches are smoothed at the source)
SPIKES_ALLOWED = 0
#: px round a cave's box (island.json `caves`) where its butte's walls and trench may
#: be as steep as they are (mine_massif.py FOOT)
CAVE_BUTTE = 330
#: A bridge's deck at most this high above the lowest water beside it (px)
DECK_MAX = 60.0
#: A bridge's spans (each drawn level) all at one height, give or take this (px: a
#: sloped deck drew them as a staircase, Pont (10 431, 11 521)); the ground the kart
#: feels under a span and on the ramps just beyond its ends at most this far off its
#: drawn deck (px: the step onto the bridge)
DECK_TILT = 0.3
DECK_STEP = 0.3
#: Props in water / on a road allowed (a few rounding cases at the very edge)
PROPS_WET_ALLOWED = 20
PROPS_ROAD_ALLOWED = 40
#: The city's streets' ends stopping short of a road allowed (check_streets.py)
STREETS_SHORT_ALLOWED = 0
#: Big solid props whose feet still float (the ground under their footprint falling
#: more than footings.py's TOLERANCE below their centre, beyond their base) allowed
PROPS_FLOATING_ALLOWED = 0
#: The signposts' destinations (signposts.py): every site of each post (x, y px) still
#: named by a post within APART px of it (a road moved: a post may move or gain an
#: arrow, not lose one silently). Update it when a road changes on purpose (Gorge
#: rouage's access road, in place of Route des illusions')
SIGNPOST_SITES = (
    ((7433, 12644), ("tina", "gala", "village")),
    ((4333, 10456), ("rooftop-arena", "city")),
    ((4934, 7073), ("dojo-arena", "harbour", "rooftop-arena")),
    ((5949, 3584), ("ninja-maze", "dojo-arena", "valhalla")),
    ((10552, 7300), ("soup-forest", "valhalla")),
    ((11515, 5216), ("skjaldvik", "valhalla")),
    ((17732, 5095), ("ice-arena", "frost-peak")),
    ((10229, 8001), ("soup-forest", "village")),
    ((16106, 10692), ("crater-arena", "village", "volcano-jungle")),
    # (Lava Works: its rim road's crossroads, south-west of the volcano)
    ((22536, 9165), ("volcano-jungle", "lava-works")),
    ((16106, 14694), ("crater-arena", "alien-ship")),
    ((19085, 15976), ("alien-ship", "crater-arena", "orbital-station")),
    ((17764, 17471), ("gorge", "crater-arena", "toxic-lab")),
    ((19096, 5616), ("ice-arena",)),
    ((11689, 3831), ("valhalla",)),
    ((4599, 5256), ("dojo-arena", "ninja-maze")),
    ((5939, 16110), ("robot-factory", "urban-tour")),
    ((15336, 5784), ("frost-peak",)),
    ((24850, 16548), ("orbital-station", "alien-ship")),
    ((23722, 15936), ("orbital-station", "alien-ship")),
    ((16507, 17141), ("toxic-lab",)),
    ((17225, 15248), ("crater-arena", "alien-ship")),
    ((5205, 4433), ("ninja-maze", "dojo-arena")),
    ((11311, 5921), ("valhalla", "soup-forest")),
    ((3829, 11909), ("rooftop-arena", "robot-factory")),
    ((4852, 8359), ("rooftop-arena", "dojo-arena")),
    ((4759, 12185), ("tina",)),
    ((4822, 13914), ("robot-factory",)),
    ((4132, 8058), ("dojo-arena",)),
    # (the late places' arrows, signposts.py sign_late_places: on the posts standing
    # there or on their own at their paths' starts; the desert's diner and planted
    # cars on one)
    ((5973, 16209), ("plaine-tharsis",)),
    ((17101, 4800), ("alpine-ermitage",)),
    ((16313, 4767), ("alpine-refuge",)),
    # (their path up from Lava Works' rim road, its first leg of lacets)
    ((21268, 6031), ("alpine-tour", "alpine-mine")),
    ((11807, 3520), ("hw-onsen", "alpine-bergerie")),
    ((7313, 3124), ("hw-sanctuaire",)),
    ((7756, 2890), ("hw-semaphore",)),
    ((9925, 3158), ("hw-scierie",)),
    ((16192, 17098), ("open-relais", "open-voitures")),
    ((7535, 13863), ("open-guinguette",)),
    ((8069, 14934), ("open-rucher",)),
    # (its path along the crater's rim from the belvedere, volcano_crater.py)
    ((23221, 3827), ("open-observatoire",)),
    # (the trails' forks and Gorge rouage's places, sign_forks_and_gorge: last of the
    # props)
    ((12402, 2849), ("hw-onsen", "alpine-bergerie")),
    ((17828, 17370), ("gorge-tourelles",)),
    ((19416, 18261), ("gorge-mine", "gorge-source")),
    ((20969, 17325), ("gorge-belvedere", "gorge-moulin", "gorge-fonderie")),
)
#: Props that may stand on a road or a bridge (arches, lampposts, the circuits' own)
#: (and the birds flying above; the mountain roads' walls on its edge, their galleries
#: over it; a tunnel's portals on its approach; the half tunnels over it; Frost Peak's
#: tunnels, nets, banners, finish banner and chairlift over its piste, frost_run.py;
#: Dédale Ninja's covered galleries, portals and gates over its road, its parapets
#: and walls along it, ninja_castle.py; Neon Harbour's containers the road goes
#: through, its bridge, its exit gantry and its booths' islands across its road, as in
#: its race, circuits.py HARBOUR_KIT)
ON_ROAD_OK = {"lamppost", "ruinlintel", "rockarch", "fence", "rinkboard", "torch", "grass", "flowers",
              "bridgestone", "bridgewood", "bridgedeck", "birds",
              "parapet", "gallery", "tunnel", "tunnelsection", "cliffgallery",
              "frostvault", "frostrun", "castlewall", "castlekeep", "harbourkit",
              "harbourtunnel",
              # (les bords de piste, plats ; les faisceaux des phares)
              "raceedge", "lightbeam"}
#: Props standing on the water by design (the rivers' falls and rapids, the piers,
#: the wrecks; the birds above it, the fish leaping out of it; the water lilies, the
#: swamp's wisps; Lava Works' rails crossing its lava canals on their girders; Dédale
#: Ninja's footbridge over its koi pond; the mist at the falls' foot; Neon Harbour's
#: ship, tugs and buoys; the culverts' heads, their mouth over the stream's end; Lava
#: Works' forges, its track's brick blocks standing in its lava lake; the city's
#: breakwater at the foot of its quays, promenade.py; Neon Harbour's circuit's
#: container ship, moored in the sea, SHIPS; Skjaldvik's drakkar moored at its pier
#: on the forest's lake, viking_village.py: its hull checked there, all on the water;
#: Lava Works' crater's lava falls, lava_walls.py)
WET_OK = {"waterfall", "plungefall", "foam", "pier", "wreck", "birds", "fish", "lilypads", "wisps",
          "minecart", "ninjaprop", "mist", "portcrane", "portprop", "culvert", "forge",
          "breakwater", "harbourship", "vikingvillage", "pirateship",
          # (Lava Works' crater's lava falls, their foot in their pool: lava_walls.py)
          "lavafall",
          # (Valhalla's crater's mist, over its lake too: valhalla_decor.py)
          "helmist",
          # (the animals of the water and the ice: wildlife.py)
          "crocodile", "frog", "flamingo", "penguin", "duck"}
#: The ships moored in the sea (circuits.py HARBOUR_SHIP: Neon Harbour's, its race's
#: model 3 times its size): type -> their footprint along their model's x (stern, bow)
#: and either side (over the bridge's wings), model units at 100 %. All of it on the
#: water (not the land, a road, a bridge), no other prop under it (`ship_aground`)
SHIPS = {"harbourship": ((-260 * 3, 262 * 3), 144),
         # (the pirates' ship in their canal, pirate_cove.py SHIP_FOOT)
         "pirateship": ((-52, 56), 15)}
#: Variants (the props' 6th number, a bit each) that may stand on a road, their type
#: kept off the roads otherwise.
#: Toit Néon's ramp's walls (`roofshell` 16) stand on its edge, their origin on the
#: ramp 34 px from its centreline (circuits.py ROOF_RAMP_WALL).
#: Frost Peak's firs standing on its piste, dodged as in its race (`snowpine` 1), and
#: its snow poles marking its edges (`frostprop` 2, the pass's too).
#: The parked cars on Neon Harbour's parking lot, all asphalt as in its race (`roofprop`
#: 2, 4: Toit Néon's cars, circuits.py VARIANT_TYPES).
#: The variants over the water by design: Valhalla's crater's spirits, floating over
#: its lake (`valhallaprop` 64, valhalla_decor.py), its lap's wooden bridges' spans
#: (128, valhalla_detour.py)
WET_VARIANTS = {"valhallaprop": 64 | 128 | 256,
                # (Gorge rouage's paddle wheels, in its river: gorge_works.py)
                "gorgeworks": 1 | 32,
                # (the basalt coast's columns rising out of the sea at the foot of the
                # Giant's Steps: basalt_biome.py)
                "basaltprop": 1 | 2 | 4,
                # (le portique laser et les cuves du Labo Toxique, leurs pieds dans
                # le poison : toxic_lab.py)
                "laboprop": 8 | 32,
                # (la cascade de la Forêt des Champignons, son pied dans la mare ; ses
                # lucioles au-dessus de l'eau : mushroom_forest.py)
                "champiprop": 512 | 1024}
#: (`valhallaprop` 1, 2, 4, 8, 16: Valhalla's crater's low walls, braziers, dragon
#: posts and banners at its track's edge, valhalla_decor.py; 128: its bridges' spans)
ON_ROAD_VARIANTS = {
    # (les luminaires des ponts, sur leurs garde-corps : road_lights.py check)
    "roadlight": 31, "potageprop": 8 | 16 | 32,
                    # (le palais de la Soirée de Gala : ses portes, son toit, ses
                    # verrières, ses lustres et ses guirlandes au-dessus de la piste,
                    # gala_palace.py)
                    "palaisprop": 2 | 8 | 16 | 32 | 2048,
                    # (la Forêt des Champignons : ses troncs creux, son tremplin, son
                    # arche, son pont de bois sur la piste, mushroom_forest.py)
                    "champiprop": 1 | 2 | 8 | 32,
                    # (la Mine de cristaux : la montagne et la voûte, son portique,
                    # son arche et le cadre de sa bouche au-dessus de la piste et de
                    # l'allée, crystal_mine.py)
                    "mineprop": 1 | 4 | 8 | 128 | 256,
                    # (la Visite Urbaine : la verrière et les portails de sa galerie,
                    # la façade, le passe et le toit de son restaurant au-dessus de la
                    # piste, visite_urbaine.py)
                    "parisprop": 1024 | 2048 | 8192 | 16384 | 1048576,
                    # (Retro City : les séparateurs de la déviation et la grille du
                    # parc au bord de la piste, retro_city.py)
                    "villeprop": 32 | 256,
                    # (Gorge rouage's pipes' gantries over its track, their valve's
                    # steam: gorge_machines.py GANTRY, S_GANTRY)
                    "gorgeworks": 4096, "gorgesteam": 128,
                    "valhallaprop": 1 | 2 | 4 | 8 | 16 | 128 | 256,
                    "roofshell": 16, "snowpine": 1,
                    "frostprop": 2, "roofprop": 6}
#: The region files' layouts read (island.json's "format", see island1_map.py)
FORMATS = (1, 2)
#: Lava Works' valley of forges (forge_valley.py): its forges (those outside the
#: circuits' squares: the track's blocks are forges too), the lava within this many px
#: of their middle (not the crater's) one network (the spring and both canals into
#: their pools, nothing cut on the way), at least this many points; its pieces (forges, crucibles, lampposts, wagons, slag) on
#: dry ground: no lava within their radius (px, model units * the hub's scale)
VALLEY_MIDDLE = (25498, 6992)
#: (the old forges are gone: the moles' city is drawn by the game, forge_city.py)
VALLEY_FORGES = 0
VALLEY_REACH = 1100
VALLEY_LAVA_MIN = 300
VALLEY_RADII = {"forge": 22, "crucible": 10, "lamppost": 4, "minecart": 5, "rock": 6,
                "boulder": 8}
#: The glow map's lights expected (island1_map.py glow_layers: the glowing mushrooms,
#: the crystals, the swamp, Forêt Potage (its fire, its anti-gravity corner, its lamps), Frost Peak,
#: Neon Harbour, Circuit Tina, Toit
#: Néon's block's tower, its arena's deck and its immense tower's foot, Valhalla,
#: Visite Urbaine, the gala's garden, Skjaldvik's campfire and braziers, the Mars
#: base's, the north mountain's, the open lands' three (open_lands.py), the pirates'
#: hideout's (pirate_cove.py), Lava Works' crater's lava (volcano_crater.py), Wukong's
#: bamboo grove's paper lanterns (bamboo_grove.py light), la Mine de cristaux
#: (crystal_mine.py light), le Labo Toxique (toxic_lab.py light, en tête), Retro City
#: et la Visite Urbaine refaites (retro_city.py, visite_urbaine.py light), les commerces
#: de la ville (city_life.py light), les luminaires des routes (road_lights.py)...); its
#: index's slots: a
#: texel's 2 bytes (hub-light.ts)
GLOW_LIGHTS = 51
GLOW_SLOTS = 256
#: A point's biome byte: no biome (format 2)
NO_BIOME = 255
#: A tunnel (tunnels.py): the ground over its tube (its TUNNEL points, bit 1, but its
#: portals' strips, bit 2) at least this above its floor (px: its vault's top ~47);
#: its approach this close to its floor's height (px) out of each portal (px along
#: its axis, across it)
TUNNEL_COVER = 50.0
MOUTH_LEVEL = 3.0
MOUTH_ALONG = (28, 44)
MOUTH_ACROSS = 16
#: The roads' ribbons (road_surface.py): a row's gap over the ground in its lane at most
#: this (px: a bump the kart drives through, the ground through the asphalt: Tunnel en
#: montée (17 749, 5 189), Frost Peak (16 580, 6 606)); rows over EVEN_TOL allowed
#: (where two roads meet, each its own cross-section)
ROAD_BUMP = 2.5
ROAD_BUMPS_ALLOWED = 30
#: The roads' slopes (road_surface.py ribbon_creases): a ribbon's row whose triangles
#: bend more than this at their common edges (degrees: the kart's camera sees an edge
#: across the road, a dihedral: the ribbon's edge diving to the water beside a bridge's
#: ramp, (11 290, 9 530) 46°; a circuit's track's edge on its bank, Volcano Jungle
#: (24 676, 10 050) 73°; a trail's on its ridge's flank, (12 650, 3 360) 59°); measured
#: everywhere, every road, circuit's track and trail, the bridges, their ramps and the
#: water's side included (road_bumps leaves them out); a ribbon's triangles folded
#: over at a turn tighter than its half width not measured (no slope: Frost Peak's
#: hairpin (16 956, 5 671)). None allowed but KINK_EXCEPTIONS: (x, y, radius px, why),
#: the shapes meant to stay (none today: the circuits' bumps rounded, their banked
#: turns and climbs under it)
ROAD_KINK = 25.0
KINK_EXCEPTIONS = ()
#: (the island's own roads: style "road", half width ISLAND_ROAD_HALF px at most; the
#: rows within KINK_NEAR_DECK px of a bridge's deck: reported apart)
ISLAND_ROAD_HALF = 26
KINK_NEAR_DECK = 96
#: The rivers (island.json's lines, source to mouth): their water along each line
#: (water or a bridge's deck over it, a point next to it counts) without a dry run
#: longer than this (px: a river cut, a circuit's square laid over it, Dédale Ninja's
#: at (7 028, 5 654)), nor ending dry before its mouth in the sea, a lake or other
#: water; sampled every RIVER_STEP px
RIVER_GAP = 48
#: The big rivers' fords: px along a river from a ford to the next at most, where one
#: can be laid (fords.py); the narrow watercourses' deep points allowed
FORD_GAP = 800
NARROW_DEEP_ALLOWED = 0
RIVER_STEP = 8


def load(base):
    """The island: its info, heights (px), flags (water / road / bridge / lava bits),
    biomes (indices, NO_BIOME: none) and props"""
    info = json.load(open(os.path.join(base, "island.json")))
    side = info["region"] + 1
    rows, cols, size = info["rows"], info["cols"], info["region"]
    v2 = info.get("format", 1) >= 2
    heights = np.zeros((rows, cols))
    attrs = np.zeros((rows, cols), np.uint8)
    biomes = np.zeros((rows, cols), np.uint8)
    props = []
    for ry in range(info["regionRows"]):
        for rx in range(info["regionCols"]):
            raw = open(os.path.join(base, "r%d-%d.bin" % (rx, ry)), "rb").read()
            h = np.frombuffer(raw[:side * side * 2], "<i2").reshape(side, side)
            a = np.frombuffer(raw[side * side * 2:side * side * 3], np.uint8).reshape(side, side)
            j0, i0 = ry * size, rx * size
            hh, ww = min(size, rows - j0), min(size, cols - i0)
            heights[j0:j0 + hh, i0:i0 + ww] = h[:hh, :ww] * info["heightUnit"]
            if v2:
                b = np.frombuffer(raw[side * side * 3:side * side * 4],
                                  np.uint8).reshape(side, side)
            else:
                # (format 1: the biome in the attribute byte's low 4 bits, 15: none)
                b = np.where((a & 0x0f) == 0x0f, NO_BIOME, a & 0x0f)
                a = a & 0xf0
            attrs[j0:j0 + hh, i0:i0 + ww] = a[:hh, :ww]
            biomes[j0:j0 + hh, i0:i0 + ww] = b[:hh, :ww]
            path = os.path.join(base, "r%d-%d.props.json" % (rx, ry))
            if os.path.exists(path):
                props += json.load(open(path))
    return info, heights, attrs, biomes, props


def _features(base):
    """The island's circuits' features (features.json; none: [])"""
    try:
        return json.load(open(os.path.join(base, "features.json"))).get("circuits", [])
    except (OSError, ValueError):
        return []


def height_at(h, cell, x, y):
    """The ground's height (px) at (x, y) map px on the facets the mesh draws (each
    cell cut along its diagonal from (i, j) to (i + 1, j + 1): island.ts heightAt)"""
    gx = min(max(x / cell, 0.0), h.shape[1] - 1.001)
    gy = min(max(y / cell, 0.0), h.shape[0] - 1.001)
    i, j = int(gx), int(gy)
    fx, fy = gx - i, gy - j
    if fx >= fy:
        return (1 - fx) * h[j, i] + (fx - fy) * h[j, i + 1] + fy * h[j + 1, i + 1]
    return (1 - fy) * h[j, i] + fx * h[j + 1, i + 1] + (fy - fx) * h[j + 1, i]


#: The circuits' bridges drawn as a variant of their pieces, along their model's x:
#: (type, variant bit) -> their length (px at 100 %: model units * HUB_PROP_SCALE).
#: Neon Harbour's, over the level of its deck (circuits.py HARBOUR_KIT)
VARIANT_BRIDGES = {("harbourkit", 16): 226 * HUB_PROP_SCALE,
                   # (Valhalla's lap's four wooden bridges' spans, valhalla_detour.py)
                   ("valhallaprop", 128): 32 * HUB_PROP_SCALE}


def ship_aground(props, types, water, cell, step=8):
    """The points of the ships' footprints (SHIPS, every `step` px) off the water (the
    land, a road, a bridge's deck), and the other props standing under them:
    [(what, x, y)]"""
    out = []
    ships = [p for p in props if 0 <= p[0] < len(types) and types[p[0]] in SHIPS]
    for p in ships:
        (x0, x1), half = SHIPS[types[p[0]]]
        k = p[3] / 100.0 * HUB_PROP_SCALE
        r = np.radians(p[4])
        # (the model's x and y on the map: as VARIANT_BRIDGES)
        ax, ay = np.cos(r), -np.sin(r)

        def inside(x, y):
            u = (x - p[1]) * ax + (y - p[2]) * ay
            v = -(x - p[1]) * ay + (y - p[2]) * ax
            return x0 * k <= u <= x1 * k and abs(v) <= half * k

        for u in np.arange(x0 * k, x1 * k + 0.1, step):
            for v in np.arange(-half * k, half * k + 0.1, step):
                x, y = p[1] + u * ax - v * ay, p[2] + u * ay + v * ax
                i = min(water.shape[1] - 1, max(0, int(round(x / cell))))
                j = min(water.shape[0] - 1, max(0, int(round(y / cell))))
                if not water[j, i]:
                    out.append(("land", x, y))
        out += [(types[q[0]], q[1], q[2]) for q in props
                if q is not p and 0 <= q[0] < len(types) and types[q[0]] != "birds"
                and inside(q[1], q[2])]
    return out


def bridge_decks(h, water, props, types, cell):
    """The bridges (bridges.py's over the roads, the swamp's boardwalks, the circuits'
    own: their spans, each drawn level at the ground's height under its middle) as the
    kart feels them: per bridge, its middle (x, y), its type, its spans' count, its
    tilt (px: the highest span's deck above the lowest), its step (px: the most the
    ground under a span or just beyond its ends, the ramps, is off that span's drawn
    deck; not on a facet touching the water, its shore: `water` a mask of the
    points) and where"""
    spans = []
    for p in props:
        kind = types[p[0]] if 0 <= p[0] < len(types) else None
        if kind in BRIDGE_TYPES:
            r = np.radians(p[4])
            spans.append((kind, p[1], p[2], BRIDGE_TYPES[kind] * p[3] / 100.0,
                          np.sin(r), np.cos(r)))
        for (vkind, bit), length in VARIANT_BRIDGES.items():
            if kind == vkind and len(p) > 5 and p[5] & bit:
                # (along its model's x)
                r = np.radians(p[4])
                spans.append((kind, p[1], p[2], length * p[3] / 100.0, np.cos(r),
                              -np.sin(r)))
    # (a bridge: its spans of a type end to end)
    group = list(range(len(spans)))

    def root(k):
        while group[k] != k:
            group[k] = group[group[k]]
            k = group[k]
        return k
    for a in range(len(spans)):
        for b in range(a + 1, len(spans)):
            sa, sb = spans[a], spans[b]
            if sa[0] == sb[0] and np.hypot(sa[1] - sb[1], sa[2] - sb[2]) < \
                    0.6 * (sa[3] + sb[3]) + 4:
                group[root(a)] = root(b)
    bridges = {}
    for k, s in enumerate(spans):
        bridges.setdefault(root(k), []).append(s)
    out = []
    for chain in bridges.values():
        ux, uy = chain[0][4], chain[0][5]
        chain.sort(key=lambda s: s[1] * ux + s[2] * uy)
        decks = [height_at(h, cell, s[1], s[2]) for s in chain]
        step, where = 0.0, (chain[0][1], chain[0][2])
        for n, (s, z) in enumerate(zip(chain, decks)):
            # (its length, a little beyond the bridge's two ends: the ramps' joins)
            lo = -s[3] / 2 - (6 if n == 0 else 0)
            hi = s[3] / 2 + (6 if n == len(chain) - 1 else 0)
            sign = 1 if s[4] * ux + s[5] * uy >= 0 else -1
            for t in np.arange(lo, hi + 0.1, 2.0):
                x, y = s[1] + sign * t * s[4], s[2] + sign * t * s[5]
                i, j = int(x // cell), int(y // cell)
                if water[max(0, j):j + 2, max(0, i):i + 2].any():
                    continue
                if abs(height_at(h, cell, x, y) - z) > step:
                    step, where = abs(height_at(h, cell, x, y) - z), (x, y)
        out.append({"x": int(np.mean([s[1] for s in chain])),
                    "y": int(np.mean([s[2] for s in chain])), "kind": chain[0][0],
                    "spans": len(chain), "tilt": max(decks) - min(decks),
                    "step": step, "at": (int(where[0]), int(where[1]))})
    return sorted(out, key=lambda b: (b["x"], b["y"]))


def cut_rivers(wet, rivers, cell):
    """The rivers cut (`wet`: the points of water or of a bridge over it; `rivers`:
    their lines px, source to mouth): per dry run longer than RIVER_GAP along a river
    after its first water, (river, its start x, y px, its length px); a river ending
    dry (its last run up to its mouth) is cut there too"""
    near = ndimage.binary_dilation(wet, np.ones((3, 3), bool))
    rows, cols = wet.shape
    cuts = []
    for k, line in enumerate(rivers):
        pts = np.asarray(line, float)
        if len(pts) < 2:
            continue
        seg = np.hypot(*np.diff(pts, axis=0).T)
        along = np.concatenate([[0], np.cumsum(seg)])
        s = np.arange(0, along[-1] + 0.1, RIVER_STEP)
        x, y = np.interp(s, along, pts[:, 0]), np.interp(s, along, pts[:, 1])
        i = np.clip(np.round(x / cell).astype(int), 0, cols - 1)
        j = np.clip(np.round(y / cell).astype(int), 0, rows - 1)
        on = near[j, i]
        if not on.any():
            cuts.append((k, int(x[0]), int(y[0]), int(along[-1])))
            continue
        run = None
        for n in range(int(np.argmax(on)), len(on)):
            if not on[n] and run is None:
                run = n
            elif on[n] and run is not None:
                if s[n] - s[run] > RIVER_GAP:
                    cuts.append((k, int(x[run]), int(y[run]), int(s[n] - s[run])))
                run = None
        if run is not None and s[-1] - s[run] > RIVER_GAP:
            cuts.append((k, int(x[run]), int(y[run]), int(s[-1] - s[run])))
    return cuts


def forge_valley(lava, props, types, cell):
    """Lava Works' valley (forge_valley.py): (its report, its problems)"""
    if "forge" not in types:
        return "none", []
    rows, cols = lava.shape

    def wet(x, y, radius):
        r = int(math.ceil(radius / cell))
        i, j = int(round(x / cell)), int(round(y / cell))
        for jj in range(max(0, j - r), min(rows, j + r + 1)):
            for ii in range(max(0, i - r), min(cols, i + r + 1)):
                if math.hypot(ii * cell - x, jj * cell - y) <= radius + cell * 0.5 and \
                        lava[jj, ii]:
                    return True
        return False

    def in_circuit(x, y):
        return any(c["x0"] <= x <= c["x0"] + map_size(c) and
                   c["y0"] <= y <= c["y0"] + map_size(c) for c in CIRCUITS if "x0" in c)

    forge = types.index("forge")
    cx, cy = VALLEY_MIDDLE
    forges = [p for p in props if p[0] == forge and
              math.hypot(p[1] - cx, p[2] - cy) < VALLEY_REACH]
    problems = []
    if len(forges) != VALLEY_FORGES:
        problems.append("forge valley: %d forges (expected %d)" % (len(forges),
                                                                  VALLEY_FORGES))
    # (its lava: the points within reach, their networks; 8-neighbours join)
    r = int(VALLEY_REACH / cell)
    j0, i0 = max(0, int(cy / cell) - r), max(0, int(cx / cell) - r)
    win = lava[j0:int(cy / cell) + r + 1, i0:int(cx / cell) + r + 1].copy()
    # (within reach, not a circuit's own lava: the crater's lies beyond)
    for jj, ii in np.argwhere(win):
        x, y = (i0 + ii) * cell, (j0 + jj) * cell
        if in_circuit(x, y) or math.hypot(x - cx, y - cy) > VALLEY_REACH:
            win[jj, ii] = False
    lab, n = ndimage.label(win, structure=np.ones((3, 3)))
    sizes = np.bincount(lab.ravel())[1:]
    nets = int((sizes >= 6).sum())
    total = int(win.sum())
    if nets != 1 or total < VALLEY_LAVA_MIN:
        problems.append("forge valley: lava in %d networks, %d points (expected one, "
                        "at least %d)" % (nets, total, VALLEY_LAVA_MIN))
    # (its pieces on dry ground; the rails alone, variant 1, cross the canals)
    radii = {types.index(t): v for t, v in VALLEY_RADII.items() if t in types}
    pieces, faults = 0, []
    for p in props:
        if p[0] not in radii or math.hypot(p[1] - cx, p[2] - cy) > VALLEY_REACH or \
                in_circuit(p[1], p[2]):
            continue
        t = types[p[0]]
        if t == "minecart" and len(p) > 5 and p[5] == 1:
            continue
        pieces += 1
        if wet(p[1], p[2], radii[p[0]] * HUB_PROP_SCALE * p[3] / 100):
            faults.append("%s (%d, %d)" % (t, p[1], p[2]))
    if faults:
        problems.append("forge valley: %d pieces in the lava, first: %s" % (
            len(faults), ", ".join(faults[:6])))
    return "centre (%d, %d), %d forges, lava %d points in %d network(s), %d pieces " \
        "on dry ground, %d in the lava" % (cx, cy, len(forges), total, nets, pieces,
                                           len(faults)), problems


def region_seams(base, info):
    """The points two neighbouring regions share (a region's last column / row is the
    next one's first): their heights, flags, biomes and shore bytes the same on both
    sides (`region_seams`, a cut down a region's side otherwise). A list of
    (side, rx, ry, layer, points differing)."""
    side = info["region"] + 1
    layers = 4 if info.get("format", 1) >= 2 else 2
    names = ["heights", "flags", "biomes", "shore"]

    def read(rx, ry):
        raw = open(os.path.join(base, "r%d-%d.bin" % (rx, ry)), "rb").read()
        out = [np.frombuffer(raw[:side * side * 2], "<i2").reshape(side, side)]
        for k in range(1, layers):
            o = side * side * (k + 1)
            if len(raw) >= o + side * side:
                out.append(np.frombuffer(raw[o:o + side * side], np.uint8).reshape(side, side))
        return out

    grid = {(rx, ry): read(rx, ry) for ry in range(info["regionRows"])
            for rx in range(info["regionCols"])}
    seams = []
    for (rx, ry), here in grid.items():
        for dx, dy, cut in ((1, 0, "x"), (0, 1, "y")):
            there = grid.get((rx + dx, ry + dy))
            if there is None:
                continue
            for k, (a, b) in enumerate(zip(here, there)):
                ea, eb = (a[:, -1], b[:, 0]) if dx else (a[-1], b[0])
                n = int((ea != eb).sum())
                if n:
                    seams.append((cut, rx, ry, names[k], n))
    return seams


#: The game's mesh of the ground (chunks.ts), read to know how its chunks tile the map
CHUNKS_TS = os.path.join(os.path.dirname(__file__), "..", "..", "src", "app", "engine",
                         "hub", "chunks.ts")
#: A straight step (`straight_steps`): a drop of this much (px) between two rows or
#: columns of points, this many times the slope on both sides, along this many cells
STRAIGHT_STEP = 4.0
STRAIGHT_STEP_RATIO = 3.0
STRAIGHT_STEP_CELLS = 12


def chunk_gaps(land, source=CHUNKS_TS):
    """The land the game's chunks leave undrawn (chunks.ts `chunkSpans`: CHUNK cells a
    side, fewer on the map's last column and last row, each axis on its own). One
    count for both axes (min(CHUNK, cols - 1 - i0, rows - 1 - j0)) left the last
    column's chunks a row short: a trench a cell wide along their south side, the
    "seam" at y = 9 216 from x = 27 648 to the east coast. Read from chunks.ts: its
    CHUNK, and that old count if it comes back. A list of (cx, cy, x0, y0, x1, y1,
    land points) of the strips left out (map px, in cells)."""
    text = open(source).read() if os.path.exists(source) else ""
    found = re.search(r"export const CHUNK = (\d+);", text)
    chunk = int(found.group(1)) if found else 64
    both = re.search(r"Math\.min\(\s*CHUNK,[^()]*cols[^()]*rows[^()]*\)", text) is not None
    rows, cols = land.shape
    gaps = []
    for cy in range(-(-(rows - 1) // chunk)):
        for cx in range(-(-(cols - 1) // chunk)):
            i0, j0 = cx * chunk, cy * chunk
            nx, ny = min(chunk, cols - 1 - i0), min(chunk, rows - 1 - j0)
            sx, sy = (min(nx, ny),) * 2 if both else (nx, ny)
            for a0, b0, a1, b1 in ((0, sy, nx, ny), (sx, 0, nx, ny)):
                if a0 >= a1 or b0 >= b1:
                    continue
                n = int(land[j0 + b0:j0 + b1 + 1, i0 + a0:i0 + a1 + 1].any(
                    axis=0 if b0 else 1).sum())
                if n:
                    gaps.append((cx, cy, i0 + a0, j0 + b0, i0 + a1, j0 + b1, n))
    return gaps


def straight_steps(heights, wet, cell):
    """The ground's straight steps: a drop of STRAIGHT_STEP px or more between two
    rows (or columns) of points, STRAIGHT_STEP_RATIO times the slope on both sides of
    it, along STRAIGHT_STEP_CELLS cells or more of dry ground: the side of a square
    laid on the relief (a circuit's, a zone's of smoothing, a terrace's). Most are
    meant (the castles' terraces, the quays, the sea's cliffs): a list to look at,
    not a fault. (axis "y" or "x", its line, from, to: map px; the mean drop px)."""
    found = []
    for axis, h, w in (("y", heights, wet), ("x", heights.T, wet.T)):
        d = np.abs(np.diff(h, axis=0))
        mid = d[1:-1]
        ok = (mid >= STRAIGHT_STEP) & ~w[1:-2] & ~w[2:-1] & \
            (mid >= STRAIGHT_STEP_RATIO * np.maximum(d[:-2], d[2:]))
        for j in np.flatnonzero(ok.any(axis=1)):
            edges = np.flatnonzero(np.diff(np.r_[0, ok[j].astype(np.int8), 0]))
            for s, t in zip(edges[::2], edges[1::2]):
                if t - s >= STRAIGHT_STEP_CELLS:
                    found.append((axis, int(j + 2) * cell, int(s) * cell, int(t) * cell,
                                  round(float(mid[j, s:t].mean()), 1)))
    return sorted(found, key=lambda f: f[2] - f[3])


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    base = args[0] if args else os.path.join(os.path.dirname(__file__), "..", "..",
                                             "src", "assets", "hub", "island1")
    info, h, a, biomes, props = load(base)
    cell = info["cell"]
    bridge = (a & 0x40) > 0
    # (a bridge's deck over the water has both bits: the deck, not the water)
    water = ((a & 0x10) > 0) & ~bridge
    road = (a & 0x20) > 0
    lava = (a & 0x80) > 0
    problems = []
    report = {}

    # The format, the biomes (an index in the island's list, or none)
    if info.get("format", 1) not in FORMATS:
        problems.append("unknown format %s (read: %s)" % (info.get("format"), FORMATS))
    bad = (biomes >= len(info["biomes"])) & (biomes != NO_BIOME)
    report["biomes"] = "%d (%d points without)" % (len(info["biomes"]),
                                                    int((biomes == NO_BIOME).sum()))
    if bad.any():
        problems.append("%d points of an unknown biome, first: %s" % (
            int(bad.sum()), ", ".join("(%d, %d) %d" % (i * cell, j * cell, biomes[j, i])
                                      for j, i in np.argwhere(bad)[:6])))

    # Spikes (not at the lava's edge: the crater's walls are steep by design; nor a
    # raised arena's deck's corners: a tower's, its façades' pillars round them)
    med = ndimage.median_filter(h, 3)
    near_lava = ndimage.binary_dilation(lava, iterations=2)
    towers = np.zeros(h.shape, bool)
    for spec in CIRCUITS:
        if "roof" in spec:
            size = map_size(spec)
            cxp, cyp = spec["x0"] + size / 2, spec["y0"] + size / 2
            inner = _shell_inner(spec["roof"]["edge"], cell)
            for sx in (-1, 1):
                for sy in (-1, 1):
                    towers[int(round((cyp + sy * inner) / cell)),
                           int(round((cxp + sx * inner) / cell))] = True
    # (nor the lake's points beside a crater's lap's bridges, high on their posts:
    # their decks' points, drawn as the water under them, are no ground beside it;
    # Valhalla's, valhalla_detour.py)
    trestles = np.zeros(h.shape, bool)
    for spec in CIRCUITS:
        if "detour" in spec:
            size = map_size(spec)
            trestles[spec["y0"] // cell:(spec["y0"] + size) // cell + 1,
                     spec["x0"] // cell:(spec["x0"] + size) // cell + 1] = True
    trestles &= bridge
    by_trestle = water & ndimage.binary_dilation(trestles, np.ones((3, 3), bool))
    # (nor a pit's walls, sheer by design: the toxic lab's shaft, toxic_lab.py)
    pits = np.zeros(h.shape, bool)
    for x0, y0, x1, y1 in info.get("pits", []):
        pits[int(y0 // cell):int(y1 // cell) + 1, int(x0 // cell):int(x1 // cell) + 1] = True
    # (ni la butte d'une caverne : ses parois droites, ses piliers du sol au plafond,
    # sa tranchée, voulus ; crystal_mine.py, island.json `caves`, CAVE_BUTTE px autour)
    butte = np.zeros(h.shape, bool)
    for x0, y0, x1, y1, _, _ in info.get("caves", []):
        butte[max(0, int((y0 - CAVE_BUTTE) // cell)):int((y1 + CAVE_BUTTE) // cell) + 1,
              max(0, int((x0 - CAVE_BUTTE) // cell)):int((x1 + CAVE_BUTTE) // cell) + 1] = True
    spikes = np.argwhere((np.abs(h - med) > SPIKE) & ~near_lava & ~towers & ~by_trestle &
                         ~pits & ~butte)
    report["spikes"] = len(spikes)
    if len(spikes) > SPIKES_ALLOWED:
        problems.append("%d height spikes (allowed %d), first: %s" % (
            len(spikes), SPIKES_ALLOWED,
            ", ".join("(%d, %d) %.0f px vs %.0f" % (i * cell, j * cell, h[j, i], med[j, i])
                      for j, i in spikes[:6])))

    # Bridge decks above the water beside them (not a crater's lap's own, high over
    # its lake on their posts)
    if bridge.any():
        low = ndimage.grey_erosion(np.where(water, h, 1e9), size=9)
        decks = np.argwhere(bridge & ~trestles & (low < 1e8) & (h - low > DECK_MAX))
        report["high_decks"] = len(decks)
        if len(decks):
            problems.append("%d bridge points more than %.0f px above their water, "
                            "first: %s" % (len(decks), DECK_MAX, ", ".join(
                                "(%d, %d) %.0f px" % (i * cell, j * cell, h[j, i])
                                for j, i in decks[:6])))

    # The bridges' decks level, their ramps meeting them with no step
    types = info["propTypes"]
    decks = bridge_decks(h, water, props, types, cell)
    tilted = [d for d in decks if d["tilt"] > DECK_TILT]
    stepped = [d for d in decks if d["step"] > DECK_STEP]
    report["bridge_decks"] = "%d, tilt %.1f px, step %.1f px at most" % (
        len(decks), max([d["tilt"] for d in decks] + [0]),
        max([d["step"] for d in decks] + [0]))
    if tilted:
        problems.append("%d bridges not level (spans more than %.1f px apart), first: "
                        "%s" % (len(tilted), DECK_TILT, ", ".join(
                            "%s (%d, %d) %.1f px" % (d["kind"], d["x"], d["y"], d["tilt"])
                            for d in tilted[:6])))
    if stepped:
        problems.append("%d bridges with a step onto or along their deck (more than "
                        "%.1f px), first: %s" % (len(stepped), DECK_STEP, ", ".join(
                            "%s (%d, %d) %.1f px" % (d["kind"], *d["at"], d["step"])
                            for d in stepped[:6])))

    # Water higher than all its land neighbours by far (a wall of water)
    land_max = ndimage.grey_dilation(np.where(water, -1e9, h), size=3)
    walls = np.argwhere(water & (land_max > -1e8) & (h - land_max > 30))
    report["water_walls"] = len(walls)
    if len(walls) > 10:
        problems.append("%d water points more than 30 px above every land beside "
                        "them, first: %s" % (len(walls), ", ".join(
                            "(%d, %d)" % (i * cell, j * cell) for j, i in walls[:6])))

    # Props
    unknown = [p for p in props if not 0 <= p[0] < len(types)]
    report["props"] = len(props)
    if unknown:
        problems.append("%d props of an unknown type" % len(unknown))
    wet = road_props = 0
    for p in props:
        if not 0 <= p[0] < len(types):
            continue
        i = min(info["cols"] - 1, max(0, round(p[1] / cell)))
        j = min(info["rows"] - 1, max(0, round(p[2] / cell)))
        if types[p[0]] in WET_OK or \
                (len(p) > 5 and p[5] & WET_VARIANTS.get(types[p[0]], 0)):
            continue
        # (a tunnel's sections under the sea, in its tube: the prelude's tunnel,
        # prelude_island.py)
        if types[p[0]] == "tunnelsection" and a[j, i] & 1:
            continue
        if water[j, i] or lava[j, i]:
            wet += 1
        elif (road[j, i] or bridge[j, i]) and types[p[0]] not in ON_ROAD_OK and \
                not (len(p) > 5 and p[5] & ON_ROAD_VARIANTS.get(types[p[0]], 0)):
            road_props += 1
    report["props_wet"] = wet
    report["props_on_road"] = road_props
    if wet > PROPS_WET_ALLOWED:
        problems.append("%d props in the water or the lava" % wet)
    if road_props > PROPS_ROAD_ALLOWED:
        problems.append("%d props on a road or a bridge" % road_props)
    # (nothing in the sites' arches nor their passage: arches.py)
    arched = in_arches(props, info["sites"], info["roads"], info.get("roadHalves", []),
                       types)
    report["props_in_arches"] = len(arched)
    if arched:
        problems.append("%d props in a site's arch, first: %s" % (len(arched), ", ".join(
            "%s %s (%d, %d)" % (sid, types[p[0]], p[1], p[2]) for sid, p in arched[:6])))
    # (each arch on its road's centreline, its pillars off the other roads: arches.py)
    faults = arch_faults(info["sites"], info["roads"], info.get("roadHalves", []))
    report["arch_faults"] = len(faults)
    if faults:
        problems.append("%d arches off their road, first: %s" % (len(faults), ", ".join(
            "%s %s" % fault for fault in faults[:6])))
    # (no plant nor stone through a circuit's solid pieces: Frost Peak's nets and
    # vaults, frost_run.py)
    crossing = run_crossings(props, types, HUB_PROP_SCALE)
    report["props_in_solids"] = len(crossing)
    if crossing:
        problems.append("%d decor props through a circuit's nets or vaults, first: %s" % (
            len(crossing), ", ".join("%s (%d, %d)" % (types[props[n][0]], props[n][1],
                                                      props[n][2]) for n in crossing[:6])))
    # (no invisible wall on a circuit: Frost Peak's walls each fenced by something
    # seen, its banks to climb steep as drawn, tools/check_frost_walls.py)
    frost = next((g for g in _features(base) if g["id"] == "frost-peak"), None)
    if frost is not None and ("walls" in frost or "slopes" in frost):
        unseen, summary, _parts = frost_walls(base, frost)
        report["frost_walls"] = summary.split(": ", 1)[-1]
        if unseen:
            problems.append("Frost Peak: %d invisible walls, first: %s" % (
                len(unseen), ", ".join(unseen[:6])))
    # (the ships: their whole hull on the water, nothing under it, SHIPS)
    aground = ship_aground(props, types, water & ~road, cell)
    report["ship_aground"] = len(aground)
    if aground:
        problems.append("%d points of a ship's hull off the water or over a prop, "
                        "first: %s" % (len(aground), ", ".join(
                            "%s (%d, %d)" % a for a in aground[:6])))
    # (the regions' shared sides: the same points on both sides, region_seams)
    seams = region_seams(base, info)
    report["region_seams"] = len(seams)
    if seams:
        problems.append("%d region sides not matching their neighbour's, first: %s" % (
            len(seams), ", ".join("%s r%d-%d %s (%d points)" % s for s in seams[:6])))
    # (the chunks' tiling: no land left undrawn between two chunks, chunk_gaps)
    gaps = chunk_gaps(~water | (h > 0))
    report["chunk_gaps"] = len(gaps)
    if gaps:
        problems.append("%d strips of land no chunk draws (chunks.ts chunkSpans), "
                        "first: %s" % (len(gaps), ", ".join(
                            "chunk %d,%d (%d, %d)-(%d, %d) %d points" % (
                                g[0], g[1], g[2] * cell, g[3] * cell, g[4] * cell,
                                g[5] * cell, g[6]) for g in gaps[:6])))
    # (the straight steps: the squares' sides laid on the relief, a list to look at)
    steps = straight_steps(h, water, cell)
    report["straight_steps"] = "%d, longest: %s" % (len(steps), ", ".join(
        "%s=%d %d..%d (%.1f px)" % f for f in steps[:4]))
    # (the signposts: no destination lost, SIGNPOST_SITES)
    signed = signed_sites(props, types, [site["id"] for site in info["sites"]
                                         if not site.get("unsigned")] +
                          [sid for sid, _, _ in SIGN_PLACES + LATE_PLACES + GORGE_PLACES])
    lost = [(sid, x, y) for (x, y), sids in SIGNPOST_SITES for sid in sids
            if not any(sid in named and np.hypot(x - u, y - v) < APART
                       for (u, v), named in signed.items())]
    report["signposts"] = "%d, %d arrows, %d destinations lost" % (
        len(signed), sum(len(named) for named in signed.values()), len(lost))
    if lost:
        problems.append("%d signpost destinations lost (SIGNPOST_SITES), first: %s" % (
            len(lost), ", ".join("%s (%d, %d)" % fault for fault in lost[:6])))
    # (the city's streets: none into the water, none joined to no road, the island's
    # roads through the city joined by them, few stopping short of a road:
    # check_streets.py; imported here, it imports this module)
    from check_streets import check as check_streets
    streets, _ = check_streets(base)
    report["streets"] = "%d into the water, %d unjoined, %d short of a road, %d of " \
        "%d roads unjoined" % (streets.get("wet", 0), streets.get("orphans", 0),
                               streets.get("near_misses", 0),
                               streets.get("roads_unjoined", 0), streets.get("roads", 0))
    if streets.get("wet", 0) or streets.get("orphans", 0) or \
            streets.get("roads_unjoined", 0) or \
            streets.get("near_misses", 0) > STREETS_SHORT_ALLOWED:
        problems.append("city streets: %s (check_streets.py --png for where)" %
                        report["streets"])
    # (the city's raised sidewalks: check_sidewalks.py)
    from check_sidewalks import check as check_sidewalks
    walks, wrong = check_sidewalks(base, load)
    report.update(walks)
    problems += wrong
    # (the lanes of the city's cars: check_traffic.py)
    from check_traffic import check as check_traffic
    lanes, wrong = check_traffic(base, load)
    report.update(lanes)
    problems += wrong
    # (the big solids' feet: footings.py)
    known = [p for p in props if 0 <= p[0] < len(types)]
    afloat = floating(h, known, types, cell, {**FOOTPRINTS, **RUIN_FOOTPRINTS},
                      HUB_PROP_SCALE)
    report["props_floating"] = len(afloat)
    if len(afloat) > PROPS_FLOATING_ALLOWED:
        problems.append("%d big props floating (allowed %d), first: %s" % (
            len(afloat), PROPS_FLOATING_ALLOWED, ", ".join(
                "%s (%d, %d) %.0f px" % (kind, x, y, dip)
                for dip, kind, _, x, y in afloat[:6])))

    # The tunnels: the ground over each tube above its floor, its mouths level with it
    tunnels = info.get("tunnels", [])
    tube = ((a & 0x01) > 0) & ~((a & 0x02) > 0)
    jj, ii = np.nonzero(tube)
    report["tunnels"] = len(tunnels)
    on_tube = np.zeros(len(jj), bool)
    for tunnel in tunnels:
        (ax, ay, az), (bx, by, bz) = tunnel["a"], tunnel["b"]
        length = float(np.hypot(bx - ax, by - ay))
        ux, uy = (bx - ax) / length, (by - ay) / length
        ox, oy = ii * cell - ax, jj * cell - ay
        t, s = ox * ux + oy * uy, oy * ux - ox * uy
        mine = (t >= 0) & (t <= length) & (np.abs(s) <= tunnel["width"])
        on_tube |= mine
        floor = az + (bz - az) * np.clip(t / length, 0, 1)
        low = mine & (h[jj, ii] - floor < TUNNEL_COVER)
        report["tunnel_low"] = report.get("tunnel_low", 0) + int(low.sum())
        if low.any():
            problems.append("%d points over the tunnel (%d, %d)-(%d, %d) less than %.0f px "
                            "above its floor, first: %s" % (
                                low.sum(), ax, ay, bx, by, TUNNEL_COVER, ", ".join(
                                    "(%d, %d) %.0f px" % (i * cell, j * cell, h[j, i] - f)
                                    for j, i, f in list(zip(jj[low], ii[low],
                                                            floor[low]))[:6])))
        # (its mouths: the approach's ground out of each portal at the floor's height,
        # on along its grade: Gorge rouage's back way climbs, gorge_back.py; not a
        # mine's gallery's shut ends, in the rock: gorge_mine.py)
        shut = tunnel.get("shut", [False, False])
        for (px, py, pz), sign in [end for end, closed in zip(
                (((ax, ay, az), -1), ((bx, by, bz), 1)), shut) if not closed]:
            along = np.arange(MOUTH_ALONG[0], MOUTH_ALONG[1] + 1, 4.0) * sign
            across = np.linspace(-MOUTH_ACROSS, MOUTH_ACROSS, 5)
            tt, ss = np.meshgrid(along, across)
            x = px + tt * ux - ss * uy
            y = py + tt * uy + ss * ux
            ground = ndimage.map_coordinates(h, [y.ravel() / cell, x.ravel() / cell], order=1)
            off = np.abs(ground - (pz + (bz - az) / length * tt.ravel())).max()
            if off > MOUTH_LEVEL:
                problems.append("the tunnel's mouth at (%d, %d): its approach %.1f px off "
                                "its floor (%.0f px)" % (px, py, off, pz))
        # (a portal at each open end: a mine's mouth is its own piece, gorge_mine.py)
        # (the pirates' cave's mouth too, pirate_cove.py)
        # (the prelude's tunnel's galleries, prelude_island.py: the tunnels' portals)
        portal = ("gorgemine", "pirateprop", "tunnel") if tunnel.get("roof") is not None \
            else ("tunnel",)
        ends = [e for e, closed in zip(((ax, ay), (bx, by)), shut) if not closed]
        if sum(1 for p in props if 0 <= p[0] < len(types) and types[p[0]] in portal and
               min((np.hypot(p[1] - x, p[2] - y) for x, y in ends), default=9) < 2) != \
                len(ends):
            problems.append("the tunnel (%d, %d)-(%d, %d) without its portals" % (
                ax, ay, bx, by))
    if (~on_tube).any():
        problems.append("%d tunnel points off every tunnel" % (~on_tube).sum())

    # The roads' surface (road_surface.py): each road's ribbon (the island's roads, the
    # circuits' tracks, the trails, the tunnel's approaches) off the ground the kart
    # rolls on in its lane, at its rows and between them; not over the water, the
    # bridges, the tunnel's tube and portals
    gaps = ribbon_gaps(h, cell, info["roads"], info["roadHalves"],
                       info.get("roadStyles", ["road"] * len(info["roads"])),
                       frozen_rows(frozen_points(a, cell), cell))
    bumps = sorted(((abs(g), k, x, y) for k, (xs, ys, gs) in enumerate(gaps)
                    for x, y, g in zip(xs, ys, gs) if abs(g) > EVEN_TOL), reverse=True)
    report["road_bumps"] = "%d rows over %.1f px, %.1f px at most" % (
        len(bumps), EVEN_TOL, bumps[0][0] if bumps else 0.0)
    high = [b for b in bumps if b[0] > ROAD_BUMP]
    if high or len(bumps) > ROAD_BUMPS_ALLOWED:
        problems.append("%d road rows off the ground over %.1f px (allowed %d), %d over "
                        "%.1f px, first: %s" % (
                            len(bumps), EVEN_TOL, ROAD_BUMPS_ALLOWED, len(high), ROAD_BUMP,
                            ", ".join("road %d (%d, %d) %.1f px" % (k, x, y, g)
                                      for g, k, x, y in bumps[:6])))

    # The roads' slopes: no slope breaking at a row (a dihedral across the road), on the
    # island's roads nor by a bridge
    creases = ribbon_creases(h, cell, info["roads"], info["roadHalves"],
                             info.get("roadStyles", ["road"] * len(info["roads"])))
    near_deck = ndimage.binary_dilation(bridge, iterations=int(KINK_NEAR_DECK // cell))
    kinks = []
    for k, (xs, ys, cs) in enumerate(creases):
        style = info.get("roadStyles", ["road"] * len(info["roads"]))[k]
        island_road = style == "road" and info["roadHalves"][k] <= ISLAND_ROAD_HALF
        for x, y, c in zip(xs, ys, cs):
            if c > ROAD_KINK:
                i = min(info["cols"] - 1, max(0, int(round(x / cell))))
                j = min(info["rows"] - 1, max(0, int(round(y / cell))))
                kept = any(np.hypot(x - ex, y - ey) <= er
                           for ex, ey, er, _ in KINK_EXCEPTIONS)
                kinks.append((c, k, x, y, island_road or bool(near_deck[j, i]), kept))
    kinks.sort(reverse=True)
    strict = [kink for kink in kinks if kink[4]]
    failing = [kink for kink in kinks if not kink[5]]
    report["road_kinks"] = "%d rows over %.0f° (%d on the island's roads or by a bridge, " \
        "%d kept as exceptions), %.1f° at most" % (
            len(kinks), ROAD_KINK, len(strict), len(kinks) - len(failing),
            kinks[0][0] if kinks else 0.0)
    if failing:
        problems.append("%d road rows bending over %.0f°, first: %s" % (
            len(failing), ROAD_KINK, ", ".join(
                "road %d (%d, %d) %.0f°" % (k, x, y, c)
                for c, k, x, y, _, _ in failing[:6])))

    # Les maisons : chaque porte habitée hors de la ville au bord d'un chemin
    # (house_paths.py, ses exceptions justifiées)
    alone = house_paths.check(info, biomes, props)
    report["houses_without_path"] = "%d" % len(alone)
    if alone:
        problems.append("%d maisons habitées sans chemin, d'abord : %s" % (
            len(alone), ", ".join("%s (%d, %d) à %d px" % w for w in alone[:6])))

    # The rivers: no river cut (dry along its line) nor stopping short of its mouth
    cut = cut_rivers(water | bridge, info.get("rivers", []), cell)
    report["rivers_cut"] = "%d rivers, %d cuts" % (len(info.get("rivers", [])), len(cut))
    if cut:
        problems.append("%d river cuts (dry over %d px along its line), first: %s" % (
            len(cut), RIVER_GAP, ", ".join("river %d (%d, %d) %d px" % c
                                           for c in cut[:6])))

    # Lava Works' valley of forges: its lava one network, its pieces on dry ground
    report["forge_valley"], more = forge_valley(lava, props, types, cell)
    problems += more

    # Files the island names
    for key in ("minimap", "mapTiles", "shore"):
        if info.get(key) and not os.path.exists(os.path.join(base, info[key])):
            problems.append("missing %s" % info[key])
    # (the decals in their atlas pages, decal_atlas.py: within hub-decals.ts' limits,
    # each rectangle on its page)
    decals, pages = info.get("decals", []), info.get("decalPages", [])
    if len(decals) > MAX_DECALS:
        problems.append("%d decals (%d at most)" % (len(decals), MAX_DECALS))
    if len(pages) > MAX_DECAL_PAGES:
        problems.append("%d decal pages (%d at most)" % (len(pages), MAX_DECAL_PAGES))
    for page in pages:
        path = os.path.join(base, page["image"])
        if not os.path.exists(path):
            problems.append("missing decal page %s" % page["image"])
            continue
        with open(path, "rb") as f:
            head = f.read(24)
        pw = int.from_bytes(head[16:20], "big")
        ph = int.from_bytes(head[20:24], "big")
        if (pw, ph) != (page["width"], page["height"]) or max(pw, ph) > ATLAS_MAX:
            problems.append("decal page %s: %d x %d" % (page["image"], pw, ph))
        # (its half, the phones' and tablets': made again after each painting over)
        half = os.path.join(base, half_name(page["image"]))
        if not os.path.exists(half):
            problems.append("missing half page %s" % half_name(page["image"]))
        elif half_page(Image.open(path)).tobytes() != \
                Image.open(half).convert("RGBA").tobytes():
            problems.append("half page %s: not its page's any more (run "
                            "tools/hub/decal_atlas.py)" % half_name(page["image"]))
    for k, decal in enumerate(decals):
        if "image" in decal or not 0 <= decal.get("page", -1) < len(pages):
            problems.append("decal %d: not in a decal page" % k)
            continue
        rx, ry, rw, rh = decal["rect"]
        page = pages[decal["page"]]
        if rx < 0 or ry < 0 or rx + rw > page["width"] or ry + rh > page["height"] or \
                rx % ATLAS_ALIGN or ry % ATLAS_ALIGN:
            problems.append("decal %d: its rectangle off its page" % k)
    if info.get("glow") and not os.path.exists(os.path.join(base, info["glow"]["image"])):
        problems.append("missing glow map")
    # (the hub's shaders read a point's tile in the index, then its light, hub-light.ts:
    # every tile on the grid, every slot in the image, a column and row a byte each)
    glow = info.get("glow")
    if glow:
        if len(glow["boxes"]) != GLOW_LIGHTS:
            problems.append("%d glow lights (expected %d)" % (len(glow["boxes"]),
                                                               GLOW_LIGHTS))
        tiles = glow.get("tiles")
        if not tiles:
            problems.append("glow map without its tiles' index")
        else:
            if len(tiles["index"]) != tiles["columns"] * tiles["rows"]:
                problems.append("glow index: %d tiles for a %d x %d grid" % (
                    len(tiles["index"]), tiles["columns"], tiles["rows"]))
            slots = max(tiles["index"]) + 1
            side = tiles["size"] // info["cell"] + 2 * tiles["gutter"]
            path = os.path.join(base, glow["image"])
            if os.path.exists(path):
                # (a PNG's width and height: its IHDR's first bytes)
                with open(path, "rb") as f:
                    head = f.read(24)
                gw = int.from_bytes(head[16:20], "big")
                gh = int.from_bytes(head[20:24], "big")
                if gw != tiles["across"] * side or \
                        gh < -(-slots // tiles["across"]) * side:
                    problems.append("glow map %d x %d: not %d slots of %d px" % (
                        gw, gh, slots, side))
            if tiles["across"] > GLOW_SLOTS or slots // tiles["across"] >= GLOW_SLOTS:
                problems.append("glow map: %d slots, %d across (a byte each)" % (
                    slots, tiles["across"]))
    # The boost pads (boost_pads.py): on a road's centreline, in its axis, off the
    # bridges, out of the city
    pads = info.get("boostPads", [])
    island_roads = [r for r, style in zip(info["roads"], info.get(
        "roadStyles", ["road"] * len(info["roads"]))) if style == "road"]
    city = next((n for n, b in enumerate(info["biomes"]) if b["id"] == "city"), -1)
    pad_wrong = pad_faults(pads, island_roads, len(island_roads), a, biomes, city, cell)
    report["boost_pads"] = "%d (%d wrong)" % (len(pads), len(pad_wrong))
    if pad_wrong:
        problems.append("%d boost pads wrong, first: %s" % (len(pad_wrong), ", ".join(
            "(%d, %d) %s" % (p[0], p[1], why) for p, why in pad_wrong[:6])))
    # The props driven onto (platforms.py): their jumps' landings at every speed,
    # nothing in their corridors nor round the ship
    platforms = info.get("platforms", [])
    platform_wrong = platform_faults(platforms, h, a, props, types, cell)
    report["platforms"] = "%d strips, %d surfaces, %d jumps (%d wrong)" % (
        sum("a" in p for p in platforms), sum("heights" in p for p in platforms),
        sum("launch" in p for p in platforms), len(platform_wrong))
    if platform_wrong:
        problems.append("%d platforms wrong, first: %s" % (
            len(platform_wrong), "; ".join(platform_wrong[:6])))
    # The decks along curved lines (decks.py): their ends level with the ground, their
    # grade and radius, the ground never through them, their piers on the ground, off
    # the roads and the deep water, the room under them, nothing standing through them
    decks = info.get("decks", [])
    deck_wrong = deck_faults(decks, h, a, props, types, cell, info.get("tunnels", []),
                             info.get("platforms", []))
    report["decks"] = "%d decks, %d px, %d piers (%d wrong)" % (
        len(decks), sum(sum(math.hypot(q[0] - p[0], q[1] - p[1])
                            for p, q in zip(d["line"], d["line"][1:])) for d in decks),
        sum(len(d["piers"]) for d in decks), len(deck_wrong))
    if deck_wrong:
        problems.append("%d decks' faults, first: %s" % (
            len(deck_wrong), "; ".join(deck_wrong[:6])))
    # Gorge rouage's track (gorge_track.py): its lap unbroken from the wall's top
    # round to its foot, its joints with its decks and its tunnel, its road, its grade
    more, track_report = check_gorge_track(info, h, a, _features(base), props)
    report["gorge track"] = track_report.get("track", "")
    problems += more
    # Lava Works' track (lava_track.py): its fixed line's rules (grades, radii, the
    # room between its levels, no pier in the lava, the ways in clear), its pieces on
    # the crater's floor at their profile, on their road, off the lava
    more, lava_report = check_lava_track(info, h, a)
    report["lava track"] = "; ".join(lava_report.values())
    problems += more
    # Its anti-gravity (lava_tower.py): the twisted ribbon's zone on its ridge, the
    # furnace tower's wall (its foot and rim level, its forecourt, its lane in its
    # sheet, the lap across it from the ribbons' end to the descent's start), the
    # roof level under its road, nothing in their way
    more, tower_report = check_lava_tower(info, h, a, props, _features(base))
    report["lava tower"] = "; ".join(tower_report.values())
    problems += more
    # Its race on the island (lava_race.py, its problems with the races' below:
    # circuit_races.py check): its line, checkpoints by level (one every less than
    # half a turn down the spiral), item boxes, dome
    from lava_race import check as check_lava_race
    report["lava race"] = check_lava_race(base)[1]
    # L'usine de robots (robot_factory.py, ses problèmes avec ceux des courses :
    # circuit_races.py check) : sa ligne, ses points de passage, ses boîtes, son dôme
    from robot_factory import check as check_factory_race
    report["factory race"] = check_factory_race(base)[1]
    # La Soirée de Gala (gala_palace.py, ses problèmes avec ceux des courses) : sa
    # ligne, ses points de passage, ses boîtes, son dôme
    from gala_palace import check as check_gala_race
    report["gala race"] = check_gala_race(base)[1]
    # La Forêt des Champignons (mushroom_forest.py, ses problèmes avec ceux des
    # courses) : sa ligne, ses points de passage, ses boîtes, son dôme, ses rebonds et
    # son courant (features.json)
    from mushroom_forest import check as check_mushroom_race
    report["mushroom race"] = check_mushroom_race(base)[1]
    # Le Labo Toxique (toxic_lab.py, ses problèmes avec ceux des courses) : sa ligne
    # dépliée à la couture de la paroi, ses points de passage, ses boîtes, son dôme ;
    # sa paroi (wall_fold.py check)
    from toxic_lab import check as check_lab_race, check_wall as check_lab_wall
    report["lab race"] = check_lab_race(base)[1]
    lab_problems, lab_report = check_lab_wall(info, h, props, _features(base))
    problems += lab_problems
    report["lab wall"] = lab_report
    # La Mine de cristaux (crystal_mine.py) : sa ligne, ses points de passage, ses
    # boîtes, son dôme
    from crystal_mine import check as check_mine_race
    report["mine race"] = check_mine_race(base)[1]
    # Retro City et la Visite Urbaine (retro_city.py, visite_urbaine.py) : leurs
    # lignes, leurs points de passage, leurs boîtes, leurs dômes
    from retro_city import check as check_city_race
    from visite_urbaine import check as check_urban_race
    report["city race"] = check_city_race(base)[1]
    report["urban-tour race"] = check_urban_race(base)[1]
    # Les luminaires des routes (road_lights.py) : aucun sur une route, un pont, l'eau, ni
    # devant une porte
    more, report["road lights"] = road_lights.check(info, a, props)
    problems += more
    more, report["night marks"] = night_marks.check(info, props)
    problems += more
    # La ville vivante (city_life.py) : ses seize commerces, rien sur une route ni un défi
    from city_life import check as check_city_life
    more, report["city life"] = check_city_life(info, props)
    problems += more
    # Gorge rouage's machinery, stands and shortcut (gorge_works.py): its pieces on
    # dry ground off the track (the wheels in the water), its planks level with the
    # lacets, carried by their wheel
    more, works_report = check_gorge_works(info, h, a, props)
    report["gorge works"] = works_report.get("works", "")
    problems += more
    # Its enriched decor (gorge_machines.py): nothing drawn on the track, its decks,
    # the wall's sheet nor in the water; its gantries' pipes high over the road; the
    # pieces with no solid over the kart; its great gears out of their rock
    more, machines_report = check_gorge_machines(info, h, a, props)
    report["gorge machines"] = machines_report.get("machines", "")
    problems += more
    # Its places and animals (gorge_places.py): no piece nor animal on the track, its
    # decks, the wall's sheet, nor in the water; each place reached driving from a road
    more, places_report = check_gorge_places(info, h, a, biomes, props)
    report["gorge places"] = places_report.get("places", "")
    problems += more
    # The Mars of the south-west (mars_base.py): no piece nor animal on a road or in the
    # water, the pieces on even ground, each place reached driving from a road and on
    # the red ground (mars_ground.py), no green plant on it, the robot factory off it
    more, mars_report = check_mars_base(info, h, a, biomes, props)
    report["mars base"] = mars_report.get("places", "")
    report["mars ground"] = mars_report.get("ground", "")
    problems += more
    # The north mountain's places and animals (alpine_north.py): each place a site, its
    # pieces on level ground off the roads and the water, a path reaching it; each
    # species there
    more, north_report = check_alpine_north(info, h, a, biomes, props)
    report["north mountain"] = north_report.get("north", "")
    problems += more
    # The north massif (north_relief.py): its sites reached driving from a road
    more, massif_report = check_north_relief(info, h, a)
    report.update(massif_report)
    problems += more
    # The north-west heights' places (highlands_west.py): each place a site, its pieces
    # on level ground off the roads and the water, a path reaching it; the macaques at
    # the hot springs' pools, the torii along the shrine's path
    more, west_report = check_highlands_west(info, h, a, biomes, props)
    report["north-west heights"] = west_report.get("north-west", "")
    problems += more
    # The rare animals (rare_fauna.py): the white fox's places by its shrine, on dry
    # ground off the roads, clear of the props
    more, rare_report = check_rare_fauna(info, h, a, props)
    report["rare fauna"] = rare_report.get("rare fauna", "")
    problems += more
    # The open lands' places (open_lands.py): each place a site, its pieces on level
    # ground off the roads and the water, a path reaching it; the ducks on the lake
    more, open_report = check_open_lands(info, h, a, biomes, props)
    report["open lands"] = open_report.get("open lands", "")
    problems += more
    # The poorest biomes' animals (biome_fauna.py): the pigeons, the salamanders and
    # the snails there, each in its biome, off the roads, the water and the lava
    more, fauna_report = check_biome_fauna(info, h, a, biomes, props)
    report["poorest biomes"] = fauna_report.get("poorest biomes", "")
    problems += more
    # The mushroom forest's treants (treant.py): one or two, their lanes flat in the
    # forest, off the roads, the water and the lava
    more, treant_report = check_treants(info, h, a, biomes, props)
    report["treants"] = treant_report.get("treants", "")
    problems += more
    # The hint steles (hint_steles.py): each one listed and placed, in its biome, off
    # the roads and the water, on flat ground, at its distance from its animal's site
    more, stele_report = check_hint_steles(info, h, a, biomes, props)
    report.update(stele_report)
    problems += more
    # Wukong's clearing (bamboo_grove.py): his arena, its floor flat, its perches and
    # shrine on it as listed, nothing else standing there, its wall, its trail in
    more, grove_report = check_bamboo_grove(info, h, a, props)
    report.update(grove_report)
    problems += more
    # Bourbeux's clearing (bourbeux_glade.py): its floor flat, dry and clear, his puddles
    # apart on it, its trees round it, its way in open
    more, glade_report = check_bourbeux_glade(info, h, a, props)
    report.update(glade_report)
    problems += more
    # The Kraken's cove (kraken_cove.py): its arena all sea, clear, its organs, its buoys
    more, cove_report = check_kraken_cove(info, a, props)
    report.update(cove_report)
    problems += more
    # The Azure Dragon's terrace (dragon_terrace.py): its floor flat, dry and clear, off
    # the roads, its lanterns round it, its way in open
    more, terrace_report = check_dragon_terrace(info, h, a, props)
    report.update(terrace_report)
    problems += more
    # The Eagle's aerie (eagle_aerie.py): its floor flat, dry and clear at its height
    more, aerie_report = check_eagle_aerie(info, h, a, props)
    report.update(aerie_report)
    problems += more
    # The Frost Colossus's arena (frost_arena.py): its floor flat, dry, clear, all tundra,
    # its trail up to it
    more, frost_report = check_frost_arena(info, h, a, biomes, props)
    report.update(frost_report)
    problems += more
    # The Lava Titan's crater (titan_crater.py): its floor, its lake, its ledge, its breach
    more, titan_report = check_titan_crater(info, h, a, props)
    report.update(titan_report)
    problems += more
    # The Great Canyon of the Winds (wind_canyon.py): its floor, its level places, its trail
    more, canyon_report = check_wind_canyon(info, h, a, props)
    report.update(canyon_report)
    problems += more
    # The Phantom Captain's beach (ghost_beach.py): its sand flat, dry, clear, its trail
    more, ghost_report = check_ghost_beach(info, h, a, biomes, props)
    report.update(ghost_report)
    problems += more
    # The Thousand Bulbs Fair (prairie_fair.py): its ground, its fields, its ways
    more, fair_report = check_prairie_fair(info, h, a, biomes, props)
    report.update(fair_report)
    problems += more
    # The Harvester's close (harvest_field.py): its floor flat, dry, clear, its trail
    more, harvest_report = check_harvest_field(info, h, a, biomes, props)
    report.update(harvest_report)
    problems += more
    # The Celestial Carp's basin (carp_falls.py): its meadow, its basin, its fall, its brook
    more, carp_report = check_carp_falls(info, h, a, props)
    report.update(carp_report)
    problems += more
    # The village on stilts (brumevase.py): its lagoon, its fords, its islet, its trails
    more, fishers_report = check_brumevase(info, h, a, props)
    report.update(fishers_report)
    problems += more
    # The karts' crazy golf (giants_golf.py): its ground as the game reads it, its trails
    more, golf_report = check_giants_golf(info, h, a, props)
    report.update(golf_report)
    problems += more
    # The lost city (ixcalune.py): its level ground, its well, its ways; the whole jungle's
    # undergrowth (jungle_floor.py)
    more, lost_report = check_ixcalune(info, h, a, props)
    report.update(lost_report)
    problems += more
    # The sleeping sand worm's basin (sandworm.py): its dunes as the game reads them, its trails
    more, sleeper_report = check_sandworm(info, h, a, props)
    report.update(sleeper_report)
    problems += more
    # The relay by the central crossroads (wind_relay.py): its level ground, its lanes
    more, relay_report = check_wind_relay(info, h, a, props)
    report.update(relay_report)
    problems += more
    more, floor_report = check_jungle_floor(info, h, a, biomes, props)
    report.update(floor_report)
    problems += more
    # The alley of the torii (torii_coast.py): its terrace, its court, its ford
    more, torii_report = check_torii_coast(info, h, a, props)
    report.update(torii_report)
    problems += more
    # The stranded cargo plane, the Black Coast (east_coast.py): their ground as the game reads
    # it, their trails
    more, east_report = check_east_coast(info, h, a, biomes, props)
    report.update(east_report)
    problems += more
    # Hautebranche, the village in the trees (canopy_village.py): its ground as the game reads it,
    # its trails
    more, perched_report = check_canopy_village(info, h, a, biomes, props)
    report.update(perched_report)
    problems += more
    # The Great Orrery of the World's End (north_orrery.py): its terrace, its trails
    more, orrery_report = check_north_orrery(info, h, a, props)
    report.update(orrery_report)
    problems += more
    # The beavers' great dam (beaver_dam.py): its two levels, its waters, the jump's way clear
    more, dam_report = check_beaver_dam(info, h, a, props)
    report.update(dam_report)
    problems += more
    # The giant sandcastle's beach (sand_castle.py): level, its pools, the jump's way clear
    more, sand_report = check_sand_castle(info, h, a, props)
    report.update(sand_report)
    problems += more
    # The frogs' great orchestra (frog_orchestra.py): level, its shallow pools, the drums' way clear
    more, frog_report = check_frog_orchestra(info, h, a, props)
    report.update(frog_report)
    problems += more
    # The bamboo grove's biome round it (bamboo_biome.py): one piece round the
    # clearing, its discoveries, its red pandas and cranes, no cherry tree in its core
    more, bamboo_report = check_bamboo_biome(info, h, a, biomes, props)
    report.update(bamboo_report)
    problems += more
    # The tundra (tundra_biome.py): one piece, no tree in its core, its discoveries,
    # its musk oxen and ptarmigans
    more, tundra_report = check_tundra_biome(info, h, a, biomes, props)
    report.update(tundra_report)
    problems += more
    # The basalt coast (basalt_biome.py): one piece, its cliffs over the sea, no road,
    # no tree in its core, its discoveries, its puffins and seals
    more, basalt_report = check_basalt_biome(info, h, a, biomes, props)
    report.update(basalt_report)
    problems += more
    # The sandstone pillars (sandstone_biome.py): one piece, its deep gorges, its high
    # falls, its places, its golden monkeys and gorals, no point with no way out
    more, sandstone_report = check_sandstone_biome(info, h, a, biomes, props)
    report.update(sandstone_report)
    problems += more
    # The prelude's island (prelude_island.py): one piece, its basin walled, its flat
    # arenas, its tunnel under the sea covered everywhere, its two portals, its mentor
    more, prelude_report = check_prelude_island(info, h, a, biomes, props)
    report.update(prelude_report)
    problems += more
    # The pirates' hideout (pirate_cove.py): its site, its canal joined to the open
    # sea, its ship, its cave among the tunnels, its chest, its landing at its floor
    more, pirate_report = check_pirate_cove(info, h, a, props)
    report.update(pirate_report)
    problems += more
    # Lava Works' crater's walls and rim (lava_walls.py): its falls each in its pool,
    # its pieces on the walls and the rim on dry level ground, its tall ones over the
    # rim
    more, walls_report = check_lava_walls(info, h, a, props)
    report.update(walls_report)
    problems += more
    # Its rock arch (lava_arch.py): its tunnel among the island's (not roofed), its
    # ledges exactly at the tunnel's floor, its crown well over it, no road nor lava on
    # it, off the wall's foot
    more, arch_report = check_lava_arch(info, h, a, props)
    report.update(arch_report)
    problems += more
    # Its floor's decor (lava_floor.py): its pieces all laid, on the floor's level,
    # none on a road, a tunnel's mouth, the lava, a pier, nor under a deck lower than
    # its top
    more, floor_report = check_lava_floor(info, h, a, props)
    report.update(floor_report)
    problems += more
    # The talking characters (npcs.py): Brumaire and Boulon, a name and a line each,
    # their prop at their foot, off the roads, the water and the lava
    more, npc_report = check_npcs(info, h, a, props)
    report.update(npc_report)
    problems += more
    # La mise à l'échelle (world_scale.py) : aucun décor de sa table au-delà de sa taille
    more, scale_report = check_world_scale(props, info["propTypes"])
    report.update(scale_report)
    problems += more
    # Tharsis' relief (mars_relief.py): 4 to 8 dust devils, each loop whole on the red
    # ground, off the roads and the water
    more, relief_report = check_mars_relief(info, h, a, biomes, props)
    report["tharsis"] = relief_report.get("tharsis", "")
    problems += more
    # Its sky (gorge_sky.py): the airship laid once, its gondola high over the ground
    # all round its loop
    more, sky_report = check_gorge_sky(info, h, props)
    report["gorge sky"] = sky_report.get("sky", "")
    problems += more
    # Its back way in (gorge_back.py): the tunnel climbing up through the east
    # plateau's flank, its grade, the rock over it, its approaches on its line; the
    # road from the desert road, its grade, joined at both ends; no tunnel across it
    more, back_report = check_gorge_back(info, h, a, props, types, cell)
    report["gorge back way"] = back_report.get("back way", "")
    problems += more
    # Its copper mine (gorge_mine.py): its galleries level under the rock (COVER px of
    # it over them at least), its footprint off the track, the decks, the wall's
    # sheet, the roads, the water and the other tunnels, its mouth's bank at its floor,
    # its pieces on its floor, its rubble's high parts off the lanes (RUBBLE_CLEAR), no
    # animal in it
    more, mine_report = check_gorge_mine(info, h, a, props, types, cell)
    report["gorge mine"] = mine_report.get("mine", "")
    problems += more
    # The circuits' traps and belts (circuit_features.py): in their squares, on land
    report["features"], more = check_features(base, water, cell)
    problems += more
    # Gorge rouage's relief (gorge.py): its plateau, its low level, its dry beds and
    # their falls' steps, its west wall's face, its massif, nobody stuck in it
    more, gorge_report = check_gorge(info, h, biomes, _features(base), a, props)
    report["gorge"] = "; ".join("%s: %s" % kv for kv in gorge_report.items())
    problems += more
    # (each circuit's starting grid painted on its decal, on its road: circuits.py)
    report["starting grids"], more = check_grids(base, info)
    problems += more
    # The races run on the island itself (circuit_races.py, races.json): written, up
    # to date, their racing line on the island's road, their checkpoints in lap order,
    # their dome round them
    # (a tunnel's tube and its portals' strips: no road's flag on the ground over
    # them, its floor a road)
    report["island races"], more = check_races(base, road | bridge | ((a & 0x03) > 0),
                                               water, cell)
    problems += more
    # The arenas' battles played on the island itself (arena_battles.py, arenas.json)
    report["island battles"], more = check_arenas(base)
    problems += more
    # The tremplins over the deep rivers (river_jumps.py): each pair in line, the jump
    # passing at 100cc's full speed, falling in slow (the shallows' bits 2..3: wadeable)
    deep = water & ((a & 0x0C) == 0) & ~lava
    report["river_jumps"], more = check_jumps(
        h, deep, biomes, [b.get("ground", 1) for b in info["biomes"]], props, types, cell)
    problems += more
    # The rivers' fords (fords.py, FORD_RIVERS: all three): one every FORD_GAP px at most where one can be
    # (no bridge, fall, lake, gorge nor made thing there: ford_valid, the export's own
    # rule read back from the island), each waded from bank to bank (three lines a cell
    # apart: no deep point, a bank the kart drives out by on both sides)
    biome_names = [b["id"] for b in info["biomes"]]
    fords = info.get("fords", [])
    ford_gaps, ford_broken = ford_faults(h, a, biomes, biome_names, info["rivers"],
                                         fords, props, types, cell, FORD_GAP)
    report["fords"] = "%s; %d stretches over %d px without, %d not waded across" % (
        ", ".join("%d on river %d" % (sum(1 for f in fords if f[4] == r), r)
                  for r in FORD_RIVERS), len(ford_gaps), FORD_GAP, len(ford_broken))
    if ford_gaps:
        problems.append("%d stretches of the rivers with no ford over %d px, first: "
                        "%s" % (len(ford_gaps), FORD_GAP, ", ".join(
                            "river %d from %d to %d px" % g for g in ford_gaps[:6])))
    if ford_broken:
        problems.append("%d fords not waded from bank to bank, first: %s" % (
            len(ford_broken), ", ".join("(%d, %d) %s" % f for f in ford_broken[:6])))
    # The narrow watercourses (shallows.py narrow_water: a brook narrower than the
    # kart): never deep (but the city's canals and the sea's notches)
    liquid = water & ~lava
    if "snow" in biome_names:
        liquid &= biomes != biome_names.index("snow")
    brook = narrow_water(liquid)
    for name in ("city", "sea"):
        if name in biome_names:
            brook &= biomes != biome_names.index(name)
    drowned = np.argwhere(brook & ((a & 0x0C) == 0))
    report["narrow_deep"] = "%d (of %d narrow water points)" % (len(drowned),
                                                                int(brook.sum()))
    if len(drowned) > NARROW_DEEP_ALLOWED:
        problems.append("%d points of narrow watercourses deep (allowed %d), first: %s" % (
            len(drowned), NARROW_DEEP_ALLOWED, ", ".join(
                "(%d, %d)" % (i * cell, j * cell) for j, i in drowned[:6])))
    # The falls' veils on the relief (waterfalls.py settle_falls): none whose top stands
    # over the ground upstream of its lip, nor whose foot floats over its pool
    veil = types.index("waterfall") if "waterfall" in types else -1
    gaps = [(p[1], p[2], *veil_gaps(h, cell, *p[1:5])) for p in props if p[0] == veil]
    off = [g for g in gaps if g[2] > TOP_GAP or g[3] > FOOT_GAP]
    # (their mist at their foot: on the water of the lower pool, near the veil)
    mists = mist_gaps(h, water & ~lava & ~bridge, cell, props, types)
    lost = [m for m in mists if m[2] is None or m[2] > MIST_NEAR
            or abs(m[3]) > MIST_GAP or not m[4]]
    report["waterfalls"] = (
        "%d veils, top %.1f px, foot %.1f px over at most; %d mist patches, %.0f px "
        "from their veil's foot, %.1f px off its pool at most" % (
            len(gaps), max([g[2] for g in gaps] + [0]), max([g[3] for g in gaps] + [0]),
            len(mists), max([m[2] or 0 for m in mists] + [0]),
            max([abs(m[3]) for m in mists] + [0])))
    if lost:
        problems.append(
            "%d mist patches off their fall's foot (over %.0f px from its veil, over "
            "%.0f px off its pool, or not on the water), first: %s" % (
                len(lost), MIST_NEAR, MIST_GAP, ", ".join(
                    "(%d, %d) %s px away, %+.1f px, %s" % (
                        m[0], m[1], "no veil" if m[2] is None else "%.0f" % m[2], m[3],
                        "wet" if m[4] else "dry") for m in lost[:6])))
    if off:
        problems.append("%d waterfall veils in the air (top over %.0f px above the ground "
                        "upstream or foot over %.0f px above its pool), first: %s" % (
                            len(off), TOP_GAP, FOOT_GAP, ", ".join(
                                "(%d, %d) top %+.0f foot %+.0f" % g for g in off[:6])))
    # The high falls (waterfalls.py lay_fall, `plungefall`): each one jet of
    # PLUNGE_MIN px at least, its top at its lip's water, its foot on its pool, its
    # sheet against the face (not through the relief), its mist on its pool
    plunge = types.index("plungefall") if "plungefall" in types else -1
    jets = [(p[1], p[2], p[3] / 100 * 30, *plunge_gaps(h, cell, *p[1:5]))
            for p in props if p[0] == plunge]
    wet = water & ~lava & ~bridge
    mist_type = types.index("mist") if "mist" in types else -1
    bare = [j for j in jets if not any(
        p[0] == mist_type and np.hypot(p[1] - j[0], p[2] - j[1]) < MIST_NEAR + j[2] / 4
        for p in props)]
    bad = [j for j in jets if j[2] < PLUNGE_MIN - 1 or abs(j[3]) > TOP_GAP
           or abs(j[4]) > FOOT_GAP or j[5] > PLUNGE_THROUGH
           or not wet[min(h.shape[0] - 1, int(round(j[1] / cell))),
                      min(h.shape[1] - 1, int(round(j[0] / cell)))]]
    report["high falls"] = (
        "%d veils of %.0f to %.0f px, top %+.1f px off their lip, foot %+.1f px over "
        "their pool, %.1f px through the relief at most; %d without mist" % (
            len(jets), min([j[2] for j in jets], default=0),
            max([j[2] for j in jets], default=0),
            max([j[3] for j in jets] + [0], key=abs),
            max([j[4] for j in jets] + [0], key=abs),
            max([j[5] for j in jets] + [0]), len(bare)))
    if bad or bare:
        problems.append("%d high falls off the relief (top over %.0f px off the lip, "
                        "foot over %.0f px off the pool, over %.0f px through the "
                        "relief, off the water or under %.0f px), %d without mist, "
                        "first: %s" % (
                            len(bad), TOP_GAP, FOOT_GAP, PLUNGE_THROUGH, PLUNGE_MIN,
                            len(bare), ", ".join(
                                "(%d, %d) %.0f px top %+.1f foot %+.1f through %.1f" % j
                                for j in (bad + bare)[:6])))
    if not os.path.exists(os.path.join(base, "far.bin")):
        problems.append("missing far.bin (run tools/hub/far_terrain.py)")

    report["heights"] = [round(float(h.min())), round(float(h.max()))]
    report["problems"] = problems
    if "--json" in sys.argv:
        print(json.dumps(report, indent=2))
    else:
        for k, v in report.items():
            if k != "problems":
                print("%s: %s" % (k, v))
        print("OK" if not problems else "PROBLEMS:\n- " + "\n- ".join(problems))
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()
