# Hub: the islands

`island1_map.py` generates the first island from the layout written at its top (coast,
ranges, volcano, alien crater, rivers, lakes, biome seeds, sites, roads). Each step
below lives in its own module of `tools/hub/`; this file describes them in the order
of the code. Run it with the project's venv:

    python3 -m venv .venv && .venv/bin/pip install numpy scipy pillow
    .venv/bin/python tools/hub/island1_map.py            # -> tools/hub/out/island1-preview.png, island1-relief.png
    .venv/bin/python tools/hub/island1_map.py --export   # + the runtime data in src/assets/hub/island1/
    .venv/bin/python tools/hub/far_terrain.py            # far.bin, read back from the regions
    .venv/bin/python tools/hub/painted_map.py            # map/, the big map (M), after the export
    .venv/bin/python tools/hub/check_island.py           # the checks (see "Checks" at the end)
    .venv/bin/python tools/hub/circuit_races.py          # races.json alone (the export writes it too)

Scale: 28 672 x 24 576 map px, a 1792 x 1536 grid of 16 px cells (`CELL`, the terrain's
facets; 14 x 12 regions of 128), heights up to `HEIGHT_MAX` 900 px for 1.0 (the volcano goes above: 1 484 px
today). A kart goes ~1.4 px/tick at 100cc (84 px/s), ~1.6 at 150cc: ~5.5 min west to
east. Today's export: 23 biomes, 51 130 props, 72 % land.

## Generation

### Random numbers

Everything is deterministic from `SEED` (1987). Each step draws from its own generator,
`SEED + n` (n from 100 to 2900, one per step, given in each section below; 3000 to
3090: Gorge rouage's, `gorge.py`), or by place
(`local_random.py`, see "Local random numbers"): adding or moving one thing leaves the
others where they were.

### The order of the export

`generate()` builds the layout's fields: the coast polygon roughened by noise, the
lowlands, the mountain ranges (ridged noise along `RIDGES`, the north massif's
creases softened: `north_relief.py`), the volcano and its lava
channels, the alien crash crater, the biomes (nearest seed, warped), the desert's mesas
and dunes, the alien ship's furrow, the swamp's ponds, the lakes (flat at their shore's
level), the rivers carved downhill, the roads (a smoothed band of the relief), the
sites' flat plateaus, the final land and sea, then the altitude and coast overrides of
the biomes.

A river may skirt a circuit's square (its `skirt` in `RIVERS`: `skirt_squares`): the
square laid over its bed would cut it (the Ruisseau du port ran into Dédale Ninja's
castle's south-east corner and stopped dry at (7 028, 5 654), 344 px of its line dry
under the square). Its points (every cell, `densify`'s) within SKIRT_CLEAR (256) px of
the square are pushed out to that distance (round the corners), the push smoothed
along it over SKIRT_SMOOTH (480) px and faded out to its ends, then evenly spaced along
the bend (as many points: its widths and bed beyond the bend as they were, the rest of
the island unchanged: no new fall, the places' names the same). It now runs 256 px
east of the castle's square and round its corner, on down to the city.

`export()` then lays everything in this order. Each step keeps what the previous ones
placed where it was; most remove the plants under their own pieces.

1. `finalize`: the water surfaces, the roads' cut and fill (`ROAD_GRADE` 30 %), the
   bridges' cells, the lava, the banks (`shape_banks`), the frozen water; the flags.
2. `stamp_circuits` (`circuits.py`): the circuits laid into the island, but the late
   ones (`LATE_CIRCUITS`: rooftop-arena, harbour).
3. `place_falls` (`waterfalls.py`): the rivers' falls and rapids.
4. `place_props`: in its own order —
   `place_buildings` (the city's lots, the village and its hamlet, the farms with
   `place_farms` and the gardens with `place_gardens`, the ground flattened under each
   building), `place_crash` (`alien_crash.py`), `place_ruins`, `place_desert_sites`,
   `carve_desert_biomes` / `place_desert_biome_props`, `place_glow_forest`,
   `place_coast_sites`, `place_mountain_sites`, `carve_crystal_waste` /
   `place_crystal_waste_props`, `paint_mars_ground` (`mars_ground.py`: the
   wasteland's south-west given to the red canyon's biome, its light dunes),
   `place_race_buildings`, the banks shaped again,
   `place_swamp_glow`, the plants (`PROP_RULES`), the lampposts (`lay_lampposts`),
   the city's parks, the grass tufts and flowers (`GROUND_COVER`), `lay_city_streets`,
   `place_details`, `place_banks`, `place_fauna`, `place_dino_egg`,
   `place_dragon_bones`, `place_viking_village`, `place_mars_base` (`mars_base.py`:
   the south-west's Mars, its craters dug and the ground flattened under its pieces),
   `place_mars_relief` (`mars_relief.py`: Tharsis' mesas, buttes, fresh craters,
   scree and dust devils).
5. `lay_gorge` (`gorge.py`: Gorge rouage's relief over its zone, the zone's props
   replaced by its own), the late roads (`lay_late_roads`: the last `LATE_ROADS` of
   `ROADS`, the gorge's access road among them (its provisional ramp is gone);
   `settle_roads` after each batch) and the late circuits, then `clear_late_ground`
   and their lampposts.
6. `lay_bridges` (`bridges.py`).
7. `lay_mountain_roads` (`mountain_roads.py`).
8. `lay_trails` (`trails.py`).
9. The dressed sites: `dress_forge_valley`,
   `dress_ninja_village`, then `dress_woodland` (`woodland.py`) and
   `place_country_landmarks`, then `dress_soup_forest`, `dress_potage_forest`, `dress_potage_lights`, `dress_valhalla`,
   `dress_frost_peak`, `dress_harbour`, `dress_tina`, `dress_rooftop`, `dress_orbital`,
   `dress_urban_tour`; each light of its own added to the glow map as it is placed.
10. `place_hill_landmarks` (`landmarks_hills.py`).
11. `lay_tunnel` (`tunnels.py`), `lay_gate` (`valhalla_gate.py`: Valhalla's crater's
    tunnel, its ground shaped at step 2 with the crater, `valhalla_crater.py`),
    `lay_detour` (`valhalla_detour.py`: its lap's two passages, their tunnels through
    the peak one under the other and their four wooden bridges, their ground and
    decks shaped at step 2 too) and
    `dress_crater` (`valhalla_decor.py`), then `lay_half_tunnels`
    (`mountain_roads.py`).
11b. `lay_crystal_trails` (`crystal_trails.py`).
12. `place_signposts` (`signposts.py`).
12b. `lay_alpine_north`, `lay_highlands_west`, `lay_open_lands`, then
    `sign_late_places` (`signposts.py`): their places named where their paths leave
    the roads (`sign_forks_and_gorge`, last of the props after `lay_mars_fauna`: the
    trails' forks and Gorge rouage's places).
13. `lay_quays` (`quays.py`), then `lay_promenade` (`promenade.py`).
14. `soften_steps` (`soft_steps.py`), then `lay_footings` (`footings.py`).
15. `lay_streams` (`streams.py`).
16. `dress_gala_gardens` (after the streams: their search for sources walks round every
    prop), `dress_city_park` (`city_park.py`), `fence_harbour` (`harbour_fence.py`).
17. `even_roads` (`road_surface.py`, after `lay_climbs` and `flatten_zones`, last of
    the relief), after `embank_roads`: every road's ground smooth under its ribbon,
    no bump nor edge across it. Then `glow_atlas`: the
    glow map; the sites, `snow_fringe` (`snow_fringe.py`: Frost Peak's and Patinoire
    Glacier's snow eased into the rock, their firs), and `clear_arches` (`arches.py`):
    nothing in the sites' arches. The tremplins (`lay_river_jumps`, off:
    `RIVER_JUMPS`), the big rivers' fords (`lay_fords`, `fords.py`), then
    `settle_falls` (`waterfalls.py`) on the heights as written: every fall's veil
    slid onto its pools (see "Waterfalls and rapids"). The animals (`place_wildlife`),
    then, last of the props, `lay_platforms` (`platforms.py`): the props driven onto,
    the jumps of their own placed, their landings cleared (see "Props driven onto"),
    and `lay_decks` (`decks.py`): the decks along curved lines, their piers
    (see "Decks along curved lines"). After Gorge rouage's works, places and sky,
    `lay_mars_fauna` (`mars_base.py`): the wasteland's robots, jerboas, scorpions and
    lizards.
18. `grow_south` (2026-12-21, again 2026-12-22 for the prelude's island): the island
    grown south by EXTRA_ROWS (two rows of regions, 256 cells) under the layout's frame. Every step above draws in that frame (W x H,
    1792 x 1280: the layout's fractions, the noises, the masks); here every point's
    array (`fin`'s, the heights, flags, biomes, shore) is padded with copies of its last
    row (the open sea along the whole south edge), so nothing above it changes: the
    140 old regions' files, landmarks.json, features.json, glow.png identical (checked
    byte for byte; minimap.png, shore.png identical over the old rows; map.png's 256
    colours chosen again, ±2 on average), every coordinate as it was (saves,
    challenges, records, places). The region files, island.json's `rows` and
    `regionRows`, the maps and far.bin (`far_terrain.py` reads the size) follow;
    the engine reads the size from island.json (no constant of the size in the game:
    island.ts, chunks.ts, hub-far.ts, hub-water.ts, hub-map).
19. The files: the regions, their props, `landmarks.json`, `glow.png`, `minimap.png`,
    `shore.png`, the decals' atlas (`write_atlas`) and `island.json` (see "Runtime data").

### Local random numbers (`local_random.py`, `check_locality.py`)

The placers that scatter over the whole island draw by position, so placing something
in one place moves nothing elsewhere: `local_uniform(seed, *keys, n)` hashes
(splitmix64, vectorised) the seed and a place (a tree's x, y; a cell's j, i) into n
uniforms; `local_rng(seed, *keys)` gives a place its own generator.

- `woodland.py`: each tree's numbers from its x, y (SEED + 2031); the groves' themes a
  fixed grid (SEED + 2030).
- `streams.py`: sources tried in the order height x (0.6 + 0.4 x a hash of the cell);
  each stream's meanders, stones, reeds and culverts from its source cell.
- `mountain_sites.py`: candidates ranked by score plus a hashed noise; each hamlet,
  refuge and station from its place.
- `signposts.py`, `landmarks_hills.py`: drawn at each post's or candidate's place.
- `island1_map.py` `place_props`: each city park its own generator; grass and flowers
  their own (SEED + 951). The trees, bushes, rocks, small things, banks and wildlife
  are drawn on fixed grids.

    .venv/bin/python tools/hub/check_locality.py [--hole I,J,SIZE ...] [--margin CELLS] [--keep DIR]

exports the island twice into a temporary directory (never src/assets): as it is and
with empty squares (`export(..., holes)`: nothing placed in them, no stream through
them, their ground kept; by default HOLES, one in the forest west of Valhalla, one
across a stream in the north-west). Outside the squares plus MARGIN (12 cells): the
woods' trees and variants must be identical; the streams that changed must form a chain
from a square (touching it, or pushed by a changed one: lines within PUSH cells,
sources within APART); water and ground outside the changed streams' banks identical.
It lists the other props that differ. Exits 1 otherwise. Today: OK (1 stream gone, 1
come, 4 600 trees identical, no other prop differs). Still global: the mountain sites'
choice of the best places, the streams' greedy choice among themselves,
`place_buildings` (village and city), the dressed sites.

## Relief and water

### Soft steps (`soft_steps.py`)

Where the ground jumped from one level to another (plateaus' rims, flattened bands'
banks, mesas' and dunes' crests, terraces), its facets made angular steps. `export`
calls `soften_steps` after every site is dressed (and after the quays and promenade),
before the footings (no random numbers):

- a step: along a row or column, a rise of STEP_MIN (10) px or more over one or two
  cells, flat on both sides (FLAT_SHARE); an edge: flat (FLAT, 3 px per cell) next to
  steep (STEP_MIN);
- their points and REACH (2) cells round them eased toward their 3x3 mean, PASSES
  times (SHARE), each kept between its neighbours' lowest and highest (no spike); the
  slope never grows beyond the steepest within reach nor beyond CLIFF (CHECKS);
- never touched: roads (ROAD_KEEP), trails (TRAIL_KEEP), water, lava, bridges, sea
  (BANK_KEEP), circuits (CIRCUIT_KEEP), the dressed sites kept (SITE_KEEP), big solid
  props (PROP_KEEP) and PROP_RING round other props but the LOOSE ones, the cliffs
  (steeper than CLIFF, 48 px per cell).

The dressed sites are recorded by `site_dressed(fin, id)` (island1_map.py, through
`soft_steps.dressed_site`; a site dressed twice fails), so a new dressing is kept by
default. Station orbitale is `kept=False` (its dunes rounded too). The gala is dressed
after the rounding. The alien crater is recorded by `place_crash`. The rounding fails if
it moved a point within SITE_KEEP of a kept site; it prints the sites kept and
rounded. `woodland.py` keeps DRESSED_KEEP round the same sites.

`python tools/hub/soft_steps.py [island dir]` counts the steps and edges of an
exported island and lists the biggest. Today: 17 597 step points and 17 192 edges
before, 8 077 and 7 093 after (off the kept ground 9 773 and 11 207 before, 383 and 970
after); 102 622 points moved (up to 45 px); the steepest slope unchanged (228 px per
cell, a cliff).

### The roads' surface (`road_surface.py`)

The engine draws every road (the island's, the circuits' tracks, the trails, the
tunnel's approaches) as a ribbon (chunks.ts): a row of 5 points across every 12 px,
each on the ground, raised as much as the ground bulges between two of them, lifted
1.2 px; the kart rolls on the ground's facets. On the inner side of a turn tighter
than the ribbon's half width (a circuit's hairpin: Frost Peak's (16 956, 5 671), Lava
Works' square corners, Forêt Potage's; a trail's sharp bend, (23 732, 6 069)) a row's
points stand no further across than where its line meets the next row's or the one
before's, the turn's centre (`turnLimits` in chunks.ts, `turn_limits` here, the same
sums): the ribbon is a fan round it. Before, the rows' points crossed past the centre
and the ribbon folded over itself there (90 rows with triangles turned over, up to
630 px² each, drawn twice at two heights; a notch in a trail's bend). Where the ground under a road was not
smooth at the kart's scale, the ribbon stood over the ground the kart rolls on (the
kart sank into a bump of asphalt) or the ground poked through it; from the camera,
8 px over the road, a couple of px reads as a wall. Two causes: the junctions' and
cuttings' smoothing leaving creases and staircases on a steep road (the avalanche
gallery on the climb to the tunnel, (17 749, 5 189): up to 3.8 px), and a drop under
a ribbon's edge where the 16 px grid is coarser than the track (Frost Peak's hairpin
over its gorge, (16 580, 6 606): its cliff top a cell inside the curb, 15 px).

The ribbon could also bend: a slope breaking at a row (`ribbon_creases`, the sharpest
bend between two neighbouring triangles of the ribbon, rims included), an edge across
the road. On the circuits' tracks and the trails there were 249 rows over 25° (79°
at most), four causes: a ribbon wider than the flat its circuit cut, its edge on the
bank or the cliff beside (Volcano Jungle (24 676, 10 050) 73°, its lava stream's bank;
Dédale Ninja's corridors (6 225, 5 457) 37°); a trail's edge on its ridge's flank
((12 650, 3 360) 59°); a circuit's lake reaching under its track's edge
(Valhalla (10 274, 5 196) 41°); the inner side of a
turn tighter than the ribbon's half width (Frost Peak's hairpins: (16 956, 5 671) 79°,
its rows' points crossing, the triangles there folded over: no slope).

`embank_roads` first fills the water and the lava under a ribbon and beyond its edges
(BAND_CELLS 1.5 cells: the facets the edge crosses, a cell's diagonal) at the height of
the lane next to them, on the rows bending over EVEN_CREASE only (Lava Works' lava a
little under its track's edges, its ribbon unbent, as it is), never within
EMBANK_CLEAR (48 px) beyond the ribbon of a row whose middle is wet, on a bridge, on
lava or in the tunnel (a crossing): their water and lava flags cleared, the lily pads,
reeds and fish on them removed (Valhalla's lake's rim, Volcano Jungle's lava
stream's end, a few at the bridges' ends).

`even_roads` (no random numbers) measures each ribbon's gap (`ribbon_gaps`: the most
the ribbon, without its lift, is off the ground in its lane, at its rows and between
them) and bends (`ribbon_creases`); round every row over EVEN_TOL (1 px) or bending
over EVEN_CREASE (15°: the check's limit is 25°; the rows within BRIDGE_KEEP +
CREASE_BRIDGE cells of a bridge's deck left out, its ramp's join to the deck as it is)
it sets the ground across the ribbon and BAND_CELLS beyond its edges to a straight
cross-section (its level and slope fitted every
4 px over the lane, outliers out, smoothed along over 12 px), eased in over EVEN_EASE
(36 px) along the road; repeated (two roads meeting) up to EVEN_PASSES. Never moved:
water, lava, bridges and 40 px of their ramps, the tunnel's tube and portals (rows
over them not measured: their edges are banks, decks, portals), and the ground round
the props laid on it as it is (KEEP_PROPS: Frost Peak's vaults and portals, the
tunnel's portals and sections), nor a building's walls (`keep`, `fin["walls_kept"]`:
Dédale Ninja's castle's terraces, faces and covered parts' walls, every point of its
base off its road's own floor, `ninja_castle.py` relief: before, the band beyond its
ribbon's edges raised the base's points at the foot of its first floor's south face to
the floor's level, 36 px, in three stretches (6 000, 5 520), (6 200, 5 520), (6 320,
5 520): bastions through its face's panels; and cut its second floor's wall down
27 px in notches, (6 240, 5 408), (6 408, 5 408); the castle's ribbon is its lane only
now, `ribbon_half` 30 in circuits.py: the facets under it are its road's own floor,
its curb's reached a facet up a wall or down a face; `_round_creases` leaves the kept
points out of its gaussian too). Props stand at the ground's height (the engine), so
the parapets, galleries and nets follow it. The rows still bending over EVEN_CREASE
then (the inner side of a tight turn: its points on several rows' lines, at odds) are
rounded (`_round_creases`): the ground under them and a row on either side set to a
gaussian of ROUND_SIGMA (12 px) over the roads' own ground (their bands: no cliff
beside them averaged in), ROUND_PASSES (6) times at most. A bump meant by a circuit
stays, rounded; its banked turns and climbs are straight cross-sections already.

Today: 7 962 points moved (up to 56 px: Frost Peak's ledge over its torrent widened a
cell under the curb, (16 600, 6 600); 5.5 px at most in Dédale Ninja's castle, none of
its walls' 3 126 points); 574 rows over 1 px before (111 over 2.5 px,
15.4 px at most), 10 after (1.4 px at most, where two roads meet, each its own
cross-section); 1 212 rows bending over 15° before, 23 after (none over 25°).

### Big props' footings (`footings.py`)

The engine stands a prop at the ground's height at its centre: on a slope its downhill
feet floated. `export` calls `lay_footings` after the steps are rounded (no random
numbers): for each big solid prop (FOOTPRINTS and RUIN_FOOTPRINTS from
`island1_map.py`, FOOTINGS and FOOTING_VARIANTS here), biggest first, the points under
its footprint and a cell round it are levelled to the height at its centre, eased over
EASE, when the ground dips more than TOLERANCE px. Never touched: roads, trails
(TRAIL_KEEP), bridges, water, lava (BANK_KEEP), sea, circuits, points a bigger prop
levelled; a footprint straying more than MAX_STEP px (a cliff) is left as it was.

What is left the models carry down themselves: `hub-props.ts` FOOTING_Z (-35 model
units) extends the base of the PLINTHS types (houses, ruined walls, watchtowers,
forges, crucibles, lighthouses, fishing huts, chalets, hoodoos, the pagoda...) under
the ground. The ruined walls' extended base is their darker base course (RUIN_DARK).
`floating` measures each big prop as the engine draws it (AIRBORNE skipped): the export
prints those floating more than TOLERANCE px, `check_island.py` counts them
(`props_floating`, PROPS_FLOATING_ALLOWED 0).

Today: 72 of 1 138 big props levelled (worst dip 28 px; 20 hoodoos, 20 ruin pieces, 5
watchtowers, 3 crucibles, 3 chalets...), none floating.

### Banks (`banks.py`)

`place_banks` (called by `place_props` after `place_details`, before the wildlife;
SEED + 2023) dresses the calm banks of fresh water: `reeds` (blades and bulrushes,
swaying as the grass) on land within REED_REACH cells of calm water, on a REED_SPACING
grid, kept in clumps by a noise; `lilypads` on calm water LILY_NEAR to LILY_FAR cells
off the shore (RIVER_LILY_FAR on rivers); a few wet `pebbles` at the waterline. Calm:
the surface dropping less than CALM_DROP px across a 5x5 window. Never within
WHITE_WATER_CLEAR cells of a fall or rapid, near roads, bridges, circuits or sites, in
the SKIP biomes (sea, beach, city, swamp and SWAMP_MARGIN round it, mushroom, snow,
volcano, crystal waste) or within LAVA_WORKS_CLEAR px of Lava Works. Both are
small things (DETAIL_TINTS, DETAIL_RANGE); trails go through the reeds (SOFT) and over
the lilies (AIRBORNE); lilies are WET_OK. Today: 1 116 reeds, 303 lilies, 7 pebbles.

### Waterfalls and rapids (`waterfalls.py`)

`place_falls` (called by `export` after the circuits, before `place_props`; SEED +
2005) makes the rivers' steps. Along each river, where the surface drops more than
STEEP (1.6) px per cell (over ±WINDOW cells; not frozen, not within ROAD_CLEAR px of a
road nor near a bridge or circuit) by at least MIN_DROP px, the stretch becomes a
staircase of flat pools about FALL_DROP (42) px apart, each at the level of its
downstream end (the banks are shaped again by `place_props`). At each step: `waterfall`
veils across the river (scaled to the drop, their streaks running in the shader) and
`foam` at its foot. Stretches between RAPIDS (0.3) and STEEP get foam patches every
RAPID_STEP cells. Over each fall's pool (drop MIST_DROP px or more) a `mist` patch per
veil (MIST_PER_SHEET), MIST_AHEAD px downstream: low thin sheets and sprays
(MIST_SHEETS, MIST_SPRAYS), translucent (`mistMaterial`, opacity 0.22, no depth
written), swaying on HUB_TIME; drawn with its own random numbers (SEED + 2029) after
the falls. Not solids; WET_OK in check_island, AIRBORNE in trails.py.

The relief changes a lot after `place_falls` (banks reshaped round the buildings, steps
rounded off, roads embanked and evened, streams, tremplins): the veils, placed on the
early pools, stood on their upper pool or on the bank, their top up to 30 px over the
cliff (Cascade (14 751, 4 857), (19 737, 6 003)). So `settle_falls`, last thing before
the regions are written, takes the quantised heights the engine reads and slides each
veil along its axis: the upper pool's level (median of the water over UPPER px
upstream), the lower one's (LOWER downstream), the foot where the water first comes
within FOOT_TOL px of the lower pool, the scale from there up to the upper pool (never
over the ground just upstream of the lip); a veil with no step under it (no water on
one side, less than SETTLE_MIN_DROP px) is removed, and so is the foam lying on a
fall's slope (its ground spanning more than FOAM_SPREAD px: half sunk). The mist and
the foam follow their veil (`fall_of`: the veil they lie just downstream of, FOLLOW_ALONG
px along its axis, a veil's width to its side; `_follow`): as far to its side, the mist
MIST_PAST (6 to 32) px past the settled foot, slid on downstream (MIST_SLIDE) then
nearer the axis until on the water within MIST_TOL px of the lower pool (the water
POOL_AHEAD px past the foot); a mist patch with no veil or no pool left is removed
(19 mist and 31 foam patches moved, none removed). `check_island`
(`waterfalls`) fails on a veil whose top stands more than TOP_GAP px over the ground
within TOP_REACH px upstream of its lip, or whose foot floats more than FOOT_GAP px over
the pool 16 px beyond it, and on a mist patch (`mist_gaps`) over MIST_NEAR (72) px from
its veil's foot, over MIST_GAP (4) px off its pool or not on the water. The veil's look (hub-props.ts): plain bands (lip, water, white
foot); its streaks are the shader's, in FALL_COLUMN px columns along its model's x and
FALL_BAND px bands of world height, so the same at any drop (the quads' blue and white
checker grew with the scale); and no snow or frost cover on it (`hubSwept`: the cold
biomes' weather whitened its flat upper facets in patches).

Today: 6 falls of 35-39 px (3 on the Grand fleuve north of the forest's lake, 3 on the
jungle river below the glacier), 19 veils, 74 foams, 19 mist patches.

**The high falls, one jet** (a player's request; `lay_fall`, the type `plungefall`,
the last of PROP_TYPES and a landmark: seen from afar). A fall of PLUNGE_MIN (45) px
or more down a sheer face is not a staircase of pools: the caller gives its lip (the
last upper point of water on its axis) and its way, on the relief as it is; the foot
is the first point of the lower pool (wet, level over POOL_AHEAD px, within
PLUNGE_REACH). Its veils stand side by side across the lip's water, scaled to the
drop (model 12 wide, 20 high: 60 px wide for 100 px): a tongue lying on the upper
water (PLUNGE_LIP, 8 model units upstream of its top, a little over the water) then a
sheet falling all but straight (PLUNGE_THROW 1.6: 8 px out for 100 px). A sheer face
of the relief leans one cell (16 px) from its top to its foot: the sheet stands just
before the foot, never through the face, the tongue covers the face's top (no gap
between the water and the rock; the water's own facet lies on the face behind it).
Foam (PLUNGE_FOAM: 5 patches a veil, bigger, up to 54 px x the fall's size out) and
mist (PLUNGE_MIST: 2 patches a veil, up to 3.2 times a low fall's) on the pool only.
Under PLUNGE_MIN the same call lays the rivers' low veil, which `settle_falls`
settles with the others. The rivers' own falls (`place_falls`) do not use it: their 19
veils, 74 foams and 19 mist patches are where they were (checked: the same props).
`check_island` (`high falls`, `plunge_gaps`): each veil on the water, of PLUNGE_MIN px
at least, its top within TOP_GAP px of the ground just behind it (its lip), its foot
within FOOT_GAP px of the pool beyond it, at most PLUNGE_THROUGH (4) px through the
relief anywhere along its sheet, a mist patch near it. Engine: the model
`plungefall` (`hub-props.ts`), the low falls' material (their streaks, no shader
more: one draw call where a high fall is in sight). No sound: the falls have none.
Today: Gorge rouage's five (below).

### Streams and springs (`streams.py`)

`lay_streams` adds STREAMS (6 to 14) narrow brooks, each from a spring on the meadows,
forest, taiga, sakura hills or low mountain (SOURCE_BIOMES) down to a river or lake. It
runs after `lay_footings` (SEED + 2054, drawn by place: `local_random.py`), so the
rivers and everything that depends on them (roads, bridges, trails, sites, props) stay
as they were. Only the new water points, the ground within 6 cells of them and the
props on their beds and at their culverts change.

- The way down: a shortest path over the cells (8 neighbours) searched up from the
  fresh water (away from bridges, falls, mills and piers). A step climbs at most CLIMB
  (4) px, costs CLIMB_COST (6) per px climbed, is never steeper than STEEP (14) px per
  cell; a smooth noise adds up to 0.8 per cell (the meanders). The line is smoothed and
  waved (WAVE 0.7 cell every 16 cells). Length 36-150 cells, a drop of 30 px at least,
  sources APART (1 800) px apart, lines 14 cells apart.
- Kept off: bridges (14 cells), the tunnel's approaches (6), circuits (8), sites
  (700 px), the tunnel's cut, lava, sea, frozen water, made things (trails.py's
  OBSTACLES + 40 px, the buildings' footprints).
- Culverts: a road (11 cells: its shoulders) or a trail (6 cells) is crossed only by a
  culvert. A first search crosses none; a second, from the sources left, may pass under
  roads and trails (CULVERTS 2 a stream at most, each span at most CULVERT_SPAN 9
  cells), and only streams passing one are kept. The water stops ROAD_GAP (3) cells from
  a road's centreline (TRAIL_GAP 2 from a trail's) and starts again beyond; under the
  span the surface stays 4 px under the road's side (CULVERT_RAMP 3 px per cell
  upstream). The road's heights and flags are untouched. A `culvert` head (2 hues:
  clean or mossy; `culvertHead` in hub-props.ts, solid [14, 1.8] in island.ts; WET_OK in
  check_island) stands on each side, facing the water.
- The water: the rivers' flags (water bit, the land's biome), half width 0.75 cell at
  the spring to 1.15 at the mouth, a pool of 1.4 cells at the spring. Its surface: the
  smoothed ground, never rising downstream, 4 px below it, never below the water it
  joins. A stream cutting more than MAX_CUT (18) px into the ground is not laid.
- The banks (`_banks`, round the new water only; roads, bridges, circuits, spans,
  trails and made things fixed): the first ring at least 2.5 px over the water, cut to
  6.5 px there, then rising 10 px per cell or the ground's own slope, the cut fading out
  from 1 to 6 cells; land lower than the water falls away from it at 12 px per cell at
  most.
- The props: plants and small things on the bed (within 1.2 cells of the water) and
  within 1.6 cells of a culvert head removed; at each spring a `boulder` on its upper
  side and 3-5 `rock`s round the pool; `reeds` and `pebbles` along the banks.

Today: 10 streams, 1 807 water points, 2 culverts (4 heads), 130 plants cleared.
Springs (map px): (13 632, 3 856) and (18 768, 7 056) on the low mountain; (6 784,
3 568) and (8 448, 5 584) in the sakura hills; (11 920, 5 808) in the taiga; (19 104,
8 960) in the forest; (12 784, 13 040) and (14 048, 15 072) on the meadows toward the
swamp; (15 424, 4 544) in the taiga under a trail (heads (15 000, 5 416), (14 952,
5 464)) and (6 720, 13 744) on the meadows under a road (heads (7 545, 13 735),
(7 642, 13 717)).

### Shallows and fords (`shallows.py`)

The kart wades through shallow water and fords the small streams; the deep water still
drops it in (respawned on the nearest bank). The water has no bed (a water point's
height is its surface), so its depth is read from its distance to the land, the same
distance `shore_map` gives the shader. `export` calls `wade_levels` on the final flags
and heights, just before writing the regions (no random numbers; a point depends only
on what lies within a few cells of it).

- A point of liquid water (water bit, not under a bridge's deck, not the snow biome's
  ice, not lava) within WADE_REACH (2.5) cells of the land is wadeable; its depth level
  (2 bits, the flags' bits 2..3, free until now) is 3 up to 0.95 cell (the shore's
  edge), 2 up to 1.75, 1 up to 2.5; 0 beyond: deep. A stream (1-2 cells across) and a
  river up to ~5 cells wide are wadeable from bank to bank; a lake, a wide river, the
  sea only along their shores.
- Kept deep: where the nearest land is more than WADE_BANK (12) px over the water (a
  cliff, a high bank: the kart could not drive out), within QUAY_CLEAR (3) cells of a
  quay's wall or a bridge, in the city biome (its harbour and canals: walls), and
  within FALL_CLEAR (2) cells of a fall (two neighbouring water surfaces more than
  FALL_STEP 6 px apart).
- A narrow watercourse (`narrow_water`: water at most NARROW 3 points across, what an
  opening by a 4 x 4 square takes away, in pieces of 6 points at least, not the sea's
  notches nor the city's canals) is level 3 from end to end, whatever its slope and
  banks: the kart drowned in the brook at (13 656, 4 083), one cell wide, because its
  surface stepping 6 px a cell down the slope read as a fall.
- The fords' levels (`fords.py`, below) are kept where they are higher.
- The shore map (`shore.png`) has a green channel, the water's color: the level
  (`SHORE_WADE` 0 / 150 / 205 / 255; `shore_green`: a pixel with no wadeable point of
  its own takes 0.6 x the shallowest beside it, so a brook between two pixels still
  shows and the shallows' edge is not carried over the deep water). `hub-water.ts`
  paints all the wadeable water light turquoise (lighter the shallower, the bed's
  pebbles as a faint pattern), easing into the deep blue over ~32 px; the shore's own
  band is now a 14 px rim (46 before), so deep water is blue up to its banks and the
  light water is the one the kart can drive in. One texture read more than before,
  no new texture. The minimap (minimap.png) draws it in `SHALLOW_COLOR`.
- Seen from afar (`hub-far.ts`, the coarse island beyond the chunks): its rivers' and
  lakes' facets take the water's own tones in the far ground's shader (`hub-water.ts`
  `FAR_WATER`: the shore map read once, on the water's facets only: the shore's rim,
  the open blue, the deep, a tinted lake's box, the shallows and the fords lighter;
  no foam, no wobble), times FAR_GAIN (the water material's light over the ground's on
  a flat facet). Before, they were all in the shallows' turquoise: a river turned from
  turquoise to blue where the chunks begin (~3 000 px). The far ground is drawn on
  both sides, as the chunks (its facets wind clockwise seen from above): with its
  front faces alone, the land seen from a height was left out and the sea's plane
  under it showed white (its foam) in its place.
- `far_terrain.py` drops the bits from far.bin (no kart afar). An older region file has
  them all 0: all its water deep, as before.
- The engine (`island.ts`): a point's depth share (land 0, levels 1/3, 2/3, 1, deep 2)
  interpolated over the facet the kart is on; deep beyond WADE_DEEP (1.5). In the
  shallows the ground (speed share) goes from 0.85 to 0.62 and the grip from 0.9 to 0.6
  with the depth (`wadeGround`, `wadeGrip`); the kart is drawn up to 2.6 px lower and
  throws a few droplets behind it (`Splashes`, 6 splashes pooled). A bank whose nearest
  point is the sea (its ground a wall) is driven on when that water is wadeable.

Today: 40 218 wadeable points (6 % of the liquid water); all 10 streams, the Ruisseau
du port's upper course, the three rivers at their 52 fords.
shore.png 78 -> 106 KB, the region files unchanged in size. Try it: the Ruisseau du
port's ford at (7 352, 4 771) facing 62, a beach at (1 879, 7 255) facing 230.

### The rivers' fords (`fords.py`)

`SEED + 2750`. Instead of the tremplins: every ~600 px along the Grand fleuve, the
Rivière de la jungle and the Ruisseau du port (`FORD_RIVERS`), a band across the water, 80 to 120 px long along
the stream (its edges waved), shallow from bank to bank (level 3 on the shore's edge,
2 across, 1 on its rim along the stream), its banks cut down to 2 px over the water
rising 20 % (their sides 50 %: no wall), the plants, stones, lilies and fish in it
taken away. Laid last of the relief (after the streams and every prop, before the
heights and the shallows are written).

- A place is valid (`ford_valid`, the same function in the export and in the check)
  when it is liquid river water with land on both sides within 16 cells all along the
  band (not a lake, the sea, the ice, the city), 150 px from a bridge, 112 px from a
  fall, its water level within 6 px, its banks' cut at most 46 px deep and touching no
  road, tunnel, circuit's square nor made thing.
- From the source down: the next ford 520 to 680 px after the one before, the best
  valid point between 400 and 780 px on (the least cut, the nearest to the target);
  none there: the first valid point further down.
- island.json `fords`: [x, y, the stream's way (degrees), the water's width, river].
- The marks (`place_ford_marks`, `SEED + 2890`, after everything else, the animals
  too: they move nothing): on each bank a small thing the ford is known by, a variant
  of `gardenprop` (no new type, no draw call more): two stakes, a rope and a red and
  white pennant flying down the stream (16); in the stony biomes (MARK_CAIRN_BIOMES) a
  cairn of river stones, its top one painted red (32). On the dry bank MARK_BACK (18
  to 28) px behind the waterline, at the band's edge (MARK_ALONG 34 to 44 px from its
  middle, upstream first, then downstream, each try a little further), MARK_DRY px
  from any water, off the roads' and trails' ribbons (MARK_ROAD px beyond), the
  bridges, the tunnels, the circuits' squares, MARK_APART px from any other prop.
  The stakes stop nothing, the cairn hardly (its foot: `island.ts` SOLID_VARIANTS);
  a poorer model afar (FAR_MODELS). A bank with no room so (a road along it: its
  ribbon's margin over the whole bank) is tried again nearer the road and the water
  (NEAR_ROAD 3 px beyond the ribbon, NEAR_DRY 8 px from the water, NEAR_BACK 8 to
  20 px behind the waterline, further along the stream; no number drawn: every other
  mark stays). Today: 104 marks (9 cairns), no bank without (the jungle river's
  fords at (23 199, 10 551) and (23 505, 10 976), their south-west bank along a road,
  had none before).

Today: 23 on the Grand fleuve (the first at (14 541, 5 378), then (13 194, 6 357),
(12 125, 7 589)... down to (13 424, 19 309)), 20 on the Rivière de la jungle
((20 097, 6 633), (21 447, 8 367)... (27 550, 13 331)); 544 to 640 px apart but round
the bridges, the falls, the forest's lake and the gorges; the deepest cut 9 px. 9 on the Ruisseau du port, 544 to 784 px apart, from
(7 657, 4 388) down to (4 662, 7 773) at the city's edge: none in the city (its
canals and quays stay deep) down to the mouth.

### Bridges (`bridges.py`)

Where a road's centreline crosses a river or lake: a level deck (`level_deck`), one
height from DECK_PAD px before the water to DECK_PAD px after it (the abutments and a
stretched span all on it: each span is drawn level at the ground's height under its
middle, so a sloped deck drew them as a staircase and the kart sank into one end of
each and floated over the other), at the banks' mean height or BRIDGE_CLEARANCE (10 px)
over the water if higher, held through the road's smoothing; the road eased into it on
each bank over RAMP px at least (longer where a bank is far below or above it: never
steeper than ROAD_GRADE), its slope nil where it meets the deck (no step). Its points (the road's over the water and a ring of 1 cell beside it)
keep the deck's height with the water + bridge bits; so does the water beside the road
within that width up to SIDE_PAD (136 px) beyond the crossing along it (a river or the
sea running along the road past an abutment: its bank reached under the ribbon's edge,
which dove to the water, a dihedral across the road at the deck's end: road 5's
bridge at (11 290, 9 530), roads 0, 1, 6, 7 and 11 beside theirs). The ground under the ribbons' edges and a cell
beyond (RIBBON_BAND, 2.75 cells) is never cut down by `shape_banks` (as the road), and
the water there where a road passes by it, its centerline dry, is filled at the road's
height (`finalize`'s embankment). The bridge itself is props along
the road, one per span (a unit-length model stretched to fit, 85-115 %), 24 px onto
each bank: `bridgedeck` (concrete on piers, 60 px spans) over the lakes and crossings
longer than 400 px, `bridgewood` (planks on posts, 24 px) on the mushroom trail
(TRAIL_ROAD) and in the forest, jungle, swamp, mushroom and taiga, `bridgestone` (a
stone arch, 48 px) elsewhere. Their parapets stop the kart (`SOLID_PROPS`: two thin
footprints at ±19.5 model units). `lay_bridges` runs after the late circuits (the
other props unchanged). Today: 9 bridges (3 stone, 5 wood, 1 deck: the forest's lake),
81 spans, 883 deck points.

Walkways (`lay_walkway`, `walkway_strip`): the same deck off the roads, for footbridges
the kart drives across: a strip's water points get the walkway's floor height and both
bits and join `fin["deck"]`. Used by the swamp's boardwalks (`swamp_glow.py`) and Dédale
Ninja's footbridge (`ninja_village.py`).

### The city's quays (`quays.py`)

Where the city (its biome and `fin["street_cells"]`) meets the water, the bank becomes
a quay. `lay_quays` (called by `export` after the signposts, before the steps are
rounded off; SEED + 2065) raises every land point within QUAY_REACH (7) cells of the
water to the quay's top, flat over QUAY_FLAT (4) cells, then falling QUAY_FALL px per
cell to the ground; never lowered. The top: QUAY_OVER (2 px) over the nearest street
(smoothed along the quay over CREST_SMOOTH cells), at least QUAY_LIP_MIN (5 px) and at
most QUAY_LIP (8 px) over the water. Buildings on the promenade (within QUAY_FLAT cells
of the water) are lifted whole with it. Faded out over ROAD_BLEND cells toward roads
and bridges (their profiles kept) and URBAN_BLEND cells toward the countryside. Left
alone: water, roads, bridges, lava, the circuits and CIRCUIT_KEEP cells round them,
`fin["keep"]`, big solid props' footprints and Neon Harbour's port (neon_harbour.py's
REACH, from PORT_FREE px north of its first quay's section south only: island1_map.py;
the quays faded out over URBAN_BLEND cells toward it).

The rivers and canals through the city are lowered first (`_lower_rivers`, their water's
heights only, never raised): each cross-section (its water points as many steps from
the sea along the water) RIVER_LIP - QUAY_OVER (3.5) px under the lowest street beside
it, but never more than RIVER_WALL (16) px under the highest one, never under the sea,
faded in over RIVER_BLEND (6) cells from the countryside; then no point above its
neighbours upstream nor across (flat from bank to bank), nor more than RIVER_STEP (1.5)
px over its neighbours downstream unless it stepped down more already (no new fall).
The quay then has two heights: QUAY_OVER over its own street on each bank (the street
on the same bank, `_bank_ref`: grown across the land from the streets, BANK_STEPS 24
cells at most, never across the water; never more over it, smoothed or not, as the
streets step down the slope along the river), the higher bank's wall as high as its
street stands over the water (up to 14.5 px today), a bank higher than its street
lowered to the quay's top (rising back QUAY_FALL px per cell beyond the promenade):
no levee. Behind the quay, within STREET_FLOOR (14) cells of the water, no hollow: the
streets' own filled (a grey closing over 5 cells: a street's edge lower than its
middle on an old beach's slope), then the ground between the quay and its nearest
street raised to that street's height (the quay's top at most).

The wall: the quay's first ring (at least WALL_MIN px over the water) is recorded in
`fin["quay"]`. `shore_field` (through `quay_shore`) sets those points to SHORE_LAND
(-4) and their water neighbours to at least SHORE_WATER (48), so the engine cuts the
shore right by the land point (hub-shore.ts `cutShare`): a near vertical wall. chunks.ts
gives the city's shore facets no `hubBank`, so the cut is drawn concrete grey
(hub-ground.ts). On the quay's edge (WALL_IN px inland, ROAD_CLEAR px off roads):
mooring bollards along the sea (`portprop` 8, every BOLLARD_STEP px) and a low stone
railing along the river (`parapet` 0, gaps by GAP_SHARE).

Today: the rivers lowered at 1 623 points (3.7 px at the median, 9.2 at most); 1 036 wall
points (the bay's shore from the river's mouth south to Neon Harbour's first quay
section, x 2 640, y 10 200 to x 3 000, y 10 420, its shore north of the mouth up to
Neon Harbour's square, both banks of the river from its mouth up to x 4 450, y 8 150),
5 851 points raised (6.4 px at most), 25 buildings lifted, 71 bollards, 138 railing
sections. Along the river the top is 2.0 px over the street at the median (2.0 px for
90 %, 2.8 px at most, 8 wall points over 2 px; was up to 6 px where the two banks'
streets differ), the water 6.7 px under it at the median (5 at least); behind the bay's
promenade south of the mouth no hollow over 0.7 px (was 2 px).

### The city's waterfront (`promenade.py`)

`lay_promenade` (called right after `lay_quays`; SEED + 2067) dresses the quays:

- The promenade: the grass between the buildings and the wall paved on the city's
  street decal (`fin["street_decals"]`, its transparent texels only; `bare`): stone
  slabs in a running bond (SLAB 24 x 16 px), a lighter coping along the wall (COPING
  px). It covers `fin["promenade"]` and carries on round the buildings to the
  sidewalks (`fin["promenade_reach"]`, QUAY_PAVE 10 cells at most) without crossing a
  street. The small things on it (LOOSE) are removed.
- Its furniture, off roads (ROAD_CLEAR), buildings (BUILT_CLEAR) and props: `lamppost`
  every LAMP_STEP (170) px, LAMP_IN px inland; benches facing the water (`streetprop` 1)
  every BENCH_STEP (85) px, BENCH_IN px inland, some skipped (BENCH_SKIP).
- The breakwater, at the foot of the walls facing the open sea (OPEN_MIN of OPEN_RAYS
  rays within ±OPEN_SPREAD° of the wall's normal run FETCH (2 400) px over water: not
  the bay, the river's mouth nor Neon Harbour's canal): BLOCKS_PER heaps of granite
  blocks a wall point (`breakwater`: solid, radius 5, island.ts SOLID_PROPS; WET_OK),
  BLOCK_OUT px out, on the first offset whose facet lies all in the water.

Today: 77 572 texels paved (4 px a texel), 65 lamps, 108 benches, 24 small things
removed; the breakwater on 321 of 548 sea wall points, 240 heaps, along the west coast
(x 2 200, y 12 100 to x 2 450, y 15 850) and below Neon Harbour's square.

## Roads and paths

### Mountain roads (`mountain_roads.py`)

`lay_mountain_roads` runs right after the bridges (SEED + 2015). It walks each road in
30 px sections and compares the road's height with the ground 2 to 3 cells beyond each
edge: more than 14 px below, a `parapet` (hue 0: a low stone wall, a red-capped
bollard) on that edge, 2.05 cells from the centreline; more than 18 px above, a
retaining wall (the same type, hue 1 through `PARTS`: taller). Runs shorter than 3
sections are dropped, one-section gaps filled; a hairpin's outer edge (the heading
turning more than 115° over 260 px) gets a parapet whatever the slope. Walls keep off
water, lava, bridges, circuits, race sites (320 px), junctions and solid props.

Avalanche galleries (`gallery`, 36 px segments centred on the road, one every
GALLERY_STEP = 12 px): at most 3, on the most exposed 180 px stretches in snow or rock
above 380 px, 290 px apart; pillars (model +x) downhill, the back wall against the
slope, the roof 29 px up (the kart drives under). Both walls solid (±22.2 model units);
no wall section under a gallery.

Today: 29 parapets and 53 retaining walls, 3 galleries (39 segments) on the road up to
Frost Peak, at (17 786, 5 193), (18 700, 5 463) and (18 960, 5 614).

Half tunnels (their rock over the road is driven on too, no wall: see "Props driven
onto") (`lay_half_tunnels`, after the Frost Peak tunnel, SEED + 2053): where a
road runs along a cliff, the rock cut in an overhang over the road on the uphill side,
open on the void by a stone arcade. Each road is sampled every 15 px against the ground
3 to 5 cells beyond each edge: a stretch of 6, 5 or 4 bays of 36 px needs the uphill
side 20 px over the road on average, the downhill side 18 px below, at least half that
at 75 % of its samples, a grade of 31 % at most, off water, circuits (and their
rings), junctions and sites; the best kept 450 px apart, 60 px off the galleries, 300 px off the tunnel, only
plants and walls under its band (removed). When fewer than 3 are found, stretches kept
off only by a gallery are tried again shortened (FIT_CLEAR). One type, `cliffgallery`,
its pieces as variants (`PARTS`): vault segments (hue 1, one every 12 px; hue 9 with a
lantern, one in four), pillars every 36 px (hue 2) with half arches (`CLIFF_ARCH`), a
head at each end (hue 4 toward +y, 16 toward -y). Every piece leans with the road
(`SLOPED_PROPS` in island.ts): above the variant's 5 bits its hue carries a code times
32, the road's grade in hundredths (+64) plus 128 times its lift in tenths of px (+32);
the engine shears and lifts the instance (`PropPlacer`). The model's +x is the downhill
side. Solids (`SOLID_VARIANTS`): the back wall at -21.5 units, the arcade at +22.2, the
heads' pier; the road between stays clear.

Today: 3 half tunnels on the road up to Frost Peak, entered at (16 761, 4 649), 216 px,
(17 903, 5 233), 180 px, and (18 447, 5 341), 144 px (shortened before the gallery at
(18 700, 5 463)); 57 pieces, 11 props removed.

### The tunnel under Frost Peak's pass (`tunnels.py`)

The road to Patinoire Glacier climbs over Frost Peak's pass (~580 px). `lay_tunnel`
bores a straight, level tunnel (816 px, its floor at 420 px, the ground 57 to 165 px
over it) through the shoulder south of the pass. A spur leaves the pass road near
(17 700, 5 150) and runs down the valley into the tunnel's axis. Portals: west
(18 091, 5 714), east (18 905, 5 774). The export calls it after the hill landmarks,
before `lay_half_tunnels`, the signposts, `soften_steps` (its cut, band and strips are
kept: `fin["keep"]`) and `lay_footings` (SEED + 2051); 12 props removed.

The relief is a height field (no overhang), so the tunnel is a floor of its own under
the ground, as a bridge's deck is a height of its own over the water:

- island.json's `tunnels`: each tunnel's axis portal to portal (`a`, `b`: x, y, the
  floor's height, map px), `half` (the kart's lane, 30 px) and `width` (the tube's
  band, 48 px). `hub-tunnels.ts` (`TunnelTerrain`, wrapping the island as the karts'
  terrain) puts a kart in the tunnel when it drives into a portal from its approach (on
  its lane, at the floor's height, not airborne). Until it leaves by a portal, the
  ground over the band is the floor, the walls stop it, nothing else counts, the
  camera is clamped to the floor and no weather falls. A kart on the mountain above
  sees the island unchanged.
- The approaches: an open cut from the roads to each portal (40 px each side, eased
  within a 12 % grade, level with the floor on the axis, sides at 1.3 px per px),
  exported as roads after the trails. The ground over a portal is capped at the
  headwall's top (64 px over the floor). Where an approach meets its road, the road is
  smoothed within JOIN_ROAD (48 px) and the cut within JOIN (96 px), but for the level
  stretch out of the portal (MOUTH_LEVEL, 48 px), relaxed in between: no crease.
- The flags (bits 0-3 of a point's flags): 1 the tube's points, 2 the portals' strips
  (24 px out, 26 in, 56 across). The chunks drop the facets whose three points have bit
  2; the portal's model hides the gap; no grass there.
- The props: `tunnel` (a portal: headwall, voussoirs, cornice, plaque, two lanterns,
  wing walls that stop the kart, an asphalt apron) and `tunnelsection` (a 32-unit tube
  section stretched to fit: road, kerbs, walls, a six-facet vault; lamps on every other
  section, variant 1). 2 portals, 17 sections. Both stand on the floor (`propGround`),
  with no weather.
- Seen from afar: the chunks within TUNNEL_MOUTH_REACH (80 px) of a portal stay at the
  finest level of detail, and the portals and sections are landmarks (`landmarks.json`,
  on the floor, the sections with no biome; `landmarkGround` uses `propGround`).
- Back from a race (or after a fall), a kart that was in the tunnel is put back on its
  floor (`HubReturn.tunnel`, `TunnelTerrain.place`); a teleport from the map puts it on
  the island's ground.

`check_island.py` checks the ground over every tube point (but the strips) at least
50 px above the floor, each mouth's approach within 3 px of the floor 28 to 44 px out,
and the two portals.

### Trails (`trails.py`)

`lay_trails` runs after the mountain roads (SEED + 2018; roads, bridges and other props
unchanged but the plants along the trails). The places: lookouts on crests (local tops
of the smoothed height between 140 and 760 px, 110 px over the ground 30 cells round)
and sea cliffs (3 to 9 cells from the sea, above 45 px), ruin clusters (8 pieces at
least), one fall per run of falls, the lighthouses, the alien ship, the giant statues
and the stone refuges; first of all, Skjaldvik's gate (`vikingvillage` 16: its trail
ends GATE_OUT = 30 px out in front of it). None with a road within 420 px; race sites
kept 360 px clear; ends 900 px apart, starts 300 px apart, quotas per kind, 13 trails
at most. Each trail
is a Dijkstra shortest path (scipy csgraph, a 240-cell window) from the place to the
nearest road: no move steeper than 40 %, cost the length times 1 + 3 x the slope, plus
the cross slope beyond 25 %, trees and the water's edge; never over water, lava,
bridges, circuits or solid props (footprint + 10 px). The ground is not cut: the points
within 0.7 cells of the line (fading out by 1.4) are eased toward the trail's profile,
6 px at most. Plants and small things within 13 + 6 px removed. A lookout's end: three
`parapet` sections (hue 0) in an arc toward the view and a `gardenprop` bench (2).

`island.json`: the trails appended to `roads` after the circuits' roads, half width 13
in `roadHalves`, `roadStyles` ("road" / "trail") and `trailColor`. chunks.ts draws a
trail's ribbon in its earth colour, a little lower than a road's; not painted far away.
The minimap gets a thin line.

Today: 13 trails, 44 plants cleared: Skjaldvik's gate (13 061, 5 302) from the road at
(11 577, 5 228), 1 466 px; crests (13 520, 2 688), (23 808, 6 064); cliffs
(3 488, 4 192), (3 968, 17 312); falls (14 646, 5 056), (19 859, 6 370); ruins
(26 404, 16 375), (23 141, 16 823); the alien ship (19 210, 14 540); statues (16 488,
17 944), (16 904, 15 656); the lighthouse (4 200, 2 440). Later modules add their own
(the castle's, the sakura temple's, the orbital station's service trail).

### The crystal waste's trails (`crystal_trails.py`)

`lay_crystal_trails` runs after `lay_half_tunnels`, before `place_signposts` (every
other site, road, trail and prop unchanged; no random numbers but the fork post's lean,
SEED + 2680 drawn at its place). Two trails (trails.py's style, appended to the trails)
from a fork inside the crystal waste (a cell CORE = 20 cells inside its edge, where the
two trails' costs added up are least) to an island road near Jungle Volcanique's start
(200 to 1 100 px from it, off its circuit) and near Station orbitale's site (400 to
1 100 px, short of its arch); each end END_APART = 300 px from the other trails' ends.
The search: trails.py's cost and limits over a window round the waste (WINDOW), the
crystals walked round (radius 7), the petrified trunks removed along the way as the
plants (they lay across it); the jungle trail may cross the river's water (WATER_COST
= 30 per px, banks at most 22 px above it, no fall within 4 cells, no other bridge
within 8): its crossing made straight with RUNOUT = 80 px of approach each side (the
trail leaving each approach on a wide cubic curve, `_ease`: along the footbridge at
first, joining the trail EASE px further, 800 to 100, the longest on free cells; no
turn over ~22° per 64 px), a wooden footbridge on it (`bridgewood` spans stretched to fit, the deck's points laid
with `bridges.lay_walkway` at the banks' mean height, the land at its ends eased to it
as the swamp's boardwalks). At the fork, a `signpost` (post 1, an arrow per trail, the
nearest on top, the distance in km past KM_FROM) in the widest corner between the
trails. `place_signposts` then puts its own posts where they meet the roads.

Today: fork (25 152, 14 784), post (25 185, 14 791); Jungle Volcanique 7 080 px from
the road at (23 178, 9 000), its footbridge (22 701, 9 826) to (22 817, 9 710), 132 px
of water, 7 spans, deck at 63 px, its approaches eased over 600 px (north) and 800 px
(south); Station orbitale 1 795 px from the road at (24 592, 16 391); 58 plants and
trunks cleared.

### The crossroads' signposts (`signposts.py`)

`place_signposts` stands a wooden signpost at the island's crossroads and where a trail
leaves a road. Its arrows point along the roads to the sites they lead to, each with
the site's name. The export calls it after `lay_half_tunnels`, before the quays,
`soften_steps` and the footings (SEED + 2049, drawn at each post's place with
`local_rng`: a post set up or moved changes no other). Only props change.

- The graph: the island's roads and the tunnel (its two approaches and its tube, one
  road), not the circuits'. The meetings are found as `hub-junctions.ts` does (two
  centrelines within MEET px at more than MIN_ANGLE, a road's end within END_MEET of
  another), merged within MERGE (90). A site within MERGE of a meeting is that node;
  another site is a node of its own when a road passes within SITE_ON. A road's end on
  no node leads to the site within END_SITE (the spur roads to the arenas' gates). A
  trail's start (an end within TRAIL_MEET of a road) is a branch more for the node
  within MERGE, else a node of its own. Edges: the stretches of road between two
  nodes. Trails all end at their landmark: no arrow up a trail, but one ending within
  PLACE_REACH of a named place (SIGN_PLACES: Skjaldvik's gate) gets an arrow up it
  with its name (written after the sites' in the names' atlas: island.json's
  `signNames`, `hub.service.ts`): today « Skjaldvik 1 511 px » on top of the post at
  (11 515, 5 216), checked in `check_island.py` SIGNPOST_SITES.
- Which nodes: 3 branches or more (roads and trails), no other site within SITE_KEEP,
  no bridge near, APART (400) px from another post (the crossroads first). Each
  branch's destination is the nearest site reached along it (Dijkstra, never back
  through the crossroads) within REACH (3 400 px), or further only if no choice is left
  on the way before the site's last PAST (700) px; else no arrow on that branch (the
  next post tells). Each site shown once, two arrows the same way kept once; 2 to 4
  arrows (the nearest on top; 1 where only a trail leaves), else no signpost.
- The post stands in the widest corner between two branches, on its bisector, POST_FROM
  px out (further if needed): ROAD_KEEP px from every road's centreline, TRAIL_KEEP
  from the trails, no water, lava, bridge, circuit, sea or road within HARD_KEEP cells,
  SITE_POST_KEEP from a site's arch, PROP_KEEP from the props there; the plants within
  CLEAR removed.
- `signpost` (one type, PARTS): 1 the wooden post (solid 1.2 in SOLID_VARIANTS, ~30
  high) with a small lantern on top (`glowBox` LAMP_WARM); 2, 4, 8, 16 an arrow, from
  the top down, each its own instance turned toward its branch (18.6 long, ~11 px over
  the ground); 32 the city's metal post (solid 0.8, no lantern); 64, 128, 256, 512 its
  white plates. Arrows and plates stop nothing. The site's index in island.json's
  `sites` times SITE_SHIFT (1024, `SIGNPOST_SITE` in hub-props.ts) is added to the
  variant.
- Distance: an arrow to a site beyond KM_FROM (3 000 px) carries its distance in km
  (1000 px a km, 12 at most) times KM_SHIFT (65 536, `SIGNPOST_KM`).
- The names: the engine draws them once into a canvas atlas (`setSignpostSites`, a row
  per site of island.json, its tip in the site's colour, `SITE_COLORS` in
  hub-markers.ts). The atlas has three columns: the full name, the name squeezed on the
  board's left 70 %, and « N km » rows; the shader overlays the third on the second for
  far sites. The arrows' faces carry their place in the row (`hubLabel`, -1 elsewhere;
  mirrored on the back); `signpostMaterial` picks the row from the variant. One type,
  one draw call, 16 triangles an arrow (modelled letters would cost ~10k).
- The city (`fin["street_cells"]`): its crossroads and trail starts get an urban sign,
  after every country post. Its own sites (Retro City, Neon Harbour, Visite Urbaine)
  are passed through, never shown. The post goes at the nearest free spot round the
  crossroads (CITY_POST_FROM, widest corners first), never on a street or sidewalk
  cell, CITY_ROAD_KEEP px from the roads, clear of every prop. Then the city's exits:
  where a road leaves the city for EXIT_OUT px at least, a sign EXIT_BACK along the
  road and EXIT_SIDE from it, its plates (EXIT_ARROWS at most) pointing out to the
  nearest sites; none within EXIT_APART of another post or where the nearest site is
  closer than EXIT_NEAR.
- At night the lantern glows and `signpostMaterial` lights the arrows' faces (SIGN_NIGHT
  × uNight): readable in the dark. No glow map layer, no light source.
- The late places (`sign_late_places`, LATE_PLACES, SEED + 6100): the places whose
  paths are laid after the posts (`alpine_north.py`, `highlands_west.py`,
  `open_lands.py`) and the Mars of the south-west (`mars_base.py`, one name for its five
  places: « Plaine de Tharsis », the area's) are named after the export's last path,
  so no post nor arrow of `place_signposts` moves. Each place's trail (the one passing
  within LATE_NEAR of it) is followed, through the trails it joins (an end within
  TRAIL_MEET of another), down to where a trail leaves a road (LATE_REACH px along at
  most). There, its arrow goes on the post standing within LATE_JOIN (220 px) on a
  free level (LEVELS: 4 at most, the nearest places first, the others left out and
  printed), else on a post of its own (the widest corner between the road both ways
  and the trails, as above; no post within LATE_JOIN of another). Their names follow
  SIGN_PLACES' in `signNames`; `check_island.py` resolves them by their ids (the
  places' site ids, `plaine-tharsis`). Today: 11 new posts, and arrows on 2 standing
  ones ((5 973, 16 209): « Plaine de Tharsis »; (19 096, 5 616): Tour de guet des
  Cimes, Mine du Filon gris 6 km); no place left out. The arrows sit at the trail's
  start on the road; two starts closer than LATE_GROUP (300 px) along a road, neither
  by a standing post, share one post (the nearest places' start keeps it, the other's
  arrows point along the road to its trail: « Relais du Mirage » and « Les Voitures
  plantées » on (16 192, 17 098)).
- The forks and Gorge rouage (`sign_forks_and_gorge`, SEED + 6200, called last of the
  props, after `lay_mars_fauna`: no later pass sees the new posts, every other post
  stays). The trails as a graph (`_trail_graph`: their ends, the points another
  trail's end meets, each named place's nearest trail sample within LATE_NEAR, merged
  within TRAIL_MEET); at each node of 3 ways or more (its trails, the places right
  there) off the roads and LATE_JOIN from every post, each way's nearest place
  (`_fork_arrows`: Dijkstra along the trails, never back through the fork nor past a
  road) on a small post (FORK_SCALE, FORK_POST_FROM px out in the widest corner,
  PLACE_KEEP px from every named place's point) if 2 places at least. Gorge rouage's
  six places (GORGE_PLACES: gorge_places.py's five and the mine, their names after
  LATE_PLACES' in `signNames`: 29 of the atlas' 64 rows) have no trail: their ways
  from a road (GORGE_WAYS, hand-drawn: across the foreland, over the east plateau,
  the track's west wall and cornice, the west arm's floor) are named as the late
  places', on the post standing within LATE_JOIN or a post of their own
  (GORGE_POST_FROM; the canyon's circuit square not kept clear, its track is a
  road's flag). Today: 2 fork posts ((12 402, 2 849): Sources chaudes des Macaques,
  Bergerie des Estives; (20 615, 3 685): Tour de guet des Cimes, Mine du Filon gris),
  Les Tourelles on the desert crossroads' post (17 828, 17 370), Mine de la Veine
  rousse and Source de Laiton by the access road's end (19 416, 18 261), Belvédère
  des Lacets, Moulin à toile and Fonderie froide at the back way's head (20 969,
  17 325).

Today: 28 signposts, 0 plants removed. In the country 23 (3 × 1, 14 × 2, 6 × 3
arrows): 12 at the roads' crossroads ((7 433, 12 644) by Circuit Tina; (4 333,
10 456) by Toit Néon; (4 934, 7 073); (5 949, 3 584) by Dédale Ninja; (10 552, 7 300)
and (10 229, 8 001) by Forêt Potage; (17 732, 5 095) the tunnel's west junction;
(16 106, 10 692) the east road's fork; (22 536, 9 165) Lava Works' rim road; (16 106,
14 694) by Cratère; (19 085, 15 976) the alien crater's; (17 828, 17 370) the desert's
southern crossroads, west of Gorge rouage: « Gorge rouage » along its access road) and
11 at trail starts ((19 096, 5 616), (11 689, 3 831), (4 599, 5 256),
(5 939, 16 110), (15 336, 5 784), (24 850, 16 548), (23 722, 15 936), (16 507,
17 141): Labo Toxique;
(17 225, 15 248), (5 205, 4 433), (11 311, 5 921)). In the city 5: its central
crossroads (3 829, 11 909), the sakura temple's trail start (4 852, 8 359), the south
exit (4 822, 13 914), the east exit (4 759, 12 185: Circuit Tina) and the north exit
(4 132, 8 058). `check_island.py` checks that no post loses a destination
(SIGNPOST_SITES: each site of each post still named by a post within APART px; update
it when a road changes on purpose).

### The city's streets (`city_streets.py`)

`place_props` calls `lay_city_streets` once the city's buildings, parks, lampposts and
flowers are placed (SEED + 2020). The alleys between the city's lots (every CITY_LOT
px) become streets wherever a lot beside is built or a park:

- a carriageway (asphalt, a dashed centre line, a gutter) CARRIAGE px either side of
  the line, a sidewalk out to SIDEWALK px, the crossings' corners paved; zebra
  crossings (ZEBRA_LEN px) on ZEBRA_SHARE of the crossings of 3 or 4 streets;
- the island's roads through the town become the city's avenues (`town_roads`,
  `avenues`): where a road's centre is on the city's ground TOWN_WET px from the water
  at least, with room for a sidewalk on one side at least (gaps under TOWN_GAP closed,
  stretches under TOWN_MIN dropped, a side's sidewalk SIDE_MIN at least), the decal
  paints its carriageway (AVENUE, the ribbon's half width: the kart's road as wide) in
  the streets' asphalt, its sidewalks out to ROAD_SIDEWALK px (the lampposts stand on
  them), the streets' carriageways crossing them (their mouths), the sharp slivers
  between a slanting street and the avenue asphalt (SLIVER px), the narrow gaps between
  the two sidewalks paved (FILL px, within FILL_NEAR of the road); nothing painted on
  the carriageway (a line along a slanting road would be a stair of texels). Its
  stretches go to `island.json`'s `roadTown` ([from, to] px along each road): no
  ribbon is drawn there (`chunks.ts`); where a ribbon meets a stretch, the avenue
  starts in the ribbon's colour (RIBBON_COLOR) and turns to the asphalt over
  TOWN_BLEND px. Every distance to the roads there is the exact distance to their
  ribbon's line (its points every RIBBON_STEP px, `resample_px` as exported), not the
  cells': no stairs along them. The decal is `smooth`: `hub-decals.ts` reads it
  between its texels (its 4 texels mixed by their alpha), its edges across the texels
  smooth lines (the other decals stay pixel art, but Valhalla's track's stone,
  `valhalla_slabs.py`). Today: 6 stretches on 4 roads,
  8 643 px (the south road to Visite Urbaine from the central crossroads, the north-east
  one to Toit Néon, the east one from Circuit Tina, the north one);
- furniture on the sidewalks (FURNITURE px from the line, off the buildings, sites and
  props): `streetprop` (bits: 1 bench, 2 bin, 4 fire hydrant, 8 planter with a birch)
  on FURNISHED of the stretches; the bench (shared with `gardenprop` 2 and the bus
  shelter) is ~9 px long, ~5.5 high at 100 %, lower than a kart; `trafficlight` on two
  opposite corners of the 4-street zebra crossings of the north-south avenues
  (TRAFFIC_AVENUE), red then green every 6 s (`signalMaterial`, on the hub's clock
  `HUB_TIME` in `hub-wind.ts`; lit at night); `busstop` (1 a bus shelter, 2 a kiosk) on
  SHELTER_SHARE of the stretches, every ~ROAD_STOP_STEP px along the roads, and in
  KIOSK_SHARE of the parks.

Everything painted is one ground decal (2048 texels over ~8 200 px, ~4 px a texel),
`bare`, its cells marked in `taken`; the terrain is unchanged. Types: streetprop,
trafficlight, busstop (thin solids in `island.ts`).

The network stays coherent with the water and the roads:

- a stretch is laid only if all of it, sidewalks and SIDEWALK px past its ends
  included, is on dry ground (`wet`: water a cell round, lava, bridges, the late
  circuits' squares). A street never runs into the water: it stops at the crossing
  before, a dead end its sidewalk closes;
- a street stopping one stretch short of a road is carried on to it along its line (a
  link, never along the road more than LINK_ALONG px, never through a building),
  across it when the street goes on beyond, else cut at the road's middle
  (`hlim`/`vlim`);
- a piece joined to no road gets the shortest link (LINK_REACH stretches at most), else
  is removed;
- the late roads (LATE_ROADS, laid after the props) are joined like the others
  (`late_dist`, `path_distance`); `clear_late_ground` clears the decal on the late
  circuits' squares only;
- out of the town, the paint stops ROAD_UNDER (18) px from a road's centreline, under
  its ribbon (ROAD_RIBBON 26 px, `chunks.ts`); the city's ground and dry ground read
  between their cells (no cell stairs at the city's edges).

Today: 1 380 stretches (10 links, 5 removed), 227 zebra crossings;
283 benches, 275 bins, 189 hydrants, 309 planters, 125 traffic lights, 43 shelters,
17 kiosks (before `city_sidewalks.py` trims the ends dying in the two quarters).
`check_streets.py` measures it (see "Checking the export"): 0 wet, 0 orphans, 0 roads
unjoined, 0 steps, 0 near misses, 2 networks.

### Les trottoirs en relief et les lignes nettes (`city_sidewalks.py`, `street_kit.py`)

En fin d'export, une fois les deux quartiers bâtis, `city_sidewalks.build` refait toute
la voirie de la ville en géométrie et écrit `streets.json` ; le décalque des rues ne garde
que des aplats (la chaussée, le dessus des trottoirs), ce qu'on voit au-delà de
`HubProfile.streetRange`.

- **Le vocabulaire** est dans `street_kit.py`, commun à `city_streets.py`,
  `retro_city.py` et `visite_urbaine.py` : couleurs, largeurs, tirets, passages
  piétons, hauteur (`SIDEWALK_HEIGHT` 1,2 px, `DROPPED_HEIGHT` 0,2 px aux bateaux), taille
  des réverbères et des feux. Trois styles : la ville, New York, Paris. Trois rangs :
  boulevard (route de l'île), rue, ruelle (une ligne sur 6 et sur 4, `line_kind`).
- **Un point est-il sur un trottoir, à quelle hauteur ?** `street_kit.sidewalk_height(x, y)`
  sur l'île exportée (0 : non) ; dans le moteur `Island.streets.lift(x, y)`.
- **La forme** : deux champs de distance (STEP 2 px), la chaussée (toutes les routes et
  pistes, unions arrondies aux carrefours) et le pavé (bandes des rues, blocs bâtis d'un
  seul tenant, squares des blocs vides, quartiers, promenade des quais) ; leur
  différence en polygones (`contours.py`). Aucun trottoir sur une route, une piste, l'eau,
  la galerie, le restaurant, un parc.
- **Le moteur** (`hub-streets.ts`) dessine par carreaux de 512 px, dans le matériau des
  tabliers (aucun pipeline de plus). `Island.heightAt` compte le trottoir (décors,
  passants, objets s'y posent) ; `Island.groundHeight` non (rubans, terrain). La physique
  lit `TunnelTerrain.rideAt`, sans trottoir : pentes, falaises, décollages et courses
  inchangés ; le kart monte la bordure de `CURB_STEP` px par tick (`Racer.curb`).
- `check_sidewalks.py` (appelé par `check_island.py`) : hauteur, aucun trottoir en travers
  d'une route ou d'une course ni dans l'eau, aucun mobilier à cheval sur une bordure.
- Vues : `rues`, `rues-nuit`, `rues-haut`, `rues-quai` (hubDebug).

### La circulation (`city_traffic.py`, `hub/traffic/`)

- `city_sidewalks.build` finit par `city_traffic.build` : le réseau des voies
  (`traffic.json`, ~64 Ko) tiré des rues définitives : carrefours et leurs feux, tronçons,
  arrêts. On roule à droite. Les ruelles et les impasses n'en ont pas, sauf les voies
  assez larges pour un demi-tour ; un tronçon encombré par un meuble est retiré.
- Le moteur : `traffic-net.ts` (voies, courbes, conflits, `green` : le feu tel que le
  shader le montre), `traffic-sim.ts` (la conduite, sans dessin, testée à part),
  `traffic-models.ts` (les voitures garées et le bus, leurs couleurs marquées),
  `hub-traffic.ts` (quatre lots instanciés, un matériau).
- Les voitures n'existent qu'autour du kart (`hub-profile.ts` `traffic`,
  `trafficRange`), naissent loin ou dans son dos. Aucune pendant une course, un défi, une
  arène ou un combat. En ligne, chacun a les siennes et elles ne touchent personne.
- `check_traffic.py` (appelé par `check_island.py`) : voies hors des trottoirs et de
  l'eau, libres de voitures garées et de meubles, feux dessinés.
- Vues : `trafic`, `trafic-nuit` (elle roule dans toute vue dont le nom commence par
  `trafic`) ; `hubDebug.traffic()` : chaque véhicule et ce qui le retient.

## City, village and farms

### Buildings and small plants (`place_buildings`, `GROUND_COVER`)

- Their own random numbers (buildings SEED + 900, city parks by place from SEED + 950, grass and flowers SEED + 951): the trees and rocks stay where they were.
- `FOOTPRINTS` (model units, the model's front facing its +y) must match the engine's
  `SOLID_PROPS` (island.ts): the kart is stopped on the whole footprint.
- The city: lots every CITY_LOT px in the city biome, facing the nearest road (snapped
  to 90°), CITY_ROAD_CLEAR px from the roads. The village: rings round the square
  (VILLAGE_RINGS), the hamlet along the roads leaving it (HAMLET), FARMS barns with a
  windmill (its sails turn in the vertex shader: SPINNING in `hub-props.ts`).
- The ground under a building is flattened to its median height (a 3 cell ring blends
  in) before the region files are written.

### The farms (`farms.py`)

`place_buildings` places FARMS (9) barns round the village (in the meadow, facing a
road 160 to 520 px away), a windmill behind each, then calls `place_farms` (SEED +
2006). In each barn's frame (u along its side, v behind it):

- a farmhouse (`house` or `cottage`, the first free of HOUSE_SPOTS, ground flattened)
  facing the same road, its vegetable garden behind it (dark soil rows painted, 9
  `croprow`s: cabbage, lettuce, kale or beetroot);
- 2 to 4 `haystack`s between the barn and the windmill;
- a paddock (PADDOCK_SIZE, the first free of PADDOCK_SPOTS) fenced with the circuits'
  `fence` (sections of about FENCE_PX px, a two-section gate toward the barn), 3 to 6
  `livestock` inside (variant: 0 sheep, 1 brown cow, 2 black cow, 3 pig; one or two
  kinds per farm, HERDS);
- its fields: rectangular plots aligned on the barn (PLOT_U x PLOT_V, VERGE px of grass
  between), within FIELD_REACH px, none over the yard (YARD). A plot is sown if
  PLOT_FREE of its cells are free: meadow, not taken, FIELD_ROAD px from a road,
  FIELD_WATER px from the water, off the circuits and race sites. Its crop (CROPS:
  wheat, rapeseed, lavender, ploughed earth, greens) is drawn in rows along its long
  side. The rows are anti-aliased (`_rows_upto`, a box filter: no checkerboard), their
  contrast ROW_CONTRAST (0.45), a grain of ROW_GRAIN (+/- 2 %). The paddock is painted
  too (PADDOCK). The greens get low `croprow`s along every CROPROW_EVERY-th row
  (CROPROW_MAX on the island; drawn within the small things' range only).
- its tall crops and its garden's pieces, drawn from their own random numbers (SEED +
  6300: the others' draws as they were). A wheat, rapeseed or ploughed plot turns to
  maize (MAIZE_SHARE: 24 % on a plot over TALL_FAR px from the barn or TALL_LARGE px²
  large, 10 % elsewhere) or sunflowers (SUNFLOWER_SHARE, 16 %), TALL_CROPS' rows
  painted (16 px apart): about 16 maize and 14 sunflower plots of the 130, the
  patchwork and its count kept. `hub-crops.ts` grows them in a mesh of its own
  (`tall`: 2 stalks a tuft, 3 leaves each, a head of a disc and 6 petals, 34
  triangles): maize 13 px high (over the 8 px camera: a green maze, laid down along
  the kart's trail as the wheat), sunflowers 10 px, their heads facing east (+x; their
  green backs seen from the west). Never solid. The farm garden's back row may be
  `potager` tomato stakes (FARM_TOMATOES), its front row's last head pumpkins
  (FARM_PUMPKINS), a scarecrow between the rows (FARM_SCARECROW): `potager`'s
  variants (POTAGER: 1 tomatoes, 2 pumpkins, 4 scarecrow, its post a 0.8 solid),
  placed instead of the croprows they replace. `gardens.py` does the same in the
  village's and the hamlet's patches (SEED + 6301: PATCH_TOMATOES, PATCH_PUMPKINS,
  PATCH_SCARECROW): about 105 pieces on the island (73 tomato rows, 22 pumpkins, 10
  scarecrows).

The fields are ground decals: the farms are grouped (DECAL_MAX px), one RGBA image per
group (DECAL_TEXELS a side, about 3 px a texel, FIELD_DECALS groups at most), packed
into the decals' atlas. They are `bare`: `hub-decals.ts` reads them as painted (no sRGB
decoding) and keeps their alpha on the CPU; `hub-grass.ts` grows no wild grass where a
decal covers half the ground, short grass within 12 px of it. The terrain under them
stays meadow; every sown cell and yard is marked in `taken` (no plant, flower or small
thing). Types: haystack, livestock (solid), croprow (tinted per instance).

The crops in relief: `place_farms` also returns every sown plot of the kept decals, in
the order sown (island.json's `fields`: [crop, the barn's x, y, the unit vectors along
and across the rows, a0, a1, b0, b1 in that frame, the rows' period, a row's width]).
`hub-crops.ts` grows tufts of stalks along the painted rows near the kart (one
instanced draw, GPU only, as the grass; no prop, no new type): golden wheat in ears,
rapeseed's yellow flowers on green stems, lavender's mauve spikes (the ploughed earth
stays bare, the greens keep their `croprow`s). A tuft every ~2.5-3.8 px along a row
(`CROP_KINDS`), only where the decal is painted (so never on a road's edge, a yard or a
verge), a point of two plots the first one's; thinned with the distance, within the
profile's `cropRadius` (phone 240 px, desktop 440) at `cropDensity` (phone 0.5,
desktop 1). The kart drives through them (they bend away). About 4 500 tufts (68 k
triangles) in the middle of the fields at (8 820, 11 621) on a computer.

The fields', paths' and streets' decals are also `soft`: under them the ground's
shader bends each facet's normal up (`hubSoft`, × SOFT_UP 0.8 in `hub-light.ts`), so
the facets' light does not drown the thin rows. The circuits' decals keep their facets.

Today: 9 farmhouses, 33 haystacks, 41 livestock, 272 fence sections, 1 431 croprows,
130 plots in 2 decals.

### The village's gardens and footpaths (`gardens.py`)

After the farms, `place_buildings` calls `place_gardens` (SEED + 2017) with the
village's and hamlet's houses (`house`, `house2`, `cottage`; not the city's nor the
farmhouses). In each house's frame (u along its front, v behind it):

- a garden behind it (BACK_DEPTH deep), else beside it (SIDE_WIDTH): free cells only
  (meadow, forest or beach, not taken, GARDEN_ROAD px from a road, a rise of at most
  GARDEN_SLOPE px). Closed by a `hedge` (HEDGE_SHARE) or the circuits' `fence`
  (SECTION_PX), the house's wall closing one side, a gate at the front of a side
  garden. Inside: a vegetable patch (rows painted, `croprow`s PATCH_ROW px apart), a
  fruit tree, and in GARDEN_PROP_SHARE of them a `gardenprop` (variant bits: 1 swing,
  2 bench, 4 clothesline, 8 fruit tree);
- a footpath from the door: PATH_OUT px straight out, then to the nearest road edge
  (ROAD_EDGE) or the village square's edge (VILLAGE_SQUARE), PATH_MAX px at most,
  never across a building, garden, yard or water. Flagstones or gravel, PATH_WIDTH px.

The paths and patches are one ground decal (2048 texels over ~4 400 px, ~2 px a
texel), `bare`. Their cells are marked in `taken`; the terrain is unchanged. Types:
hedge, gardenprop. Today: gardens for 61 of 72 houses (456 hedges, 395 fence sections,
480 croprows, 84 gardenprops), 51 paths.

### Retro City's park, pond and course (`city_park.py`)

Retro City's circuit is a city block of walled avenues round a park and its pond. The
island's city already is its streets, so its pieces are brought into the city round
its site, without moving a lot or a street. `dress_city_park` runs last of the dressed
sites (after `dress_gala_gardens`; SEED + 2061):

- The course: a loop along the streets round the 3 x 3 lots west and south of the
  site's lot (LOOP_LOTS: corners (3 750, 11 850), (3 300, 11 850), (3 300, 12 300),
  (3 750, 12 300); 1 719 px), through the arch (on the road to the harbour, by the
  site: `arch`, ON_THEIR_ROAD; the course diagonal through it). Painted into the city's street decal
  (its texels in the loop's box only): pink and white curbs along the carriageways, a
  white turn arrow before each corner, a chequered start line under the arch. Each
  corner's outside walled by pink barriers (`roofprop` 8, 15 in all), on the sidewalks
  only: no street is closed.
- The park: the loop's empty lots ((3 525, 11 925), (3 525, 12 075), (3 675, 12 075))
  painted as the circuit's park (grass, a sand path, a grass island with a tree and
  bushes), their plants and kiosks replaced by lampposts and benches.
- The pond, in the park lot farthest from the roads ((3 525, 12 075)): real water (15
  points, 4 px under the lot's lowest ground), a wooden deck (`pier`), reeds, water
  lilies, benches facing it.

No new prop type. Outside the box x 3 150..3 900, y 11 700..12 450 nothing changes;
today 10 props removed, 43 added.

## Biomes and places

### The desert's ruins (`place_ruins`)

`place_props` places them before the plants (their own random numbers, SEED + 1200;
the other props keep out of their cells). RUIN_SITES (16) sites on fairly flat sand
(a height range under RUIN_FLAT px), RUIN_APART px apart, away from the roads and the
race sites. In turn: a temple (stepped platform, two rows of 6 columns, an obelisk);
an enclosure (4 x 4 wall sections with breaches, a gate of two pillars and a lintel,
or the lintel fallen); a ring of columns round an obelisk; a pair of obelisks. Columns
stand, are broken or fallen at random. Then lone pieces on a RUIN_LONE grid. Types:
ruincolumn, ruinbroken, ruinfallen, ruinwall, ruinpillar, ruinlintel, obelisk,
ruinsteps, ruinblock (`hub-props.ts`; solids in `island.ts`). Today: 16 sites, 193
pieces.

### The desert's oases, statues and camps (`desert_sites.py`)

`place_props` calls `place_desert_sites` right after the ruins (SEED + 2003; its cells
marked in `taken`). Every place stands in the desert, APART px from the others, away
from the roads (ROAD_CLEAR), race sites, ruined sites, circuits and the desert's edge:

- OASES in the hollows: a pond of real water (POND_RADIUS cells, water flag set), the
  ground lowered into a basin (BASIN times the radius), GREEN cells of meadow round it,
  palms, bushes, grass tufts, and a caravanserai beyond the basin, its gate facing the
  pond;
- STATUES on high ground seen from a road (ROAD_MAX), turned toward it: in turn a
  seated guardian (`colossus`) and a buried giant (`colossushead`);
- CAMPS on the flattest sand near a road: a torch, a ring of rocks, 3 to 5 tents.

The buildings, statues and tents need a ground range under MAX_SLOPE px; the ground is
flattened under them. Types: caravanserai, colossus, colossushead, tent. The
caravanserai is not a solid block: its walls are (`CARAVANSERAI_WALLS` in `island.ts`,
boxes), its gate is open (12 model units wide, 14 high), so the kart drives into the
courtyard. Two torches flank each gate (GATE_TORCH: model x ±10, lit at night).

Today: oases at (16 696, 12 616), (21 528, 16 168), (23 512, 15 112), their
caravanserais at (16 318, 12 790), (21 869, 15 873), (23 066, 15 074); 5 statues (3
colossi, 2 heads), 1 camp (4 tents).

### The gorge's zone and the red canyon (`desert_biomes.py`)

Two biomes cut out of the desert (BIOMES `gorge`, `redcanyon`: no seed).
`place_props` calls `carve_desert_biomes` after `place_desert_sites`, then
`place_desert_biome_props` (both SEED + 2008); the desert's plants then keep out.
Each zone (GORGE_ZONE, REDCANYON: an ellipse in cells, its edge wobbling) takes desert
cells only. The relief eases in over EDGE_FADE cells and fades out near the water
(PROTECT: the oases keep their ground), lava, bridges, circuits, roads (ROAD_FADE) and
race sites (SITE_FADE):

- the gorge's zone (the salt flat it was: the same ellipse, the same draws, so every
  prop placed after it stays where it was): the ground brought to its blur over
  ZONE_BLUR cells (very flat), a few rocks (ZONE_PROPS); `gorge.py` then lays the canyon
  on it and empties it of its props (below);
- the red canyon: a floor (CANYON_FLOOR_BLUR) plus TERRACES on a smooth noise, minus
  winding GORGEs. Each step is a smoothstep (cliffs about 2 x CLIFF cells wide, at most
  ~45 px per cell). Places already there (SITE_GAP, SITE_CELLS) keep their ground; a
  lone ruin gets a level shelf. Props: ARCHES `stonearch` on flat ground (ARCH_APART
  apart), `hoodoo` clusters (HOODOO_GRID, 2 to 5 within HOODOO_CLUSTER px), red rocks
  and boulders (tint 2), bushes, dead trees, red pebbles.

`ground_details.py` draws their small things last (LATE_DETAILS). In the engine: LOOKS
`redcanyon` (thin bands by height, red sandstone cliffs) and `gorge` (below), in
`uGroundQ`; GRASS_BIOMES `redcanyon` (sparse dry tufts); BIOME_WEATHERS; BIOME_DRIFT
(canyon 0.55). Solids: `stonearch` (two legs, a kart passes under), `hoodoo`.
`PROP_TINTS` (`hub-props.ts`): per-instance colours for `rock`, `boulder`, `hoodoo`,
drawn at the full prop range.

Today: the gorge's zone 44 664 cells (x 17 248 to 22 688, y 16 192 to 18 944 px,
heights 7 to 148 px before the gorge is laid), canyon 40 031 cells (heights 62 to
245 px), 8 arches, 58 hoodoos.

### Gorge rouage (`gorge.py`)

A player's project, in eight steps (docs/nuit/gorge-rouage/releve.md, its plan
trace.png): a canyon in relief in place of the salt flat (a plateau seen from afar,
not a hole), cut by a gorge with rivers and great falls, which will hold the circuit
« Cité rouage ». **Steps 1 to 4 are laid: the relief and the biome, the water and its
five high falls, the curved decks, then the whole track driven in a stroll** (all of it
but the climb up the west wall, step 5; no machinery, no race yet). Route des illusions is no longer on the
island: its track, its garden (`illusion_garden.py`), its site, its spur road, the
props' types `impossible`, `monolith`, `floatrock` and their models are gone; the race
stays in the menu, its map and its specs untouched.

`export` calls `lay_gorge` after `place_props`, before the late roads (the zone's
props removed: the salt flat's leftovers, 16 ruined pieces; its own plants and rocks
placed), `settle_roads` after each batch of late roads (their shoulders never cut a
cliff down by more than ROAD_CUT px, the west wall kept as laid), `paint_scree` once
the wildlife is placed (the flanks' scree given back to the desert's biome), and
`write_features(more=[features(...)])`. Its relief is a circuit's square to the modules
after it (`fin["circuit"]`, `fin["keep"]`: no trail, stream, landmark nor animal on it,
its steps left as laid; `made_relief`: the countryside's hilltops are looked for on
the ground as it was); its crossroads is recorded as the dressed site the garden was
(`site_dressed`: the desert round the zone is rounded off exactly as before). Off the
zone the island is as it was: the same props (but two signposts' arrows), 100 points
of ground moved (10 px at most) within 400 px of it.

- Levels (px): PLATEAU 270 (the plateau and the track's high level), LOW_LEVEL 50,
  SUMMIT 360 (the massif), MACHINE 120 (the machinery's terrace), SPRING 205 (the
  springs' ledges).
- The plateau: inside OUTLINE, its rim uneven (two noises, RIM_BIG, RIM_MID, and
  ravines, RAVINE), never within EDGE_MIN px of the zone's edge, never thinner than
  GORGE_GUARD round the gorge; low mesas on it (BUTTES). Outside, the flank: a first
  cliff (CLIFF_1 of the drop), a bench (BENCH), a second cliff (CLIFF_2), scree at
  TALUS px per px or steeper where the zone is narrow; in tiers of crops on two sides
  (GRADINS, TIER); the mouth's own flank a gentle slope (MOUTH_SLOPE). Eased into the
  island's ground at the zone's edge (EDGE_EASE) and along the two roads to the
  crossroads (ROAD_KEEP): the west foreland keeps its ground.
- The gorge, sheer: the west arm (W_ARM), the east arm (E_ARM) and the wide floor east
  of the massif (UPPER: the void the future lacets will cross on trestles, left
  empty), the low basin (LOW: the south terrace of the future grid and paddock, open
  to the south, the mouth). Their walls uneven as one shape (WALL_MID, WALL_SMALL),
  never under the plan's abutments (PLAN_GROUND, ABUTMENT). Their floors follow the
  dry beds (RW, RE_UP, TE, RE_LOW: (x, y, level) where the water will be; a channel
  BED_HALF wide, its banks BANK): 105 and 112 px at the head falls' foot, 86 under
  the west cliff's fall, 110 under the east cliff's, 108 then 58 under the hairpin
  (UPPER's south side: a sheer step of 50 px), 61 then 46 at the first sill (the
  basin's north side), 45 at the confluence, 44 then 30 at the second sill, 22 under
  the future stone bridge, down to the zone's south edge (step 2 takes it on to the
  sea). The springs' ledges (SPRINGS, SPRING_REACH, SPRING_DEPTH) are cut 65 px under
  the rim: the falls keep the plan's heights (100, 100, 120, 95 px) and the river its
  levels, with the plateau 60 px higher than first drawn. LINK: a strip along the west
  arm's east wall down to the basin, driven both ways.
- The west wall: the basin's west side, a face between the columns x 19 264 (270 px)
  and 19 280 (50 px), 220 px high, from y 17 888 to 18 432 (the plan's 17 927 to
  18 387 and a margin); no unevenness within CALM px of it, its edge never rounded
  (`despike` leaves it), the access road's shoulders never on it (`settle_roads`).
- The massif (MASSIF, MASSIF_RIM: a butte, its sides sheer, a strata's ledge north
  and south, 70 px of rock over the future tunnel's floor), its shoulders at the
  plateau's level either side (the tunnel's portals), its south spur in benches (SPUR)
  down to the machinery's terrace.
- Ledges half-way up the gorge's walls (LEDGE, off the plan's high track:
  LEDGE_CLEAR), rock pillars (PILLARS).
- The way in: the access road (ACCESS; `GORGE_ACCESS`, ROADS 23, laid
  late, UNMEANDERED) from the crossroads (17 777, 17 408) round the plateau's foot to
  the mouth and the low terrace, its end the site `gorge` (« Gorge rouage », kind
  `place`: a column of light, no arch; `FORMER_SITES` and `KEPT_PLACES` keep
  the crossroads' plateau and every clearance where the garden's site was). The
  provisional ramp of steps 1 to 6 (RAMP: a cutting through the west rim, a road, the
  last of ROADS) is gone with step 7 (`RAMP = []`: no cutting, no road; LATE_ROADS 3):
  the way up onto the plateau is the track's own, its west wall (both ways in a
  stroll) or its lacets.
- **The water (step 2)**: it springs in the gorge, on its four ledges (no river
  from outside). A spring: a cleft cut into the cliff behind its ledge (CLEFT, a small
  round basin at its end, BASIN), its water across the ledge (STREAM_HALF either side
  of its axis, SPRING_WATER px under the ledge's rock, 203 px) to its lip. The beds
  (RW, RE_UP, TE, RE_LOW, and TW: the west cliff's fall's own short bed) are the
  island's fresh water (the water bit, their points' height the surface: the chunks
  draw them as the rivers, shallows.py makes them wadeable from bank to bank, 4
  points across); a pool at each fall's foot (POOLS, POOL_NECK: level, back to the
  face's foot wherever the wall's unevenness puts it; waded too: the gorge has no
  deep water, a kart is never put back there but at the sea, on the beach). The river goes on from the plateau's outline
  through the zone's south edge, the desert's band and the beach to the sea (MOUTH,
  MOUTH_DEPTH: its bed cut BED_HALF wide with the same banks, its water never rising
  on the way, 3 px under the ground it crosses at least, level with the sea where it
  meets it: at (19 439, 19 360)); those points off the zone are part of the gorge's
  mask (no trail, stream, animal there) and their props are removed. The east
  cliff's spring moved 70 px north (y 17 540: its bed no longer runs along the lip of
  the step under the hairpin). `waters` (SEED + 3020 to 3023) walks the water's lines
  and lays a fall wherever the surface steps down (waterfalls.py `lay_fall`): the
  five high falls (west head 98 px, east head 91, west cliff 115, east cliff 93,
  under the hairpin 51: one or two `plungefall` veils each), the confluence's two
  sills (16 and 13 px: the rivers' low veils), the rapids' foam between the sills
  (RAPIDS), reeds and wet pebbles on the low basin's banks. Its tint: `tints`, two
  boxes of island.json's `waterTints` (the gorge's water; the river's from the
  outline to the shore, a narrow one: the sea beside keeps its colour), a clear blue
  green (TINT); hub-water.ts reads up to WATER_TINTS (3) boxes (`glow`: Valhalla's
  lake's light at night, not the torrent's). The access road ends west of the river
  and crosses no water; the whole bed is a ford, the future stone bridge's place
  left as it is.
- Plants and rocks (SEED + 3050 to 3090, existing types): oaks and birches in clumps,
  bushes, red rocks and boulders at the cliffs' feet (tint 2), `croprow`s along the
  tiers, flowers on the low terraces. Today 388.
- features.json: a group `gorge` (no circuit: `write_features`' `more`), its box, its
  `slopes` (the ground steeper than CLIMB, a cell of 8 px, off the roads: the cliffs
  are not climbed, as Valhalla's crater's), a `pit` only if `trapped` finds a point
  with no way out (from each point a kart goes to any neighbour not both steep and
  higher by more than half the way): none, every floor drains down its dry bed to the
  mouth, a kart fallen from the plateau drives out by the south.
- In the engine: LOOKS `gorge` (grass on the level ground, an ochre red rock on the
  steep facets, thick strata, `bands` -1: the red canyon's bands by height on the rock
  alone), GRASS_BIOMES, BIOME_WEATHERS, the site's kind `place` (`island.ts`,
  `hub-markers.ts`: a green column of light, no arch; « Lieu » on the HUD), the
  notebook's page « Gorge rouage » (`gorge-rouage`; a save's page that is no more,
  `illusions`, is left alone and never counted).

`python tools/hub/gorge.py [island dir] [--views DIR [--step N] [--before DIR]]`
checks an exported island's gorge (`check`, also run by `check_island.py`: the plateau
and the low level along the plan's track, the beds at their key points, the falls'
steps, the wall's face even within 0.5 px, the massif over the tunnel, nobody stuck;
its water at the beds' key points, no dry point nor rise along its lines, joined to
the sea; its five high falls) and draws it (docs/nuit/gorge-rouage/): step 1, its top
view (the plan's track over it) and the plan's two sections (etape1-*.png); step 2
(the default), its top view with the water and the two rivers' long sections
(etape2-*.png).

**Step 3 (the curved decks)** is `decks.py`'s (see "Decks along curved lines"): the
lacets of the plan on trestles, from the east plateau's rim down to the low terrace
(1 781 px, 271 to 50 px, two bends and a hairpin over the tributary and the fall), and
the north-east viaduct in stone; the way to them from the west ramp's top is staked
out on the plateau (round the two heads by the north, over the viaduct, to the
lacets' head at (20 675, 17 150)). Views: etape3-dessus.png (the decks on the relief),
etape3-profil.png (their long sections), etape3-jeu-*.jpg (in the game).

**Step 4 (the track, `gorge_track.py`)**: the plan's lap fitted to the relief and to
the decks, clockwise, the start heading west, 6 061 px without the wall:

- **On the ground** (`PIECES`, six pieces between the decks and the tunnel, and the
  access road's spur): the grid's straight and the great south-east bend (radius 150)
  on the low terrace at 50 px, the stub from the stone bridge to the wall's foot
  (19 292, 18 327); on the plateau, from the wall's top (19 256, 17 987) a bend of 100,
  the west cornice north along x 19 132, the north-west bend of 150, the two short
  pieces either side of the tunnel, and the bend of 74 px before the lacets' head
  (tight: the north-east viaduct ends 87 px further east than on the plan; it is 128 px
  wide there instead of 104). `lay_bed` (island1_map.py `lay_gorge_track`, after the
  gorge's late roads) brings the ground to each piece's own smooth profile across its
  width (a few px: the plateau's dip before the north-west viaduct filled by 5 px; the
  massif's nose before the east portal cut down; a cliff's or the void's points never
  touched), flags its road and records it as a late road; its pieces are roads of
  island.json (their ribbons, 52 px half), stopped 26 px before a portal.
- **Its stone** (`decal`, `SEED + 3200`): grey-brown setts in a jittered grid (rows
  of 12 px: about a kart and a half), a border of dressed stones, red and white kerbs along the bends (where
  the line's radius is under 400 px), the start line's chequers at x 20 119 and the
  grid's eight boxes behind it (east of it: the karts head west, laid out as a race's grid); one decal of 1 792
  texels over the circuit's 1 792 px square (a texel a px), `smooth` and `bare`, nothing over the
  decks nor the tunnel.
- **The stone bridge** `gorge-pont` (decks.py, `stone`): 250 px from x 19 680 to
  19 430 at y 18 327, level at 50.6, 28 px over the river, 2 piers, parapets.
  **The north-west viaduct** `gorge-viaduc-no` (style `iron`: a trestle's shapes in
  dark riveted iron under planks): 240 px from x 19 440 to 19 680 at y 17 001, at
  270 px, 169 px over the west arm's torrent, one bent (the gorge is 130 px wide
  there, not the plan's 251).
- **The tunnel** (`lay_tunnel`, as Valhalla's lap's): 252 px from (19 762, 17 001) to
  (20 014, 17 001), level at 270, under 70 to 94 px of the massif, between its two
  sheer faces (the portals against the rock, as on the plan: the massif spans the
  columns 19 776 to 20 000); `open` (nothing drives on the massif), its lane 60 px wide
  (the track narrows from 104 at the mouths, as in Valhalla's); 6 sections at their
  own size, a lantern every other one, setts on the floor (`tunnelsection` variant
  8); the west portal a gear round the mouth (`tunnel` variant 8 | 16, hub-props.ts
  `gearCrown`: a toothed crown of brass and stone, 18 teeth), the east one plain (8).
- **Low walls** (`parapet`, the mountain roads'; WALLS): inside the bend at the
  wall's top (the rim is 80 px away) and before the lacets' head; since step 7 (the
  race) the OUTER side of the bend before the lacets' head and of the cornice's north
  bend on to the north-west viaduct too (an AI kart running wide there drove back to
  its line across the plateau, over the cliff beside the deck's first px); everywhere
  else the track is open (a fall into the gorge drives out by the mouth in a stroll;
  in a race the kart is carried back).
- **The wall** is step 5's (below): the pieces stop at its foot and start again at
  its top.
- `check` (check_island.py's `gorge track`): the whole lap unbroken (each piece, deck,
  the tunnel and the wall ending where the next begins, 2 px apart at most in height,
  the wall's seam counted), the road's flag along the pieces, no step over 2 px nor
  grade over 16 %, the tunnel there. `python tools/hub/gorge_track.py [island dir]
  [--views DIR]` draws etape4-dessus.png and etape4-profil.png.

**Step 5 (the wall, `gorge_wall.py`)**: the climb up the west wall's face, the lap's
missing piece, anti-gravity as Toit Néon's tower's lanes (`facade_climb.py`,
engine/hub/hub-climb.ts) with three differences. (The fold, its lane, its image, its
clearing and its check are `wall_fold.py`'s `WallFold` now, for any straight edge:
Lava Works' furnace tower is one more, `lava_tower.py`; the gorge's wall's numbers and
exported data are unchanged.)

- **No hidden corridor** (the tower's sheets had one in a meadow until 2026-12-27; they
  lie under its deck the same way now). The plateau behind this wall is driven (the cornice). The wall's sheet lies unfolded
  where it stands, UNDER the plateau: from the fold's edge at the wall's foot (EDGE_X
  19 296, RADIUS px out from the foot's column) straight west at the terrace's height
  (`base` 50). The fold is `under`: only a kart whose ground is within
  FOLD_UNDER_LEVEL (24 px) of `base` is on it (AntiGravity.pose's `level`, HubClimbs'
  `level`, TunnelTerrain's overlay told the height attended); the karts of the plateau
  drive 220 px over it, told apart by their height as two tunnels crossing. So there
  is no seam at the foot (the terrace's ground runs into the sheet: any kart driving
  west on the track climbs, the whole track's width), one seam at the top (past the
  sheet's end the kart is moved `top_shift` = 206.3 px east onto the plateau and put
  on its ground, `ClimbJump.h`; a kart of the plateau driving east, forward, onto the
  lane's flat end is moved into the sheet: down the wall, in a stroll only), and a
  kart on the wall is never more than 206 px west of where it is seen (the chunks,
  the weather, the maps, the wildlife as they are; `HubService.position(true)` and
  `raceSeen` give where it is drawn).
- **A bordered lane winding across the sheet** (`lane`: its centre line in the
  sheet's frame, [t along the edge from its north end, d past the edge], a point every
  STEP 6 px; `half` 52: the track's own width, no narrowing): in at ENTRY_Y 18 327,
  a bend north of BEND 80 degrees (radius 102.7 px, solved from the sheet's size), a
  straight of 172 px climbing across the face, the same bend back, out at EXIT_Y
  17 987; 537 px. The sheet's points off the lane past the edge are walls
  (HubClimbs.blocks; a kart past a border may only come back). A kart stopped by a
  border is turned along the lane and goes on slower instead of bouncing back
  (HubAntiGravity.settle, LANE_TURN, LANE_KEEP): a rail. Its neon lines run along its
  two borders, and its chevrons are bright too, over the image's own (AntiGravityView.laneNeon:
  lit at night as the borders, the sheet's image is dimmed by the hour).
- **The whole face dressed**: the sheet is SHEET_Y 17 915..18 399 (484 px) by 310 px
  (BEFORE 40 flat on the terrace, the pipe, 188 px straight up, the bend over the rim,
  AFTER 32 flat on the plateau: the track's first WALL_STUB 24 px lie under it, the
  lap's line goes on from there). Its image (`python tools/hub/gorge_wall.py` writes
  src/assets/img/maps/gorge-wall.png: TEXELS 2 a px, 968 x 621, COLOURS 48, 36 KB):
  riveted iron plates over the cliff, the lane's steel deck, blue neon borders,
  chevrons along the lane's way, hazard stripes at its two ends; clear (alpha, the
  sheet's material's alphaTest) off the lane on the two flat ends.

`clear` (the export: the props under the sheet's foot and on the lane's flat ends
removed), `fold` (features.json: the gorge's group's `antiGravity`), `line` (the lap's
line where the physics has it, and the seam's move), `check` (through
gorge_track.check: the cliff's foot and rim level, the lane inside the sheet, its
bends' inner edge 40 px at least, no prop in its way, the line meeting the track's end
and, past the seam, its start within 2 px), `views` (etape5-face.png: the face as
laid; etape5-dessus.png: where it is seen and where the physics has it). `--write
[island dir]` writes the fold into an exported features.json (no export); `--test`.
Cost: a sheet of ~4 300 triangles, the neon borders and chevrons ~750, 3 draw calls, no
shader, no prop type. Tests: hub-gorge-wall.spec.ts.

**The AI karts on the wall** (step 5; the race is step 7's, below): the lap's line exists
unbroken where the physics drives it (`RacingLine.seams`: [the first point past the
wall's top, the kart's move]; `seenFrom(line, index, from)`: a point as a kart at
`from` has it, the seam between them taken out; ai-driver.ts aims through it,
speed-plan.ts sees no bend there, respawn.ts heads up the lane); HubRace asks the hub
to take every kart across the seam (`host.seam`, up only) and puts a kart back on the
line on its own ground (`heights`: the line's ground's height at each point, the
wall's sheet, a deck's roadway and not the island under it; `sheets`: the line's
stretch on the wall; `lineLevel`), a deck counts as road (HubService's race host:
no kart carried back « off the road » on a viaduct); the race's mini-map draws the line and the karts where they are seen
(`mapLine`, `raceSeen`); the objects keep to their level (SurfacePlacer.poseAt's
`level`: an object dropped on the wall is drawn on its face and hits the wall's karts
only; a projectile stops at the lane's borders), bumps and slipstream too
(LEVELS_APART).

**Step 7 (the race « Cité rouage », `gorge_race.py`)** (Lava Works' race in the crater
the same way: `lava_race.py`, below): the lap is raced on the island
as Forêt Potage and Valhalla are, but it has NO map apart and no entry in the menus:
its races.json entry is made from the island as exported (`race_data(base)`, added by
circuit_races.py `write_races`, checked by its `check` through check_island.py's
`island races`); its site (`site`: id `gear-city`, kind `race`, `unsigned`: no
signpost points to it, the arrows' names follow SITES) is the last of island.json's
sites: its arch stands over the start line (20 119, 18 327), the race is launched
there (hub-page: a race of the island alone is playable when races.json has it; 3
laps; music: the races' `pixel-speedster.m4a`). `python tools/hub/gorge_race.py`
prints the entry's numbers (`--view out.png` draws the line, the checkpoints, the
boxes and the dome; `--write` puts the site into an exported island.json);
`python tools/hub/gorge_bench.py` writes the same entry beside the tests
(src/app/engine/hub/race/testing/gorge-bench.json).

- **The racing line** (not the axis): each point moved across the track, K1999's way
  (the curvature evened out; SPACINGS, PASSES), within the track's width less EDGE
  (26 px); in a bend never OUTSIDE (4 px) to the outer side of the axis, on a deck's
  bend DECK_INSIDE (10 px) inside it (the AI karts brake for 0.62 of the line's bend,
  speed-plan.ts: on a line going out to the outer edge they ran wide, into the west
  hairpin's outer rail at 200cc); by the lacets' two openings OPEN_BIAS px to the
  railed side; dead on the axis from 70 px before the wall's top to 14 px past it.
  6 282 px for an axis of 6 530, up to 34 px off it, 1 047 points; its first point
  half a step past the start line.
- **Levels**: `heights` (the line's ground at each point: RacingLine.heights too: a
  kart is looked for among the points of its own level, ai-driver.ts findLineIndex,
  missed-checkpoint.ts), `levels` (each checkpoint's height: a line is driven through
  by a kart within 40 px of it only, models/checkpoint.ts `onLevel`; a kart fallen
  under a deck validates nothing, drives through no wrong line), `boxLevels`.
- **Checkpoints** (MARKS, 15): the stone bridge, the wall's foot (30 px before the
  fold) and its top (2 points past the seam; none on the sheet), the cornice (2), the
  north-west viaduct, the tunnel's east mouth, the north-east viaduct's end, the
  lacets' first bend, THE HAIRPIN'S, the lower lacet east of the planks' landing, the
  east hairpin, the lacets' foot, the great bend, the start line. `gates`: the same
  lines, drawn on SEAL (110 px) past both ends on open ground (the cornice's, the
  great bend's, the start line's).
- **The shortcut is valid**: the hairpin's checkpoint (HAIRPIN_GATE) is ONE line, y
  17 560 from x 20 080 to 20 416, across the hairpin (173.6 px high there) and the
  planks (193.2): its level 183.7, the terrace under the planks at 109.
- **A fall costs** (`falls: "checkpoint"`, hub-race.ts `backPoint`, FALL_DROP 12 px): a
  kart put back from a ground more than 12 px off the line's there (the gorge's
  floor, the terrace and the water under the planks), or onto the wall's sheet, goes
  to the last checkpoint it validated; a kart off the road on the line's own level
  (the plateau's grass) to the nearest point, as in the other races. The magnet's
  path starts at the kart's height and ends at the line's (`lineLevel`), over the
  plateau.
- **Item boxes** (ROWS, 4 rows of 4, each with its level): past the start line, past
  the cornice's north bend, between the north-west viaduct and the tunnel, on the
  lacets' last ramp. An AI kart uses a boost 1 to 4 s after its box: the first rows,
  on the cornice and the north-east viaduct, sent boosted karts wide at the bends
  after them.
- **The dome**: the line's reach and DOME (240 px), the wall's sheet under the
  plateau in it (40 sides).
- **Fixes it needed**: gorge.py `clear_abutments` (the gorge's `slopes` left open
  where the ground comes up to a deck's roadway: the cliff's edge under the
  north-west viaduct's east end stopped a kart 18 px off the axis; 265 cells);
  HubService's race host `push` by steps of 4 px (a knock longer than a rail is
  wide); gorge_track.py `low_walls` (a negative start: from the piece's end).
- Tests: race/gorge-bench.spec.ts (18: the entry, the 7 AI karts up the wall and
  round the lap at 50, 100, 150 and 200cc, the checkpoints by level, the shortcut
  valid, the falls), missed-checkpoint.spec.ts, hub-race-data.spec.ts, powers.spec.ts.
  The flat benches (ai-bench.spec.ts, hub-race.spec.ts) leave out a race whose line
  has a seam.

**Step 6 (machinery, stands, shortcut, `gorge_works.py`)**: laid after the decks
(`lay_gorge_works`, the island's SEED + 3400), checked by `check_island.py` (`gorge
works`). `python tools/hub/gorge_works.py [island dir]` checks an exported island;
`--write` lays the decks and the pieces again on it without an export (2 s).

- The shortcut (`gorge-raccourci` in decks.py DECKS): a deck 40 px wide (`half` 20),
  no rail, drawn as wide as it is driven (`rim` 0: a deck's own rim, RIM if not
  given), straight from the upper lacet's open stretch (20 392, 17 526.6) down to the
  lower one's (20 392, 17 673.9), 147 px, 210.2 -> 126.0 px: 57 % on average, 63 % at
  most (GRADES: a deck's own steepest grade over MAX_GRADE). The plan's 23 % was for a
  wall of 160 px, from centre line to centre line: the lacets are 143 px apart edge to
  edge and 84 px one over the other. Its ends are level with the lacets' planks
  (a profile's `"deck"` height: the deck laid before it at that end, as `"ground"`
  is the island's; deck_faults: an end lying on another deck's roadway, END_STEP).
  A chute: rolled down slowly, flown over from 100cc on, driven up too. One trestle
  bent at its middle, and the wheel under its head.
- Engine: a kart perched on a deck is not stopped by the island's `slopes` under it
  (HubFeaturesHost `perched`, hub-features.ts `blocks`): the planks climb more than
  SLOPE_CLIMB over the tributary's cliff, a kart going up them was stopped dead.
- `gorgeworks` (hub-props.ts gorgeWorksParts, 1 735 triangles the whole model; its
  own material, worksMaterial: the variant parts and the turning ones, `hubTurn` =
  the axis' x and z along the model's y, its speed: rad per s of the hub's clock, a
  turn a divisor of its wrap; over 50, 100 + rad per unit of the wind's phase):
  1 a paddle wheel between two frames, turning in 18 s (in the river's east arm at
  (20 080, 17 800) and its west arm at (19 536, 17 560)); 1 + 32 the same under its
  head frame, its cap under the shortcut's planks (`head_wheel`: at SHORTCUT_AT px
  along them, scaled so that HEAD_TOP meets their underside; two lantern posts go on
  up either side of the planks, the shortcut's gate seen from the lacets); 2 a
  propeller with canvas blades on a timber mast, turned by the wind; 4 the tower;
  8 the gear block, three gears meshing (GORGE_WORKS.gears: pitch radii 12, 8, 6,
  turns of 24, 16 and 12 s); 16 a wooden stand under a striped canvas roof.
- `gorgeprop` (gorgePropParts, 778 triangles, the shared part material): 1 a pipe
  run's section (36 px), 2 a riser up the rock, 4 an amber lantern, 8 the paddock's
  tent, 16 stores, 32 a line of pennants.
- A prop's turn: 0 its front (+y of its model) to the NORTH, 90 to the west (as a
  tunnel's portals). A solid (island.ts SOLID_VARIANTS) has no height: the wheel
  under the planks keeps its solid within their width (a kart leaving the planks by
  their side stopped in the air against it), and the check says so.
- The check: every piece where it is wanted, off the roads and the decks, on dry
  even ground (the wheels alone in the water, WET_VARIANTS), the risers against
  their rock, no two pieces one in the other; the shortcut's ends on the lacets'
  planks (PLANK_STEP) where their rail is open, no rail of its own, VOID px over the
  ground at its middle, the head frame's cap under it (HEAD_OFF).
- The fix that came with it (gorge_track.py WALLS, WALL_EXIT): the low wall at the
  west wall's top starts 112 px round the bend (was 52); a kart out of the wall
  straight west along the lane's north border ran into its end at (19 230, 17 936)
  and stayed there. The track's check refuses a wall's end in the way out.

**Step 8 (finishing)**: no new prop type.

- **Stone decks** (decks.py, hub-decks.ts): island.json's `ground` (stone decks only:
  the ground under the deck's two edges at each point, `_edges_ground`). The engine
  draws a stone deck's side down to the ground where a kart cannot drive under it
  (under 14 px of room, the engine's headroom) and keeps its soffit 20 px over the
  ground where it can; nothing is drawn across the roadway at its ends. Its dress:
  a brass string course, keystones, collars and medallions at the piers, lanterns on
  the parapets at `lantern_points` (every LANTERN_EVERY segments or so; the engine's
  `lanternPoints` is the same list).
- **Lights**: gorge_works.py `light` is one more box of the glow map (the lanterns
  of SMALL and decks.py `lantern_spots`, the enriched decor's gantries and boilers,
  gorge_machines.py `light_spots`, and since 0.1.17 the places' ten lanterns,
  gorge_places.py `light_spots`; from constants: the glow map is made before the
  works and the decks are laid). check_island.py GLOW_LIGHTS is 22.
- **Landmarks**: `gorgeworks` in LANDMARK_TYPES, its variants 1 | 2 | 4 | 8 (wheels,
  propellers, tower, gear block).
- **Tunnel**: its sections carry SOOT (bit 16: a dark lining, hub-props.ts
  `tunnelSectionParts`); the portals' bit 16 is still the gear.
- **Decal**: `"crisp": True` (hub-decals.ts: a smooth decal kept sharp up close).
- **Chevron boards**: `gorgeprop` variant 64 (CHEVRONS), three outside the bend
  before the lacets' head (SMALL), their chevrons along the bend's way.
- **Water**: gorge.py `trim_lips` (called by `lay_gorge`): a lone point of a ledge's
  stream at its edge, off the fall's line, is dried (the ledge's rock): no sliver of
  water down the face beside the veils. 3 points today.
- **Racing line** (gorge_race.py): TUBE_NEAR (the tunnel's room told 72 px before
  and past it), DECK_INSIDE 12.

Left: the shortcut's checkpoint rule, deep pools, the decals' weight on phones (see
GORGE_NOTES.md, step 8).

**Enriched decor (`gorge_machines.py`)**: laid after the works (`lay_gorge_machines`,
SEED + 3700), checked by check_island.py (`gorge machines`); `python
tools/hub/gorge_machines.py DIR [--write]` re-lays them on an exported island.

- **Pieces** (74): `gorgeworks` variants CLIFF 64 (a great gear half set in the
  rock) + PINION 128 / IDLER 256 (its meshing train), FRAME 512, STACK 1024, ENGINE
  2048 (beam engine), GANTRY 4096 (pipes over the track); `gorgeprop` WALLPIPE 128,
  DROP 256, GAUGE 512, VENT 1024, BOILER 2048, PISTON 4096. Placed from constants
  (CLIFF_PIECES, DROPS, WALL_RUNS, GROUND_WORKS, GROUND_PROPS, GAUGES, VENTS); a gear
  is walked onto its rock (`_foot`).
- **Steam**: `gorgesteam`, the last of PROP_TYPES: low-poly puffs baked at each
  mouth (`hubPuff`: the mouth and 1 + kind + phase) and moved by hub-props.ts
  `steamMaterial` (rise, drift with the wind, grow, fade; STEAM_KINDS: plume, jet,
  vent, side jet; every period divides TIME_WRAP). Its variant bits follow the host
  (`STEAM_OF`); the step-6 tower and gear block get theirs too.
- **Motion**: `worksMaterial` serves both gorgeworks and gorgeprop; hubTurn.z
  ROCK 200+ω (swing), SLIDE_Z 300+ω / SLIDE_X 400+ω (slide, hubTurn.x amplitude, .y
  phase) besides turns and wind.
- **Check**: every piece there; no drawn box on the road, the bridges, the decks,
  the wall's sheet nor in the water; even ground under solids; pieces with no solid
  18 px over the ground or more; the gantries' lowest pipe 40 px or more over the
  road under them (68 today); the gears' faces half out of the rock at least, rock
  behind; steam on a host. check_island.py also lets the gantries and their valve's
  steam over the road (ON_ROAD_VARIANTS).
- **Landmarks**: `gorgeworks` 64 | 1024, `gorgesteam` 1. **Lights**: `light_spots`
  (gantry lanterns, boiler fires) in gorge_works.py `light`'s box.

**Places and wildlife (`gorge_places.py`)**: laid last of the props, after the scree's
biome (`lay_gorge_places`, SEED + 3800); their sites appended last to island.json's
`sites` (`gorge_place_sites`: kind `place`, `unsigned` so no signpost index moves,
`quiet`: no column of light, hub-markers.ts skips them); checked by check_island.py
(`gorge places`); `python tools/hub/gorge_places.py DIR [--write]` re-lays them.

- **Places** (5, PLACES: id, name, site, a viewpoint, its pieces): « Les Tourelles »
  (17 960, 17 150; the west lowland at the foot of the terraced flank), « Source de
  Laiton » (19 570, 16 650; the head of the west arm's spring cleft), « Belvédère des
  Lacets » (20 850, 17 408; the east rim over the hairpin), « Fonderie froide »
  (21 420, 18 010; the south-east plateau), « Moulin à toile » (21 360, 17 470; the
  north-east butte and its foot). None on the lap: reached by driving off it.
- **Pieces** (52): one new type, `gorgehouse` (the last decor type of PROP_TYPES,
  variants: TOWER 1 tower-house with windows lit at night, COTTAGE 2, WALKWAY 4
  footbridge, GARDEN 8 kitchen garden, LOOKOUT 16 bench and spyglass, SPRING 32 the
  spring-house, FOUNDRY 64 the ruined hall and cold chimney, WAGON 128 rusty wagon,
  SCRAP 256, LANTERN 512 amber lantern, RAIL 1024 brass railing; solids per bit,
  island.ts SOLID_VARIANTS); reused: `gorgeworks` PROPELLER 2 (canvas-blade
  turbines), `minecart` 1 (rails), `crate`, `barrel`. gorge_works.py's check leaves
  the places' propellers out (`is_mine`).
- **Wildlife** (hub-wildlife.ts, one instanced draw call per species, KEEP IN STEP
  with WILD_TRACKS): `marmot` (a pair by their burrow on the plateaus' grass, height
  230 px or more: one standing guard, the other grazing then diving into the hole),
  `dipper` (on a stone 10–28 px from the torrents, bobbing, a low flight along the
  bank), `falcon` (circling high over the rims, banking, day only). 7, 7 and 3 today.
  Carnet: group `gorge`, species `marmotte`, `cincle`, `faucon-cuivre`.
- **Check**: every piece there; no drawn box on the road, a deck, the wall's sheet
  nor in the water; at most 12 px of unevenness under one; animals' feet out of the
  water, their reach off the track, decks and sheet, in the gorge's biome; each place
  a site in the biome, reached by driving (steps of 0.8 cell at most) from a road.
**Sky and clock (`gorge_sky.py`, the player's step 3, part 1)**: laid after the
places (`lay_gorge_sky`, no random numbers); checked by check_island.py (`gorge sky`);
`python tools/hub/gorge_sky.py DIR [--write]` re-lays the airship (its region's props
and landmarks.json) in 2 s.

- **The airship**: one `gorgeworks` piece, AIRSHIP 8192, its foot the centre of its
  loop on the machinery's terrace (19 784, 17 656), turn 0, scale 150. Its model
  (hub-props.ts worksAirship: canvas spindle with brass bands, red fins, wooden gondola
  on cables, portholes lit at night, a bow lantern and a riding light, three
  propellers turning) is drawn in its own mesh (SPLIT_VARIANTS) and left out of the
  other pieces' model (LOOSE_VARIANTS, which also gives its sphere: the whole loop).
  worksMaterial moves it round an ellipse of 1 764 x 1 404 px (GORGE_WORKS.airship a,
  b in model units: gorge_sky.py mirrors them), its envelope's axis 491 px high, nose
  along the way, leaning into the turn, swaying and pitching; a lap in 240 s of the
  hub's clock (~21 px/s). No CPU work a frame; no solid (SOLID_VARIANTS 8192: 0); a
  landmark (LANDMARK_VARIANTS gorgeworks | 8192). Check: one airship at its foot, its
  gondola >= 60 px over the ground under and round every point of the loop (87 today,
  over the massif's top). gorge_machines.py leaves it out of its own pieces.
  The notebook (engine only, nothing exported: hub-airship.ts) finds it from its
  landmark in landmarks.json (gorgeworks, hue & 8192): a curiosity of the gorge's
  wildlife group (carnet-catalog.ts `dirigeable`), seen when the chase camera has it
  within 1 200 px, its centre within 80 % of the frame, no ground over the line between
  them (16 samples) two checks in a row, never from a tunnel. Its position now is
  worked out on the CPU from GORGE_WORKS.airship and the hub's clock (KEEP IN STEP with
  worksMaterial); the discovery's mirror follows it (AIRSHIP_TRACK). Moving the loop
  (gorge_sky.py FOOT, or A, B, Z, PERIOD with hub-props.ts) needs nothing more there.
- **The clock** (engine only, no piece laid): the machinery's tower (gorge_works.py
  TOWER, (19 930, 17 548)) carries a belfry shaft and a stone clock stage with four
  dials (worksClock, GORGE_WORKS.clock), seen from the start straight over the gear
  block; its stack goes up through the copper roof (the steam's mouth moved with it).
  The hands turn in worksMaterial on `uHubHour` (HUB_TIME, set each frame from the
  island's hour shown at the top: forced or not), hubTurn modes HAND + 2 x face +
  minute; the dials (and the airship's portholes) NIGHT_LIT: a warm glow fading in
  with the night. The tower is drawn in its own mesh too (LOOSE_VARIANTS: its ~2 200
  vertices out of the ~40 other pieces' vertex shader).
- **The morning mist** (engine only, the player's step 3, part 2: hub-mist.ts, nothing
  exported): low sheets over the gorge's floor at dawn. Built at run time the first
  time it is wanted from the island's points in GORGE_MIST.box (the gorge's 9 regions
  loaded): on a 32 px grid, the floor (lowest ground within 192 px, smoothed 96), the
  rock (highest point within 32 px: each sheet fades out over 4..34 px of air above it,
  before it would cut a cliff) and the zone (the `gorge` biome's points, tunnels and
  portals left out, shrunk then smoothed twice over 128 px; none over a floor above
  150..215 px: the plateaus, not the 120 px terrace). Only the cells where mist can be
  are laid (~11 000 vertices a sheet). One mesh, one draw: the profile's
  `mistSheets` (phone 3, tablet 4, desktop 5, ultra 6; each sheet more opaque when
  fewer) stacked from floor + lift to floor + lift + thick; a 64-texel tiling noise
  texture drifting down the canyon tears its edges; faded near the camera (30..240
  px: the kart and the road stay clear) and into the scene's fog; coloured by the sky
  (its horizon, the ambient, the sun brighter toward it: pink and amber at dawn).
  `gorgeMistAt(hour, weather)`: thick 5..7 h (in from 3:30), rising (lift 0 -> 95 px,
  thick 72 -> 132) and thinning to nothing by 10 h (11:12 in full rain or fog), a
  thin layer at dusk (18:36..22:24); denser in fog, rain and clouds, lighter under a
  clear sky and in the wind. The mesh is hidden (no draw) the rest of the day, away
  from the gorge's box (1 500 px) and under the rock (the mine's shade), and with the
  weather set to "off". Cost (6 h on the floor, Chrome, M-series Mac, 1160 x 819):
  +1 draw call, +107 000 triangles (desktop) / +64 000 (phone), near pass GPU time
  3.5-3.7 ms with or without (within the noise).

- **Back way in** (`gorge_back.py`, `SEED + 4000`, after `lay_gorge_tunnel`): a road
  (BACK_ROAD, laid by `lay_late_roads`, exported as an approach: not one of ROADS) from
  the desert road at (21 720, 15 509), round the Oasis de Saffraya, to the east flank's
  foot (21 077, 16 470); one straight axis at 14 %: a cutting, a 422 px tunnel (low
  portal (21 061, 16 709, 178), gear portal high (21 035, 17 130, 237), 9 sections,
  rock >= 60 px over it, raised in the gorge's own zone only), a cutting up to the
  plateau (21 019, 17 370). The engine extrapolates a tunnel's floor past its portals
  (`tunnelFloor`); the portals and sections lean on the grade (SLOPED_PROPS). A
  signpost at the crossroads (`place_signposts(road_places=...)`: the dead end makes
  no fork and is named only there). Checked by `gorge_back.check` ("gorge back way").
  Its `plateau_path` (a late trail, after the approaches) runs from the back way's
  head to the Belvédère des Lacets and the lacets' head; gorge.py's `NO_LEDGE` keeps
  the east cliff sheer under the Belvédère (no notch to fall into).
- **Copper mine** (`gorge_mine.py`, `SEED + 4100`, after the back way): « Mine de la
  Veine rousse », its mouth on the west arm's bank (19 620, 17 242), floor 102. Six
  `open` tunnels with a `roof` (40 px: only a kart that low uses them) and `shut`
  ends: a 414 px trunk east, the air shaft (south), the vein room (north), the wagon
  room (south); 841 px. The engine's `galleryGround` joins their lanes (a branch
  opens the trunk's wall) and walls the rest; they are no passage nor respawn floor.
  One prop type `gorgemine` (21 variant bits: segments, junctions, rooms, mouth,
  wagons at the kart's scale, small ore clusters, tools, rubble; 3 056 triangles, 20
  pieces); its lanterns are real lights in the game (hub-lamps.ts: a fixed pool of 6
  shader lights, the profile's 3-6 in use, on the lanterns nearest the kart, faded;
  the sun kept out under the rock); only the wagon outside is solid. The rubble's
  high parts (`RUBBLE`, `SEED + 4200`) stay >= 1.5 px off every lane. Wildlife keeps out of its
  footprint. Site `gorge-mine`, carnet `veine-rousse`. Checked by `gorge_mine.check`
  ("gorge mine": rock >= 60 px over it, the bank at its floor, its footprint off the
  track, decks, wall sheet, roads, tunnels and water, the rubble off the lanes, no
  animal).
  Its life (no new type, nothing solid, all on the hub's clock in the vertex shader:
  hub-props.ts `mineMaterial`, `GORGE_MINE.life`): `ROLLING` a wagon of ore rolling
  to and fro on the wagon room's east siding (off the lane: 46 px out and more, the
  lane's edge plus a kart 44), slowing and resting at each end, its wheels turning;
  `LIFT` the air shaft's cage on its cable, up and down in the daylight (its floor
  24 px over the gallery's, over a kart's camera), its pulley turning; `DRIPS` on
  three segments, drops falling from the roof into pale puddles (a glint), a ripple
  spreading, some cycles skipped. `COLONIES` (`SEED + 4500`): 3 `bat` props (12 bats,
  the island's species, hue `CAVE_BAT` 2-3) hung head down under the trunk's end's
  roof and the vein room's; a kart within 50 px under them scares them off in a cloud
  (hub-mine-bats.ts tells the shader the moment; it flies them within their gallery's
  box and back to their roost after 7 s). The model 11 766 vertices (was 10 092);
  the check counts the colonies and the life bits.
- **Pixel-art materials** (`gorge_textures.py`, no random numbers, not part
  of the export): six 32 x 32 motifs made with PixelLab, kept in
  `tools/hub/textures/src/` (wood, brass, copper, iron, brick, rock), packed in
  `src/assets/hub/textures/gorge-materials.png` (32 x 192, grey: each texel its motif's
  luminance over the motif's mean, x 127.5, clamped to 0..2; the layers one under the
  other in MATERIALS' order). Run it again after changing a motif:
  `.venv/bin/python tools/hub/gorge_textures.py`. The engine (hub-materials.ts) reads it
  as a texture array (a layer per motif, repeating, nearest up close, mipmapped afar)
  and multiplies the marked faces' colors by it (strength 0.7, faded out as a texel gets
  under ~a screen pixel), projected along each face's main axis from its place in its
  model (no texture coordinates; turning with a gear, rolling with a wagon), 0.6 world px
  a texel (the rock's 1.2, at 0.6 of the strength: wide soft strata). The faces are
  marked when the models are built, by color: a table per model (hub-props.ts
  WORKS_GRAIN for `gorgeworks` and `gorgeprop`, HOUSE_GRAIN for `gorgehouse`,
  MINE_GRAIN for `gorgemine`, each model drawn inside `grained`), the colors left out
  of a table plain (glass, lanterns and all that glows, water, steam, canvas, crowds,
  boards and arrows, gauges, plaster, soot, greens). All of Gorge rouage's decor of
  those four types: the machinery's brass, copper, iron, timbers (their grain along
  them), stacks' bricks and stone beds (brick courses); the places' tower-house stone
  (brick courses), timbers, brass, green domes and roofs (copper), slate roofs, rusty
  wagons and cogs (iron), bricks; the mine's timbers, lift, wagons, rails, pulley, its
  rock walls, roofs, floor, rubble and talus (rock), its ore (copper). Nothing else
  changes (no texture read elsewhere, the ground's shaders untouched, no new draw call);
  the profile's `materialGrain` can turn it off.

### The crystal waste (`crystal_waste.py`)

A third biome cut out of the desert (BIOMES `crystalwaste`, « Désert de cristaux »:
no seed), east of the red canyon (CRYSTALWASTE: an ellipse, only over the desert left,
`zone_mask`). `place_props` calls `carve_crystal_waste` after the mountain's sites,
then `place_crystal_waste_props` (both SEED + 2019). Its relief: a dark plateau (the
ground's blur, PLATEAU_BLUR, plus PLATEAU_LIFT px), faded out near water, lava,
bridges, circuits, roads, race sites and taken cells. Props:

- `crystal` (CRYSTALS: a few giants, then medium and small clusters), hue a GLOW_TINTS
  index (CRYSTAL_HUES, in patches), glowing (TINTED), solid radius 7. Their light is
  the glow map's second box (GLOW_MARGIN cells round the zone);
- `petrified` in the zone's edge (PETRIFIED_RING): hue 0 rust, 1 ochre, 2 amethyst,
  + 3 for a standing stump (STANDING) with its fallen pieces, else a fallen trunk in
  three pieces; solid [13, 4];
- dark rocks and boulders (PROP_TINTS 3), basalt and pale pebbles (LATE_DETAILS).

In the engine: LOOKS `crystalwaste` (dark polygon cracks, `deep`); no grass;
BIOME_WEATHERS; BIOME_STARDUST 0.35, BIOME_DRIFT 0.2. Not in LANDMARK_TYPES.

Today: 19 532 cells (x 24 752 to 27 776, y 13 408 to 16 080 px), 234 crystals (9
giants), 152 petrified trunks (59 standing), 28 dark rocks; glow box 214 x 192.

### The alien ship's crash crater and its teleport pad (`alien_crash.py`)

The race `alien-ship` is an interior, entered by a teleport pad (not laid into the
island). The crashed ship's hull is driven on, and a jump at the crater's
entrance throws the kart toward it: see "Props driven onto".

- Relief (`generate`): the crater (ALIEN_CRATER), the dunes and mesas faded out of it
  (`crater_calm`), then the furrow the ship ploughed from FURROW_ANGLE (`carve_furrow`:
  from FURROW_FROM radii to FURROW_TO, deepening, sand banks on each side, the rim
  broken).
- Layout (`crash_layout`, at import): the pad on the rim (PAD_ANGLE, PAD_RR, a small
  PAD_FLAT plateau), the junction south of the crater (JUNCTION_RR) where the desert
  road skirts the rim. `ROADS` 8 ends at the junction; the road on to the space centre
  and the pad's spur are appended after the mushroom trail (`TRAIL_ROAD` keeps the
  trail's index for its wooden bridges).
- Props (`place_crash`, first in `place_props`, SEED + 2009): the `alienship` on the
  bowl's floor, nose away from the furrow; `aliendebris` (DETAIL_TINTS, red kept at 1
  so its glowing parts decode) along the furrow and round the ship; rocks, pebbles,
  boulders. The crater (CRATER_TAKEN), furrow and pad are marked in `taken`.
- Export: the site gets `"entry": "pad"` (PAD_SITES). `hub-markers.ts` draws a pad
  instead of an arch; driving onto it (within PAD_TRIGGER px, on the ground) sets
  `HubService.padEntered`, the page flashes and the race starts. Not when the kart
  starts on it or is teleported there: it must drive off first.
- The ship's model (`hub-props.ts`): a 16-sided lens tilted nose down, half sunk, a
  glass cupola, running lights, three swept vanes (one snapped). Solid: a circle
  (radius 74).

Today: the ship at (19 210, 14 540), the pad at (19 177, 15 476), 36 debris.

### The dinosaur egg (`dino_egg.py`)

A small secret (a player's idea): on the little island of grass in the sand west of
the road to the oasis, a meadow patch of 30 cells in a hollow of the dunes.

- `place_dino_egg` (in `place_props`, after the wildlife; SEED + 2630 for its
  turn): finds the patch again in the biomes (the meadow's connected cells nearest to
  TARGET (15 723, 12 085), within TARGET_REACH, at most PATCH_MAX cells), stands one
  `dinoegg` (scale SCALE = 170) at its middle and removes the small things on the
  ground (SMALL) within NEST_CLEAR px. Nothing else moves; the patch's grass stays. No
  patch found: a warning, no egg.
- The model (`hub-props.ts` `dinoEgg`, DINO_EGG): a faceted ovoid ~16 high (~40 px at
  its scale, 2 to 3 times the kart), leaning toward +x, cream with a few green and
  brown patches and scattered speckles (its triangles' albedo), a dark zigzag crack near
  its top; its nest: a mound of hay going down under the ground (the hollow's slope),
  two rings of twigs, tall grass, three ferns, a bone and shell flakes.
- Solid: the egg only (island.ts SOLID_PROPS, radius 7.5: ~19 px), the nest is driven
  over. `soft_steps.py` LOOSE: its ground is rounded like the rest (not locked as a
  big prop's: the hollow stays as it was). Not a landmark (seen within the props'
  range only).
- The notebook: « L'œuf du dinosaure » (`carnet-catalog.ts`, region desert, radius
  160, its photo `assets/img/carnet/oeuf-dinosaure.webp`).

Today: the egg at (15 743, 12 065), 1 small prop removed.

### The dragon's skeleton (`dragon_bones.py`)

A player's idea: lost in a little snow waste north-east of Frost Peak, the skeleton of
a gigantic dragon lying in the snow (~600 px from its skull to its tail's tip), half
sunk here and there; the kart drives right through its rib cage, as through a tunnel.
No road nor trail within ~2 000 px: none laid to it (the waste is driven over).

- `place_dragon_bones` (last in `place_props`, after the dinosaur egg; SEED + 2640 for
  which side the neck turns to and the small turns of the neck, tail and wings): the
  axis runs across the slope (its gradient read GRADE_REACH px round TARGET (21 441,
  4 235)), the cage's floor level from end to end. One type, `dragonbone` (scale 67: a
  model unit ~1 px), in variants (its hue's low bits): RIBS = 8 rib segments (2)
  RIB_STEP = 26 px apart along the axis (RIB_SIZES, smaller toward the ends), the
  pelvis (8) on the last, the spine going down (4) from the cage's front (the neck)
  and back (the tail's root) to either side, the skull (1, SKULL_SIZE) at the neck's
  end, three tail segments (16, TAIL_TURNS, each TAIL_SHRINK smaller) snaking on the
  ground and its tip (32), two wings (64: one spread, one folded back) and four legs
  (128) beside the cage: 22 pieces.
- On the rough ground (~0.3 slope): `dragonbone` is a sloped prop (island.ts
  SLOPED_PROPS, span 256): each piece's hue carries its grade along its model's y (a
  rib's two feet on their own ground, the neck's, the tail's and the wings' ends down
  on theirs) and its lift (the arches level with their feet's middle).
- The model (`hub-props.ts` `dragonBoneParts`, DRAGON_BONE): bones as open tubes with
  their rings carried along them (`dragonTube`), ivory and grey, snow (some frost) on
  the faces turned up (their albedo); the skull lofted through six sections, its upper
  jaw raised off the lower one on the ground, teeth, dark empty orbits under a brow,
  great horns swept back and up; the wing's arm raised, four fingers fanning to the
  ground, torn membrane rags; the legs' toes clawed into the ground. ~3 600 vertices
  for all eight pieces. Drawn one mesh per variant (`hub-props.ts` SPLIT_VARIANTS,
  `variantSlots` / `variantSlot`, in the props' layer and the landmarks' alike): each
  instance runs its own piece's vertices only (~11 000 for the whole skeleton near,
  not 22 x 3 600 ~ 79 000 with every variant folded in the shader).
- Solid (island.ts SOLID_VARIANTS): the ribs' feet (y ±59: the passage between them
  ~110 px wide, ~90 px under the vertebrae), the skull, the legs; the spine, pelvis,
  tail and wings stop nothing. The props in the way (CLEAR px round the bones, the
  passage and PASSAGE_END px beyond its ends) are taken away, the birds left.
- A landmark (LANDMARK_VARIANTS: skull, cage, spine, pelvis, wings). Not LOOSE
  (`soft_steps.py`): the ground round its pieces stays as it was laid on.
- The snow waste (`snow_waste`, SEED + 2645 for its noises and the drifts): the rock
  and taiga (SNOWABLE) round the skeleton turned to the snow biome (its ground, its
  snowy weathers, the frost on the props) over SNOW_RADIUS = 560 px, its edge moved in
  and out by smooth noises (SNOW_WARP), fading over SNOW_FADE into patches (SNOW_PATCH,
  only toward the edge: full snow round the bones), more in the hollows, less on the
  steep slopes; never on the water, a road, a bridge, the lava, a circuit nor a hole.
  It joins Frost Peak's snow to the north-west. No height changed: the passage stays
  as laid.
- On it (`_dress_snow`): the waste's pines snowed under (`snowpine`), snowed firs and
  boulders scattered by position (local_random.py, a GRID px grid, FIRS and BOULDERS
  per million px² within FIRS_REACH; BONE_KEEP px from the bones, PASSAGE_KEEP from the
  passage's axis, off the roads and steep slopes), snowdrifts (`frostprop` 1, Frost
  Peak's, driven over) half burying the tail's segments and tip, the legs' claws, the
  wings' fingers and every third rib's feet outside the cage, all lying with the wind
  (DRIFT_WIND); none in the passage.
- The notebook: « La cage du dragon » (`carnet-catalog.ts`, region montagne, biome
  snow, radius 220, its photo `assets/img/carnet/squelette-dragon.webp`: in the snow, a
  drift over a leg, at noon in clear weather).

Today: 22 pieces round (21 441, 4 235), axis (0.76, -0.66), 6 props removed; 3 935
points snowed, 1 pine snowed, 10 firs, 10 boulders and 16 drifts added.

### Skjaldvik, the Viking village (`viking_village.py`)

A player's idea (« Taïga : un village viking »): a Viking village in a clearing of the
taiga on the north shore of the forest's lake, the mountain behind it (Valhalla, its
own circuit, ~2 km west). Its trail (`trails.py`, kind `village`) leaves the road west
of it and ends in front of its gate.

- `place_viking_village` (last in `place_props`, after the dragon's skeleton; SEED +
  2670 for the houses' sizes and turns and the small pieces'): the village's frame
  from TARGET (13 300, 5 340), u toward TOWARD (the road west, the gate's side). The
  palisade on an ellipse (RADII 212 x 182 px) in sections of 36 model units at scale
  150 (81 px), open at the gate (GATE_HALF) and at a gap toward the lake (LAKE_TOWARD,
  LAKE_HALF); the great hall in the middle (HALL_SCALE 120), its doors toward the gate;
  the square and its campfire between them, the main street from the gate to the
  hall's doors and the way to the lake's gap kept free; HOUSES = 5 longhouses (scale
  104 to 116) round the hall in the arcs between the gate's street and the lake's gap,
  their doors toward it, pushed out until STREET (30 px) from every other building and
  WALL_GAP inside the palisade; braziers at the gate and the hall's doors, shield racks
  along the hall, barrels, woodpiles and hides by the houses, two runestones; the pier
  from the shore into the lake, the drakkar moored alongside (its hull checked all on
  the water). The props inside the palisade (+ CLEAR px) and round the pier and the
  drakkar are taken away, the birds and butterflies left; and along the path to the
  pier (`pier_path`, a trail added after `lay_trails`: straight from PATH_IN px inside
  the lake's gap to PATH_ONTO px onto the pier's foot, ~230 px, PATH_CLEAR each side).
- Two types in variants (their hue a bit each): `vikingvillage` (`hub-props.ts`
  `vikingVillageParts`, VIKING_VILLAGE: a longhouse 1, the great hall 2, the drakkar
  4, the pier 8, the gate 16) and `vikingprop` (`vikingPropParts`, VIKING_PROP: a
  palisade's section 1, a shield rack 2, barrels 4, the campfire 8, a brazier 16, a
  hide on its frame 32, a woodpile 64, a runestone 128). The houses (`vikingHouse`):
  walls of round logs crossing at the corners, boarded gables, a steep roof past them
  (dark thatch and a turf ridge; dark shingles on the hall), crossed bargeboards ending
  in carved dragon heads, a smoke hole, shutters lit at night (`lamp`); the hall's doors
  open on its fire (glowing), painted shields under its eaves (`vikingShield`: eight
  sectors in two paints). The drakkar is Valhalla's `longship` afloat (no rollers, sunk
  VIKING_VILLAGE.draft, painted shields). The runestones are painted red, not glowing
  (Valhalla's are). ~9 700 and ~2 800 vertices (each instance draws all its type's
  pieces, the others folded): ~9 buildings and ~40 small pieces near.
- Solid (island.ts SOLID_VARIANTS): the houses, the hall, the drakkar, the gate's two
  posts (the kart drives between them), the palisade's sections and every small piece;
  not the pier: a floor the kart rolls on (`pier_deck`, once the drakkar is moored: the
  lake's points under its planks a bridge's deck (`pier_strip`, on the model's axis as
  put: the points whose square the planks cover half of at least, PIER_DECK_SHARE, and
  those its axis crosses: as wide as the planks, no gap along it), `lay_walkway`,
  at its planks' height, PIER_DECK over the ground at its foot, PIER_CLEARANCE over the
  lake at least; the bank's lower points in its strip brought up to it: no step onto
  it). Today 7 deck points, 8.5 px over the lake. The houses and the hall on their footings (`footings.py`
  FOOTING_VARIANTS, PLINTHS). `check_island.py` WET_OK: the drakkar on the lake.
- Its glow (`village_light`, a box of its own after Valhalla's): the campfire and the
  braziers light the ground round them at night.
- The notebook: « Skjaldvik » (`carnet-catalog.ts`, region nord, radius 300, its photo
  `assets/img/carnet/skjaldvik.webp`); its name on the map (`place_names.py`: the type
  `vikingvillage`, FIXED « Skjaldvik », drawing no root: the other places keep their
  names; `map-poi.ts`: a village).

Today: 49 pieces round (13 300, 5 340): 5 houses, the hall, 14 palisade sections, the
gate, 26 small pieces, the pier and the drakkar at (13 669, 5 598); 22 props removed.

### The glowing mushroom forest (`place_glow_forest`)

The biome `mushroom` (a seed east of the Forêt Potage, a trail through it). Its props
on jittered grids (GLOW_RULES: glowgiant, glowtall, glowshroom, glowcluster), the 6th
number their colour (GLOW_TINTS, in patches). Their light: each one's colour times its
power splashed (a gaussian) on a map, a pixel per cell over the biome's box,
`GLOW_MAX * (1 - exp(-sum * GLOW_EXPOSURE))`. Today: 2 389 mushrooms, a 400 x 345 box.

### The glowing swamp (`swamp_glow.py`)

The biome `swamp` (two seeds in the south) made mysterious. `place_props` calls
`place_swamp_glow` after the banks are shaped round the buildings (SEED + 2025), before
the generic plants (the swamp's PROP_RULES fill the cells left). Only the swamp's ponds
count (`data["ponds"]` minus the lakes). Props:

- `swamptree` (TREES, denser near a pond, TREE_NEAR): a mangrove on arched roots,
  Spanish moss that sways (SWAY); hue 0 olive, 1 grey-blue, 2 russet; solid radius 3;
- `glowreed` (REEDS, on the banks, BANK cells): cattails whose heads glow (TINTED,
  green or cyan); no obstacle;
- the forest's `glowshroom` / `glowcluster` (SHROOMS, TREE_SHROOMS), green or cyan;
- `wisps` (WISPS, over the ponds, WISP_REACH cells from land): 3 to 5 glowing balls
  drifting in loops (a FAUNA type, moved in the vertex shader), at night only; WET_OK;
- boardwalks the kart drives across narrow ponds (BOARDWALK_SPAN of pond water, bank to
  bank, BOARDWALK_APART apart, BOARDWALKS at most). No river nor lake straight ahead
  for WALK_RUNOUT px (`dry_ahead`); a pond within WALK_GAP px of the far end is
  crossed too (`carry_over`, if at most WALK_CARRIED px long). Spans: the forest
  trails' `bridgewood` (WALK_TYPE, 24 px, stretched 85-115 %), 6 px onto each bank. The
  pond's points in their strip (WALK_HALF) become a bridge's deck
  (`bridges.lay_walkway`, at least WALK_CLEARANCE over the pond, one level from bank
  to bank: the banks' mean); the land under its ends and the mud it's carried over
  brought to that level, eased back to the ground over WALK_RAMP px beyond its ends and
  WALK_SIDE px beside it (no step onto it). No plant on them nor WALK_CLEAR px beyond. A cabin (`fishhut`) beside the far
  end of a few (CABINS, CABIN_APART).

Their light is the glow map's third box. In the engine: BIOME_WEATHERS `swamp`
(including « Feux du marais » `marsh-lights`).

Today: 393 swamp trees, 1 027 glowing reeds, 182 glowshrooms and 124 clusters, 106
wisps, 16 boardwalks (103 spans, 574 deck points), 5 cabins; glow box 424 x 348. Drive
one: (13 183, 16 100) heading south across the pond.

### The coast's lighthouses, fishing villages and wrecks (`coast_sites.py`)

`place_props` calls `place_coast_sites` after the glowing forest (SEED + 2007; its
cells marked in `taken`). Every site stands APART px from the others, away from the
roads (ROAD_CLEAR), race sites (SITE_CLEAR), the harbour (HARBOUR_CLEAR), circuits and
bridges. The coast is read from the sea mask: distance to the sea, the seaward
direction, and the openness (the sea's share round a point, OPEN_SIGMA: a cape high, a
bay low):

- LIGHTHOUSES (LIGHT_APART) on the most open coast (CAPE_SHARE), the tower facing the
  sea, the keeper's `cottage` inland, rocks along the shore;
- fishing VILLAGES on sheltered beaches (BAY_SHARE, the sea straight ahead): two
  `pier`s (PIER_SEGMENT per segment, as far as the sea goes), `fishhut`s snapped to
  the waterline every ~76 px, facing the sea;
- WRECKS in the shallows off a beach.

The ground is flattened under the buildings (MAX_SLOPE). Types: lighthouse, fishhut,
pier, wreck (solids in `island.ts` but the piers). The piers and wrecks stand on the
water (`check_island.py` WET_OK). The lighthouse's beam turns in the vertex shader
(`SPINNING`, `upright`), reaching out at night only.

Today: lighthouses at (27 976, 14 504), (24 344, 2 200), (4 200, 2 440), (13 608,
19 592); 4 villages (28 huts, 37 pier pieces); 3 wrecks.

### The inhabited mountain (`mountain_sites.py`)

`place_props` calls `place_mountain_sites` after the coast's sites (SEED + 2013; its
cells marked in `taken`), in the rock, snow and taiga biomes, APART px apart, away from
race sites, circuits and roads:

- the CABLE CAR first: a valley station (`cablestation`, CABLE_LOW, CABLE_ROAD px from
  a road) and a summit station on a straight line of fixed slope and length
  (CABLE_SLOPE, CABLE_SPAN: the same numbers as `CABLE` in `hub-props.ts`). The search
  keeps the lines whose far end is within SUMMIT_FIT px of the cables' height, the
  cabins CLEARANCE px above the ground, pylons every MAX_SPAN px at most. Each
  `cablepylon`'s scale makes its arm reach the cables (PYLON_SCALE). The summit
  station is variant 1 (no cables nor cabins of its own);
- HAMLETS: 3 to 6 `chalet`s round a `well` on middle-height flats (HAMLET_HEIGHT), near
  a road, woodpiles (`log`), pines and rocks round them;
- REFUGES on the passes (saddles of the smoothed relief, REFUGE_HEIGHT): a stone
  chalet among boulders.

The ground is flattened under the buildings. A chalet's variant bits: 1 roof snowed
(in the snow or above SNOW_ROOF px), 2 stone walls. Variants and cabins are `PARTS` in
`hub-props.ts` (`hubPart` per vertex, `hubHue` per instance); the vertex shader folds
the hidden parts and moves the two cabins along the cables (`CABLE.trip`).

Today: hamlets at (8 696, 3 576), (17 688, 5 416), (19 848, 4 888); refuges at
(16 088, 2 984), (14 008, 3 096); the cable car from (18 392, 9 208) to (18 148,
7 983), 2 pylons.

### The north mountain peopled (`alpine_north.py`)

The massif north of Frost Peak (x 13 000-24 000, y < 5 500: rock, snow, taiga) was
nearly empty (fewer than 8 props in most 512 px squares, no road inside it). Five
named places and three species, its own random numbers (SEED + 5100: the scattered
rocks and trees; SEED + 5101, + 5102: the animals' grids, their turns and scales):

- `lay` (export, right after the crossroads' signposts: no post at the paths' ends,
  every other site, road, trail and prop stays where it was): each place (PLACES: its
  point, its platform's radius, its pieces in its own frame, its front down the slope
  as it was, or a turn of its own: the hermitage's front on the gentle shelf
  north-east of it, its back to the drop, where the kart can back off to see it) on a
  platform (`_platform`: a disc set at its ground's median, a ring as wide eased into
  the relief, never the water, a road nor a circuit); the plants and stones under its
  pieces removed, the island's chalets on its core too (REPLACED: mountain_sites.py's
  stone refuge stood where the Refuge du Grand Névé's goes), 5 to 9 rocks and pines (snowed in the snow) round
  it; then its path (`_path`: trails.py's shortest path, but up to PATH_GRADE = 0.62
  per cell, a mountain path the kart climbs) to the nearest road or path laid before
  it (the refuge's could join the hermitage's, the mine's the tower's), the ground
  eased under it and the plants along it removed: one trail more each in
  island.json's roads.
- The places: « Ermitage des Nuées » (17 952, 3 792: hall, belfry, prayer flags,
  lanterns, cairns, on the snowed cliff over Frost Peak's road), « Refuge du Grand
  Névé » (16 080, 2 976: the island's stone `chalet` 3, flags, a lantern, cairns),
  « Tour de guet des Cimes » (20 656, 3 776: the watchtower, flags, a cairn, a low
  wall), « Mine du Filon gris » (22 144, 3 040, facing its path to the south: its
  mouth dug into a rock escarpment `_scarp` raises behind it on its platform's back
  (SCARP: a face 46 px high within 12 px, a cove round the mouth, a cliff
  soft_steps.py keeps, eased into the rising ground behind), its gallery going into
  the dark (a false depth), two wagons on the rails out of it to its spoil heap, a
  lantern by its door, one on a post, a shed, crates, a barrel, logs, boulders at the
  rock's foot),
  « Bergerie des Estives » (13 840, 2 080: the shepherd's hut, its dry-stone fold, four
  sheep: `livestock` 0, a lantern by the hut's door: its amber splash on the glow map
  at night as the others', in the mountain's one light box). Their sites appended last to island.json's (`kind: place`,
  `unsigned`, `quiet`, after Gorge rouage's), their notebook pages in
  `carnet-catalog.ts` (region montagne).
- One new type, `alpinesite` (`hub-props.ts` `alpineSiteParts`, ALPINE_SITE.bits): 1
  the hermitage's hall, 2 its belfry, 4 a prayer-flag line, 8 the watchtower, 16 the
  mine's mouth (its back sunk in the escarpment), 32 a shed, 64 a wagon on its rails,
  128 the shepherd's hut, 256 a dry-stone wall's section, 512 a cairn, 1024 a lantern
  (its flame `bright`), 2048 the mine's spoil heap. Drawn
  one mesh per variant (SPLIT_VARIANTS): each piece's height its own (the kart lands
  on the hermitage's roof, jumps over a wall). Solids: island.ts SOLID_VARIANTS (the
  flags none).
- Seen from afar and lit at night: the hermitage's hall and belfry and the
  watchtower are landmarks (island1_map.py LANDMARK_VARIANTS `alpinesite`: 1 | 2 |
  8, landmarks.json, drawn beyond the props' range); the watchtower keeps a watch
  fire in an iron brazier on its lookout's floor (`bright`). `light` (export, after
  Gorge rouage's lanterns: a box of its own on the glow map, below the others): the
  lanterns' warm amber splash on the ground round them (LANTERN_LIGHT, the one by the
  mine's door too), the
  watchtower's fire a wider, softer one (FIRE_LIGHT), from the pieces as laid.
- `wildlife` (export, right after wildlife.py's animals: nothing else moves), in the
  band BAND only, wildlife.py's rules (off the roads and paths, the circuits, the
  sites and the places, anything built, APART from every animal): `yak` (a pair
  grazing on the high gentle snow and rock), `wolf` (two trotting round a loop, their
  heads raised to howl at night), `eagle` (a golden eagle soaring in wide circles,
  ~70 px over its foot, by day); and DENSER: more ibex, hares and reindeer where
  fewer than EMPTY props stand within EMPTY_REACH px. Their models, motions and
  tracks in `hub-wildlife.ts`, their notebook species (« Yack des cimes », « Loup des
  neiges », « Aigle royal ») and pictos.
- `check` (check_island.py, « north mountain »): each place a site, its pieces there,
  off the roads and the water, on level ground (14 px at most), a path's ribbon
  reaching its platform; the mine's rock SCARP_MIN px over its door at least; each
  species there.

Today (the band x 12 500-24 600, y 900-5 600): 2 172 props before, 2 301 after; 31
`alpinesite` pieces, the refuge's chalet, 4 sheep; paths of 1 421, 2 130, 4 038,
1 966 and 2 833 px (20 trails on the island before, 25 now); yak 11, wolf 6, eagle 8;
ibex 19 -> 49, hares 17 -> 25, reindeer 9 -> 17. The three new models: ~500
triangles (the wildlife's 22: < 3 200, hub-props.spec.ts).

### The north massif's relief softened (`north_relief.py`)

The ranges' ridged noise (`ridged` squared) creased the north massif every 2 or 3
cells: its flat-lit facets showed as big angular triangles, the slopes broken into
steps steeper than the range. `soften` (in `generate()`, right after the ranges, before
the volcano, the roads, the sites and everything laid on the relief) draws the ground
toward its gaussian blur (SIGMA 2 cells: the noise's finest octaves gone, the range's
shape kept), as much as it is mountain (MOUNTAIN: 0.10 to 0.24 of HEIGHT_MAX) inside
BOX (x 11 800-25 200, y < 6 200, eased over FEATHER 900 px), STRENGTH 0.85 at most and
all of it on the creases' cliffs (STEEP). Not round KEPT (the Tour de guet des Cimes'
shoulder, its rope bridge `cimes-passerelle` and its signpost, drawn by hand on the old
relief). The facets stay flat (low poly). No random numbers (its slot: SEED + 6800).

Measured on the massif's land (x 12 500-24 600, y < 5 600): the creases (a slope's
change from one cell to the next) p99 1.08 -> 0.65, p50 0.10 -> 0.06; cells steeper
than the 70° walls 1 592 -> 874; the peaks ~3 % lower (1 484 -> 1 436 px at most).

`check` (check_island.py, « north massif »): every site in BOX reached driving from a
road (not a trail: a trail must lead to one), the step between two neighbouring
points no steeper than CLIMB 0.75 (~37°: the slope's pull 1.5 a tick, under the
weakest engine's push from a stop; a hop no longer helps, racer.service.ts), round
the water; its report the way driven and its steepest step for each, the creases'
p99. Today all 7 reached (the mine the furthest, 6 368 px), so no new path was needed:
the places' own trails (`alpine_north.py`, PATH_GRADE 0.62) still climb to them.

### The north-west heights peopled (`highlands_west.py`)

The western half of the north's mountain band (x 4 000-13 000, y < 5 500: the sakura
hills' northern slopes, the taiga, the rock and snow above Valhalla's crater; its
eastern half: `alpine_north.py`). Measured first: props per 512 px square (the grass,
flowers and pebbles not counted), off the circuits, roads, water and the crater: the
sakura hills north of the road had 8-15, the rock and snow west of x 13 000 1-7. Four
places, a new species, sakura groves, more animals; its own random numbers (SEED +
5500: the scattered trees and rocks; + 5501, + 5502, + 5503: the animals' grids, their
turns and scales, the owls' pines; + 5504: the groves):

- `lay` (export, right after `alpine_north.py`'s: every other site, road, trail, post
  and prop stays where it was): each place (PLACES) on a platform (`alpine_north.py`'s
  `_platform`), its path first (`_path`, joining the nearest road or a path laid
  before it: the hot springs' joins the sheepfold's), then the place turned to face
  where its path comes in, its pieces laid in its own frame, the plants under and
  round them removed, 8 to 12 trees, rocks or stumps by biome round it
  (SCATTER_KINDS); the shrine's path lined with torii (`dojohall` 32, one every
  TORII_EVERY px along the path as drawn, their feet TORII_CLEAR px off its edge).
  Then `groves`: in each 512 px square of the band mostly sakura with fewer than
  GROVE_EMPTY props, a grove of 3 to 6 cherry trees and a rock or two (never on a
  road, a path, steep ground, near a site or a building).
- The places: « Sanctuaire du Renard blanc » (6 950, 2 500: the shrine's hall, two
  white foxes, the fountain, the wishes' rack, Dojo Sakura's stone lanterns, ten
  torii), « Sémaphore de la Crête » (7 728, 3 264: the semaphore, the keeper's
  `chalet` 2, a cairn and a lantern of `alpinesite`), « Scierie des Grands Pins »
  (10 000, 2 450: the sawmill, two log piles, the woodcutter's stump and sawhorse, the
  log `chalet` 0, crates, barrel, logs), « Sources chaudes des Macaques » (12 530,
  2 880: terraced basins of dressed stone, their rims at the kart's eye: the upper
  one on its plinth spilling into a pool, a second pool; steam rising off their water
  by day and night (STEAM: Gorge rouage's `gorgesteam`, its variants 512 and 1024,
  placed as their basin; gorge_machines.py leaves them out of its own, S_SPRINGS),
  the bathhouse, bamboo fences, stone lanterns). Sites appended last (`kind: place`, `unsigned`, `quiet`), notebook
  pages in `carnet-catalog.ts` (regions sakura, nord, montagne).
- One new type, `highsite` (`hub-props.ts` `highSiteParts`, HIGH_SITE.bits): 1 the
  shrine's hall, 2 its fountain, 4 a white fox on its pedestal, 8 the wishes' rack, 16
  a hot spring's pool (its water `bright`: glowing a little at night, never under the
  snow), 32 the bathhouse (its lantern `bright`), 64 the sawmill, 128 a log pile, 256
  the woodcutter's stump and sawhorse, 512 the semaphore, 1024 the hot springs' upper
  basin (its spill at its front). One mesh per variant
  (SPLIT_VARIANTS); solids in island.ts SOLID_VARIANTS.
- `wildlife` (export, after `alpine_north.py`'s): `macaque` laid with the pools in
  `lay` (a group of three at each pool's middle, its turn, MACAQUE_SCALE (0.8) of its
  scale: ~6 px high; one bathing to its chin, two on the rim's sitting stone, one
  grooming the other;
  `hub-wildlife.ts`, notebook « Macaques des neiges »); then, in BAND only, off the
  roads, paths, circuits, sites and buildings, APART from every animal, where fewer
  than EMPTY things stand within EMPTY_REACH px: foxes (sakura), reindeer (taiga,
  snow), hares, ibex, wolves, yaks on the high rock and snow, an eagle over the peaks
  if room is left, owls on the taiga's pines.
- `check` (check_island.py, « north-west heights »): each place a site with its
  pieces, off the roads and water, on level ground (12 px at most), a path reaching
  it; one macaques' group per pool; 3 torii at least by the shrine.

Today (the band x 3 800-13 000, y < 5 600): 5 056 props before, 5 300 after (3 881 ->
4 127 without the grass, flowers and pebbles); 13 `highsite` pieces, 10 torii, 2
macaques' groups; paths of 615, 267, 570 and 32 px (25 trails -> 29); sakura trees
514 -> 644; animals in the band: foxes 2 -> 10, owls 13 -> 22, hares 7 -> 12,
reindeer 21 -> 18 (wildlife.py's own reshuffled by the new props: its draws follow
the props before it), yaks 0 -> 2, ibex 0 -> 1. The macaques' model ~170 triangles
for three (the wildlife's 25: < 3 700, hub-props.spec.ts).

### The emptiest lands peopled (`open_lands.py`)

A player's wish (« encore quelques animaux et bâtiments »). Measured first: the props
standing out (not the grass, flowers, pebbles, ferns, reeds, bushes, crop rows nor
the animals) per 512 px square over the whole island, off the sea, the roads, the
circuits' squares, 700 px round every race's and arena's site and the lands already
peopled (the north's mountain band, the south-west's Mars, Gorge rouage, Retro City),
smoothed over 3 x 3 squares, the land squares within 700 px of a road or a path
ranked (/tmp/emptyzones/density.png when run by hand). The three emptiest holes, each
of another biome (~1.5-2 props a square): the south desert (x 14 600-16 900, y
16 000-18 400, on the road from the glowing swamp to Gorge rouage; the alien crash's
desert ranked first but its crater fills it), the meadow round the lake between
Circuit Tina and the Soirée de Gala (x 6 900-9 300, y 12 900-15 000) and the
volcano's south-east shoulder (x 22 800-25 000, y 5 300-7 600, round the crater
trail). Five places, one new species, more animals; its own random numbers (SEED +
6000: the scattered trees, rocks and cacti; + 6001, + 6002, + 6003: the animals' grids,
their turns and scales, the ducks):

- `lay` (export, right after `highlands_west.py`'s: every other site, road, trail,
  post and prop stays where it was): each place (PLACES) on a platform
  (`alpine_north.py`'s `_platform`), its path (`_path`, to the nearest road or a path
  laid before it), then the place turned to face where its path comes in, or toward
  its `to` point (the diner square to the road, the guinguette to its lake), its
  pieces laid in its own frame, the plants under and round them removed, 6 to 10
  trees, rocks or cacti by land round it (SCATTER_KINDS).
- The places: « Relais du Mirage » (16 050, 17 320: the diner, its pumps under their
  canopy, the neon sign, the water tower, crates, barrels, cacti; its platform's edge
  ~60 px off the road's, its ground eased up to it), « Les Voitures plantées »
  (15 600, 17 728: six cars planted nose down in a row), « Guinguette du Lac » (7 968,
  13 856: the pavilion, three strings of bulbs, three bistro tables, the rowboat, a
  lantern of `alpinesite`), « Rucher des Prés » (8 560, 14 420: the honey hut, three
  rows of hives, flowers), « Observatoire du Volcan » (on the volcano crater's
  north-east rim, `volcano_crater.observatory_px()`: (24 453, 4 123); the hut on its
  steel legs, its mast). Sites appended last (`kind: place`, `unsigned`, `quiet`),
  notebook pages in `carnet-catalog.ts` (regions desert, campagne, volcan).
- One new type, `opensite` (`hub-props.ts` `openSiteParts`, OPEN_SITE.bits): 1 the
  diner (its windows and roof letters `bright`), 2 the pumps under their canopy (the
  kart under it, round the island), 4 the neon sign (`bright`), 8 the water tower (the
  kart between its legs), 16 a car planted nose down (~58°, tagged), 32 the
  guinguette's pavilion (the kart on its dance floor, round its posts and bar), 64 a
  string of bulbs (`bright`, no solid), 128 a bistro table, 256 a rowboat, 512 a row
  of hives, 1024 the honey hut, 2048 the observatory (its window `bright`), 4096 its
  mast (its beacon `bright`). One mesh per variant (SPLIT_VARIANTS); solids in
  island.ts SOLID_VARIANTS.
- `light` (with the far places' lights, one box per land): LIGHTS by variant, the
  posts' lanterns as `alpine_north.py`'s (`splash_light`): 27 glow lights now.
- `wildlife` (export, after `highlands_west.py`'s): in each land's box and biome,
  off the roads, paths, circuits, sites (SITE_CLEAR) and buildings, APART from every
  animal, where fewer than EMPTY props stand out within EMPTY_REACH px (DENSER):
  scorpions and lizards (desert), foxes (meadow), lizards (volcano); then FLYING:
  butterflies round the lake, bats over the volcano; and `duck` (new: a mallard and
  two ducklings swimming rounds, `hub-wildlife.ts`, notebook « Canard colvert ») on the
  meadow's calm fresh water DUCK_BANK px from the bank, DUCK_MOST groups. No jerboas:
  `mars_base.py`'s check keeps them to the red ground.
- `check` (check_island.py, « open lands »): each place a site with its pieces, off
  the roads and water, on level ground (10 px at most, but the loose pieces), a path
  reaching it; ducks on the water.

Today: 24 `opensite` pieces, 30 trees, rocks and cacti round them; paths of 135, 726,
304, 583 and 393 px; props standing out in the three lands 48 -> 79 (desert), 80 ->
104 (meadow), 59 -> 70 (volcano); animals 4 -> 26, 15 -> 19 (and 25 butterflies'
swarms), 9 -> 24; 4 ducks' families. wildlife.py's own reshuffled elsewhere (its draws
follow the props before it). The ducks' model ~280 triangles for three (the
wildlife's 26: < 4 000, hub-props.spec.ts).

### The rare animals (`rare_fauna.py`)

The notebook's « ✦ Animaux rares », shown only at their own hours and weathers (the
game never draws them at random: their places are laid here). The first one, the white
fox of the « Sanctuaire du Renard blanc » (`hw-sanctuaire`, highlands_west.py; not its
two stone foxes on their pedestals): COUNT (3) places on a ring 82-130 px from the
shrine's point, within 100° of the hall's front (its path's way), on dry, even ground
(6 px over 14 px), off the roads, the paths (22 px), the water and the lava, 14 px from
any prop, 48 px apart, each facing the shrine (±25°). Its random numbers:
`SEED + 8500` (the candidates' order, the turns). The export calls `rare_fauna` once
every prop is laid (it only reads them) and writes island.json's `rareFauna`:
`[{"species": "renard-blanc", "spots": [[x, y, turn], ...]}]` (map px, a prop's turn in
degrees); check_island.py's `check` wants its 3 places on the ring, off the roads and
the water, clear of the props. The game (hub-rare-fox.ts) shows it from 21 h to 5 h
when the sakura biome's weather is a mist, at one place a night (the island's night:
`floor((hours + 3) / 24)` modulo 3). Its places now: (6 871, 2 479), (7 032, 2 500),
(7 034, 2 435).

### The poorest biomes' animals (`biome_fauna.py`)

A player's wish (« encore quelques animaux »). Measured first: the wildlife per biome
(every animal prop, its biome at its foot, over the biome's area: 3.5 px a metre),
/tmp/fauna/biomes.txt when run by hand. Before: the city 2.3 animals a km² (2
species: fish and a flock), the forge valley 2.6 (1: a flock), the desert 18 (5), the
mushroom forest 21 (3, its ground empty by day: bats at night, fish, a flock); every
other land 33 to 134. The three poorest each given a species of its own (types at the
end of PROP_TYPES, `hub-wildlife.ts` WILDLIFE and WILD_TRACKS, notebook pages), and a
few existing ones where they were missing; its own random numbers (SEED + 6500: the
grids, + 6501: turns, scales and hues, + 6502: the benches chosen), after every other
animal (`wildlife` in the export, after `open_lands.py`'s): nothing else moves.

- `pigeon` (new, notebook « Pigeons des bancs », new fauna group « La ville »): three
  pecking round a point beside one of Retro City's benches (`streetprop` variant 1),
  PIGEON_SIDE px along its x on its own line (the street's benches face the
  carriageway: in front, the flock stood on the curb), on the side with more room
  from the other furniture (PIGEON_FURNITURE, PIGEON_ROOM px at least), a few steps
  each; every 25 s or so the three
  fly a round of 6 units over the bench and land (`hubFlap` on their wings, folded on
  the ground by a squeeze across). One bench per 300 px square kept so often,
  PIGEON_MOST flocks; the island's roads through the city kept off PIGEON_ROAD_CLEAR
  only (the city's streets are decals: the pigeons on their sidewalks). These three
  low ones lifted by their motion (`SINK` in `hub-wildlife.ts`): a prop stands half a
  px into the ground, which buried a flat salamander.
- `salamander` (new, « Salamandre de feu »): black, yellow and orange spots on its
  back, tail and head and an orange line along each flank, all `bright` (it was lost
  on the forge valley's dark cinders); slow rounds on an
  ellipse (5 × 3 units) at an uneven pace (`marsbot`'s), wriggling, legs stepping, its
  head turning when it stops. SALAMANDERS: in the forge valley (keep 0.9 within 160
  px of the lava, 0.45 elsewhere) and by the volcano's lava (0.6), LAVA_CLEAR px off it.
- `snail` (new, « Escargot géant »): ~4.5 px long, a round of 3 units in four minutes,
  its foot stretching, its shell rocking, its eye stalks waving; the shell amber, blue
  or pink (its hue). On the mushroom forest's ground (SNAILS).
- DENSER: `jerboa` in the desert (only on the south-west's red lands before:
  `mars_base.py`'s check lets the desert's ones be), `bat` over the forge valley at
  night.
- Off the roads and paths (ROAD_CLEAR), the circuits' squares, the sites (SITE_CLEAR,
  smaller than wildlife.py's: the forge valley is small round its race's site), the
  built props (BUILT_CLEAR: forges, crucibles, wagons, lampposts), the trunks
  (TRUNK_CLEAR; the mushroom forest's small caps and clusters soft), the water and the
  lava; APART from every animal on the ground.
- `check` (check_island.py, « poorest biomes »): each species there, in its biome, off
  the roads, the water and the lava.

Today: 40 pigeons' flocks, 24 salamanders (22 in the forge valley, 2 on the volcano),
29 snails, 26 jerboas in the desert, 4 bats over the forge valley. After: the city 25
animals a km² (3 species), the forge valley 71 (3), the mushroom forest 59 (4), the
desert 23 (6). Their models: 111
triangles for the three pigeons, 74 the salamander, 94 the snail (the wildlife's 29:
4 151, < 4 200 in hub-props.spec.ts, raised from 4 000 for them).

### The pirates' hideout (`pirate_cove.py`)

« Repaire des Forbans » on the north-east coast, in the north massif's seaward flank
east of the Mine du Filon gris (a player's idea: a cave in the mountain, a pirate ship
hidden in a canal joining the sea to the north). Laid by the export right after the
open lands' places (`lay`, SEED + 7000; nothing else moves, the props in the carved
ground removed):

- the canal (`CANAL`): cut south from the sea (y ~1 600) to a round basin (y ~2 310),
  140 to 190 px wide, its water the sea's (level 0, the sea's biome and flags: joined
  to the open sea), its banks rock walls rising `RISE` (1.6) px per px from a 3 px lip
  up to the slope: a gorge 100-170 px deep, the ship's masts under its rims;
- the landing (`LANDING`): a flat shelf of rock at `FLOOR` (10 px) between the basin
  and the cliff, its walls rising the same; the cliff behind the face line rising
  `CLIFF` (3.6) px per px (no step with the side walls at the face line);
- the cave: one `open` tunnel under a `roof` (40 px), as Gorge rouage's mine's
  galleries, from the mouth (22 184, 2 440) 174 px south into the rock, shut at its
  end; the mouth's strip of facets left out (A_PORTAL), its band A_TUNNEL (the rock
  72 px over the floor at least);
- the way down: a ramp cut into the gorge's east wall (22 250 -> 22 500, y 2 380, up
  to the ground there, ~0.29), then a path (`alpine_north._path`) to the nearest
  path: the mine's (885 px);
- the pieces: `pirateship` (along x, its bow to the sea; 658 triangles, 182 afar in
  FAR_MODELS; solid; check_island.py SHIPS: all of it on the water) and `pirateprop`
  (one mesh per variant: the mouth 222, a cave segment 156 (three), its end 56, the
  treasure chest 158 (glowing gold), the ropes and anchor 138; in hub-tunnels.ts
  TUNNEL_PROPS: the cave's pieces on its floor; none solid); the island's `pier`,
  `barrel`, `crate`, `alpinesite` 1024 (lantern posts) round them;
- its light: the landing's lanterns and the mouth's on the glow map (a box of its own:
  GLOW_LIGHTS 28);
- its site (`pirate-repaire`, after the open lands': `unsigned`, `quiet`), the
  notebook's place `repaire-forbans` (Le littoral).

check_island.py calls `check`: its site, its canal's head joined to the open sea, one
ship, its cave among the tunnels, its chest, its landing at its floor (and the north
massif's check: reached driving from a road, 0.74 at most). gorge_mine.py's check
keeps to the roofed tunnels round its own mouth.

### Lava Works' factory models (not laid yet)

The decor of the future Lava Works race in the volcano's crater (docs/nuit/lava-works
cahier.md): its models only, ready to be laid by the crater's script. Three types at
the end of `PROP_TYPES` (`lavaworks`, `lavaprop`, `lavafall`), their models in
hub-props.ts; their variants (a bit of the hue each, `LAVA_WORKS.bits`,
`LAVA_PROP.bits`) each in its own mesh (SPLIT_VARIANTS), each with a poorer model afar
(FAR_MODELS: stripes, bands, ladders, bolts left out). Model units, a map px each 1.5 at
scale 100, front +y. Triangles near / afar:

- `lavaworks` (worksMaterial, as Gorge rouage's machinery): 1 the tall brick stack
  (~133 high, striped plinth, beacon blinking at night; 206 / 86), 2 twin steel stacks
  on their lit boiler house (96 and 78 high; 430 / 196), 4 the blast furnace (conical
  shaft, ring main and tuyeres, uptakes, downcomer and dust catcher (+x), skip bridge
  (-x), taphole and runner glowing (+y); 885 / 380), 8 the gantry crane (legs at x
  ±62, girder 148 long at z 56, its trolley, cable and hook sliding ±40 along x in 24
  s: SLIDE_X; 394 / 186), 16 the great gear's train against the wall (rock behind -y,
  three gears meshing and turning, a turn in 30 s for the great one: `turning`; 707 /
  607; stops nothing), 32 the ladle's portal (legs at y ±21, the pot hung on its tilt
  axis along y through `LAVA_WORKS.ladle.pivot` (0, 34), its spout at +x: still, its
  pour to come; 382 / 218). Solid (island.ts SOLID_VARIANTS): the plinths, the boiler
  house, the furnace and its dust catcher, the crane's and the portal's legs (the kart
  drives under the girder and the pot). Landmarks: 1 | 2 | 4 | 8 (LANDMARK_VARIANTS).
- `lavaprop` (worksMaterial): 1 a pipe run's section along x (±20) under its catwalk
  (deck z 11.6, railings, a blue lamp; 354 / 128), 2 its corner (from -x round to +y;
  500 / 272), 4 a workshop lit from inside (door on the forge's glow, windows, blue
  neon; 160 / 56), 8 the welding robot over its girder, its arm sweeping the seam (ROCK,
  4 s; 194 / 172), 16 the foreman robot (a character to come: `LAVA_PROP.foreman`, its
  name and French line; its antenna blinking; 171 / 156), 32 a worker in orange
  overalls (129 / 106). All solid (their own footprints). Sloped (island.ts
  SLOPED_PROPS, span 64): a hue over 64 carries a level lift (lava_walls.py `_lift`:
  the catwalks' workers up on the deck).
- `lavafall`: a lava fall down the crater's wall, as `plungefall` (lip z 20, foot at the
  origin, 14 wide, scaled to the drop), glowing, its streaks running down in
  `waterfallMaterial`; its crust dark, its splash at its foot (126 triangles; not solid).
- Their smoke and sparks: `gorgesteam` 2048 (the tall stack's), 4096 (the twin
  stacks'), 8192 (the furnace's), dark grey plumes; 16384 the welder's sparks, glowing,
  spraying out of `LAVA_PROP.welder.seam` now and then (side jets). Each placed as its
  piece, in its own mesh (LOOSE_VARIANTS: not run by Gorge rouage's plumes); landmarks
  2048 | 4096 | 8192.

Reused rather than made again: the forge valley's `forge`, `crucible`, `minecart` (its
rails and wagons) and `lamppost`; Circuit Tina's `tinastand` (grandstand and crowd) or
Gorge rouage's stands (`gorgeworks` 16); Gorge rouage's steam (`gorgesteam`).
The sheet of their renders: docs/nuit/lava-works/modeles.png.
### The volcano's crater: Lava Works' new site (`volcano_crater.py`)

Step 1 of the new Lava Works: the terrain only (its track comes later). The volcano
(Mont Ombaki) 1.3 times wider, a flat-floored crater in it. Random numbers: SEED +
7100 (the tunnel's sections; the relief's noise is `generate`'s own fbm draws, their
order unchanged).

- the relief (`relief`, called by `generate` in place of the old cone): the cone
  (VOLCANO_CENTRE, BASE_R 2 795, BASE_H 450 px) and around CENTRE (23 547, 5 417:
  750 px north-west of the cone's middle, the valley of forges off its outer wall) a
  ring: the floor (FLOOR_R 1 320, FLOOR_H 170 px), steep walls up to WALL_R with two
  ledges (LEDGE), the crest (CREST_R 1 600, RIM_H 640 px, CREST_ROUGH), its outer wall
  down OUTER px (wider to the west, OUTER_WEST, where the rim road climbs; narrower
  toward the forges, OUTER_FORGES); the rim's wander (WANDER, LOBES) and the noise
  of the island's own fbm. In the ring the crater's relief replaces the island's;
- the lava (`lava_mask`, POOLS): a round lake round a chimney (VENT: a cone rising
  out of it), a ravine north-west, a low pool west, a basin south-east, all LAVA_H
  (145 px) deep in the floor with BANK px of banks; `finalize` sets the crater's lava
  at LAVA_H. The island's lava flag: a kart falling in is fished out as anywhere;
- the floor kept free (`reserved`: FLOOR_R + 24, in `fin["circuit"]`: no plants,
  trails, streams or animals), the site `lava-works` on it (SITE: (23 497, 6 377),
  south, by the future stands); the rim no lookout of the trails' (`rim`,
  `fin["no_lookout"]`, read by `trails.py`: its belvedere is its own);
- the rim road (`RIM_ROAD`, the island's road LAVA_RIM in ROADS in place of the old
  spur, not meandered): from (22 527, 9 102) on the road south-west of the volcano,
  north up the foot, then three legs across the west wall at a steady climb (LEGS:
  each point at the radius where the wall stands that high, `radius_at`; ~11 %), two
  hairpins, onto the crest and along it to the belvedere (BELVEDERE: (23 222, 3 891),
  north rim, 595 px); its signpost at its start (22 536, 9 165);
- the plunge (`plunge_line`, `lay_plunge`): from the belvedere's end a straight road
  down the inner wall to the floor (1 488 px, level PLUNGE_TOP px on the crest, then
  eased in and out, 40 % at most: steep on purpose), cut into the wall, road flags,
  parapets (`dress`, PARAPET_STEP) along its open edge;
- the forges' tunnel (`lay_tunnel`, after the valley of forges is dressed, before the
  signposts): from the island's road at the valley's mouth (TUNNEL_FOOT (24 687,
  7 689)) a cutting, the portal (24 512, 7 342), 828 px bored at 7.8 % through the
  ring (rock over it 64..537 px), out of the portal (24 141, 6 602) onto the floor at
  (24 085, 6 489) (the grade meets the floor MEET px past it: the approach stays on
  grade out of the portal); portals `tunnel` GORGE | GEAR (industrial), 18
  `tunnelsection` (SOOT, LAMP); no roof (not one of the mine's galleries:
  `hub-lamps.ts`'s uUnderBox untouched); island.json `tunnels` the last (the others
  keep their indexes); its route given to `signposts.py` as a road, its end a road
  place of `lava-works` (as the rim road's end);
- the belvedere: 4 parapets round it and a bench (`hutprop` 2); the Observatoire du
  Volcan (`open_lands.py`, `observatory_px()`: (24 453, 4 123), north-east rim);
- the glow (`light`, `neon_rooftop.splash_light`): spots along the crater's lava's
  edges and the chimney (GLOW_STEP), orange (255, 120, 40), one glow light more
  (check_island.py GLOW_LIGHTS 29).

Removed from the island: Lava Works' old track (its `circuits.py` entry, its spur
LAVA_ROAD/LAVA_BEND/LAVA_TRACK, its dome, its island race; the race itself stays in
the game's data); its valley of forges stays (LAVA_VALLEY). Check: `check_island.py`
OK; SIGNPOST_SITES: Lava Works' crossroads now the rim road's (22 536, 9 165), the
alpine path's post (21 268, 6 031), the observatory's (23 221, 3 827).

### Lava Works' track: its fixed line, its parts on the ground (`lava_track.py`)

Step 2 of the new Lava Works (docs/nuit/lava-works/plan-etape2.md, sub-tasks 1 and 2).
Random numbers: SEED + 8000 (the setts; the second decal + 8001).

- The line, fixed (`lap`): the plans' nine sections (plans.py SECTIONS) fitted to the
  crater as laid, anticlockwise, 8 972 px a lap. Heights: the plans' are over the lava,
  here LAVA_H (145) + theirs (map px, the engine's). The floor stands at 170 (the plans'
  25, not raised to their 40). Corrections: the tunnel 3 level at 345 (plans 200), the
  lacets 170 -> 345, the high deck 345 -> 425 and its ramp to 445, the landing 395, the
  spiral 395 -> 170 in 2.2 turns (~100 px between its levels), the twisted ribbons 170
  -> 157 (the low lane 149: 4 px over the lava), the tower's wall 157 -> 275 (plans
  130), the grated deck 275 -> 170 over 808 px. Start line (23 477, 6 377), heading east,
  the grid behind it (the pole north). Sections (start, map px): 1 (23 247, 6 377); 2
  (23 907, 6 377); 3 (24 497, 5 287) -> (24 517, 5 017); 4 (24 517, 5 017); 5 the ramp
  then the flight (23 380, 4 598) -> (23 090, 4 692) and its landing; 6 (22 900, 4 754);
  7 (22 797, 4 897); 8 (22 437, 5 717); 9 (22 497, 6 007).
- `PIECES` (on the ground: the straight `lw-tribunes`, the twisted ribbons
  `lw-rubans-entree`, `-basse`, `-droite`, `-sortie`, the foot of 9 `lw-grilles-bas`),
  `DECK_SPECS` (decks.py DECKS' format, laid: see below), TUNNEL, FLIGHT, WALL (their
  ends only).
- The decks (sub-tasks 3, 5, 6; decks.py `island_decks`: DECKS then DECK_SPECS, laid by
  `lay_decks` on the exported heights), ~16 100 triangles:
  `lw-lacets` (trestle, 1 706 px, 170 -> 345, into the tunnel's south mouth in its axis:
  S2's last corner on its line; level its last 150 px, over lava_arch.py's ledge);
  `lw-pont` (iron, span 120, 1 478 px, out of the north mouth in its axis (S4's first
  corner on its line, 130 px round, 185 px off the plunge), 345 -> 455 (DECK_TOP, the
  plans' 310), its ramp 200 px at 15 % to 485 (RAMP_TOP, the plans' 340): `lip` "end",
  `land` `lw-reception`); the flight (FLIGHT_RUN 120 px across the ravine, the lip
  over its near bank): lip_landing lands it on the reception from 1.2 px a tick (130 px
  at 1.3, 141 at 1.4, 165 at 1.6), short of it in the lava under 0.9, on the far bank
  under the reception at ~1.0 (to be a fall of the race: lava_race.py), on the spiral's
  floors at 3.5..4; its RINGS (decks.py `rings`: 28, 68 and 108 px from the lip,
  RING_R 30 px, neon blue #3aa8ff, violet #b45cff, gold #ffc23a; laid at (23 259,
  4 638, 490), (23 221, 4 650, 482), (23 183, 4 663, 468)): through all three the
  flight lands 182 px out at 1.3, 200 at 1.4, 240 at 1.6, 290 at 2.4 (the reception
  ends 405 px out), the slowest landing without them (1.2) through two or three of
  them, 1.0 through the first two lands at 122 (else in the lava); at 200cc's full
  speed (LIP_FULL 2.74 and 3.02) through the rings (their boost capped, RING_TOP 2.0:
  3.0 px a tick in the air at most) on the reception too, 364 and 386 px out, 304 and
  341 without them; boosted beyond (an object), on the spiral's top floor (3.4 to 4.0)
  or down on the crater's floor (a fall), never on a rail up to 4.45; `lw-reception`
  (iron, RECEPTION_HALF 64, LANDING 305 px at 395 (285 at first: the spiral's entry
  moved 20 px on), `catch` "start", `bare` from HELIX_BARE (~260 px: where a bent's
  frame, its legs leaning out, would reach the spiral's walls) before its end to its
  end: one bent on the ravine's far bank, its end on the spiral's top floor; no bent
  straddling the spiral's lower floors any more: its braces across their roadway read
  as an obstacle, the player's word, and `gauge_faults` tells one); `lw-spirale` (helix
  round SPIRAL, radius 200 (150 at first: too tight at 200cc, the player's word; its
  middle ~54 px further south, its entry where the jump's way meets it), from 252
  degrees, 2.2 turns, way -1, 395 -> 170, its top level HELIX_LEVEL 220 px where the
  landing joins it, 9.0 % at most, 73 px between floors at least; `rim` 20: its walls
  as far out as the landing's rails; its columns over the west pool's edge turned off
  the lava: check_line checks each station as decks.py `_columns` turns it); `lw-grilles` (iron, 808 px, 275 -> 170 from the wall's top).
  Their conveyor belts (decks.py `belts`): BELT_DECK on `lw-pont` 600 to 880 px along
  (between the plans' two ladles, ~35 % and ~65 % of section 4: none under them; 400
  px before the lip, its ramp untouched), the left lane fast first; BELT_GRATES on
  `lw-grilles` 200 to 600 px (past the wall's seam, before its foot), the right lane
  fast first, phase 3 s (its swaps half a cycle after the deck's).
  BULGE is 0 (the helix's radius one all round).
- LANDINGS / `lay_landings` (island1_map.py `lay_lava_track`): TEMPORARY, a level pad at
  WALL_TOP (275) under `lw-grilles`' start, 48 + PAD px along the wall's end, HALF + 24
  px across, its sides sloping over PAD_SIDE (no spike), until the tower's wall is laid
  (then removed).
- `check_line`: the legs unbroken (2 px), grades 16 % at most, inner edges 40 px round
  at least, DECK_CLEAR 40 between two levels (65 at least), no deck over the lava longer
  than a span with no dry place for a pier (helix posts 12 px off the roadway), the
  plunge 180 px off and the tunnel's mouth 130 px off (185 and 138 today); 8 748 px a
  lap now.
- `lay_bed` (island1_map.py `lay_lava_track`, after Gorge rouage's track): each point the
  nearest piece's by its edge (the two lanes side by side), the ground brought to its
  profile over its half + BED, eased over EASE beyond (the lava round it left level),
  the lava taken out under the bed (`fin["lava"]`, A_LAVA); the road's flags, the
  ribbons (half 52; the lanes 40, 46 px off the road's line, a 12 px gap). `low_walls`:
  `parapet` sections between the lanes. `decals`: one per group (the ribbons 960 px;
  the straight and the foot of 9 896 px), basalt setts, a stone border, yellow and black
  kerbs in the bends, an iron grating with yellow bands at the foot of 9, the start's
  chequers and eight grid boxes.
- volcano_crater.py changed with it: the ravine across the jump's flight (90 x 150 px),
  the west pool along the ribbons (300 x 210 px), the site `lava-works` on the straight
  (23 497, 6 377: its arch across the track, check_island.py arches).
- check_island.py runs `check` (the line, the pieces at their profile within 3 px,
  on their road, off the lava; `lw-rubans-sortie` to its very end now: the tower's
  forecourt at its level beyond it, `lava_tower.py`). `python tools/hub/lava_track.py
  [island dir] [--plan] [--views DIR]` draws etape2-trace.png and etape2-profil.png.

### Lava Works' anti-gravity: the twisted ribbon and the furnace tower (`lava_tower.py`)

Step 2 of the new Lava Works, sub-tasks 7 and 8 (docs/nuit/lava-works/plan-etape2.md).
Random numbers: SEED + 8300 (the wall's image's grain; the roof's decal's).

- **The twisted ribbon (7)**: `ribbon_zone`, an AntiGravityZone along the right lane
  `lw-rubans-droite` (its centre line from ZONE_FROM 100 px after its start to 100 px
  before its end, a point every 6 px; half 40, no curb, `side` 1, ZONE_ANGLE 60,
  ZONE_FLAT 0.25, ZONE_RAMP 120, `wall`, neon #3aa8ff): the lane curls up on its right,
  the low lane stays flat. The rock it climbs (`lay`, `_ridge_height`): a basalt ridge
  along its right edge, from circuits.py `zone_wall_foot` (the rock's foot under the
  curled half's top edge, 3 px up per px across) to a crest RIDGE_RISE 56 px over the
  lane (RIDGE_TOP 12 px wide), down RIDGE_BACK 2 px per px into the west pool's lava
  (taken out where the rock stands). The lane slopes (165 -> 157): circuit_features.py
  checks a `wall` zone level ACROSS (its ground less its centreline's, the karts'
  ground there: hub-antigravity.ts), its low side no wider than its road and room (the
  low wall's `parapet` beyond: 46 px off the lane's line).
- **The furnace tower (8)**: TOWER, the relief's block (its top's points x 22 336 to
  22 624, y 5 808 to 6 032, the corners off by a median of each 3 x 3: no lone spike,
  its south-east corner cut square to the descent's way a cell past its start), its
  top at TOP 275 (lava_track.py WALL_TOP, the plans' 130; the crater's wall kept where
  higher, at its south-west corner); its north face between the foot's row (y 5 792) and
  the rim's (5 808), one cell. The forecourt (`_apron`): the lane's level BASE 157 over
  the sheet's ends and 24 px more, from 110 px before the edge to the foot, eased into
  the floor over 32 px (not the lava): the ribbons' end runs onto it without a step.
- **The wall (8)**: `WALL_FOLD`, a wall_fold.py `WallFold` (Gorge rouage's wall made
  general: any straight edge), its edge along y EDGE_Y 5 776 from x 22 352 to 22 528
  (the tower south of it: the sheet's way +y), RADIUS 16, BEFORE 80, AFTER 32, rise 118
  (157 -> 275), depth 168.3, `under`. Its lane (wall_fold.py `turtle_lane`): from the
  ribbons' end (22 437, 5 717), heading their way (34.2 degrees west of south), 25 px
  before it, a bend left of LANE_R 95 px (inner edge 43) through the foot's quarter pipe
  to 34.2 degrees east, the same bend back right up the face (an S), straight up over
  the rim, out at x 22 453; 263 px. Its image `src/assets/img/maps/lava-tower-wall.png`
  (`python tools/hub/lava_tower.py`: the gorge's, soot-dark plates). The seam at the
  top moves the kart 104.3 px north onto the roof, at (22 453, 5 840).
- **The roof's road** (`roof_line`): from there a bend left of 338 px then 18 px
  straight to DESCENT (22 497, 6 007), the descent on grates' start (`lw-grilles`'
  first point, heading its way: 26.6 degrees east of south), 174 px at 275; its road's
  flags and a ribbon (half 52), its decal (`decal`: the lane's steel deck, blue neon
  borders, chevrons, hazard stripes at the descent). The lane's flat start on the
  forecourt is flagged road too. `dress`: the props on the tower, round it, on the
  forecourt and the ridge removed (and wall_fold.py `clear`); a blast furnace
  (`lavaworks` 4, scale 100, turned 90) and its smoke (`gorgesteam` 8192) on the roof's
  east part, cyan neon lamp posts (`roofprop` 32) along the roof's road (every 56 px,
  66 px off its line, on the top only) and at the forecourt's two corners. The roof's
  rail (`roof_rails`): Toit Néon's concrete barriers with their neon tube (`roofprop`
  8, BARRIER 18 px each at scale 100, solid) end to end along the top's outline,
  RAIL_INSET 8 px in from it: its west, south and east sides, the cut's ends and the
  north rim east of the sheet; open where the lap comes in (the sheet's north rim,
  RAIL_SHEET px beyond its ends) and where it leaves (the descent's mouth, RAIL_ROAD
  px either side of its line), never on the roof's road (34 barriers, 6 on the south
  side: a kart driving straight on from the wall's top is stopped there, no longer
  dropped under the grates). check: every barrier there, the south ones on the roof.
- The grated deck's start (`lw-grilles`, its first 60 px at 275) on the roof: lava_track.py
  LANDINGS' temporary pad under it removed (LANDINGS empty). The right lane's ribbon
  cut where the ridge's rock stands under its edge (`ribbons`, as circuits.py's wall
  zones'), the rock and the lane's ground from a cell in from its low edge kept as
  laid by the roads' evening (`fin["walls_kept"]`); circuit_features.py checks a wall
  zone's ground from a cell in from its low edge (the low lane's slope beyond).
- island1_map.py: `lay` after `lay_lava_track` (its ribbon among the track's roads),
  `dress` after the gorge's wall's clearing, `group` into features.json (a group of its
  own, `lava-works`, its box the ribbons' decal's square: the zone's surface is drawn
  from it), `decal` with the circuits'. check_island.py runs `check`: the zone and the
  fold as this module has them, the wall (wall_fold.py `check`: foot and rim level,
  the forecourt, the lane in its sheet, its bends, nothing in its way) and the lap
  across it (the ribbons' end, the seam, the roof's road, the descent's start: 2 px at
  most), the roof level under its road, its road's flags, the right lane at its
  profile, the ridge's crest over it, no prop on the roof's road. `--write [island
  dir]` writes the group into an exported island's features.json, `--views DIR`
  draws etape2-antigrav-dessus.png, `--test` its own checks.
### Lava Works' race on the island (`lava_race.py`)

Step 2 of the new Lava Works, sub-tasks 9 and 10 (docs/nuit/lava-works/plan-etape2.md).
The race « Lava Works » is raced in the crater, on the island itself, as Gorge
rouage's « Cité rouage » (`gorge_race.py`, whose racing line, K1999's `racing_offsets`,
is reused): its races.json entry is made from the island as exported (`race_data`,
added by circuit_races.py `island_only`, checked by its `check`; check_island.py
prints `lava race`). The id stays `lava-works` (its scores, cups and menus read it):
the hub launches the island's race when races.json has it (HubService.raceCourse),
its map apart stays the menu's. Its random numbers: the island's SEED + 8030 (none
drawn: all computed).

- **The axis** (`axis`, `_legs`): lava_track.py LAP on the island: the ground's pieces
  on the island's heights, the decks as exported (island.json `decks`), the tunnel's
  floor at 345, the jump's flight (straight from the lip at 485 to the landing at
  395), the tower's wall (lava_tower.py WALL_FOLD `line`: its lane in its sheet at the
  foot's 157), then the roof's road at 275 (`roof_line`), unrolled at the seam (the
  roof and on moved back by it, 104.3 px). The start line at (23 477, 6 377), heading
  east (`direction` 90), the grid behind it (lava_track.py `grid_boxes`).
- **The racing line**: STEP 6 px, EDGE 26 px from the edge, the bends cut on their
  inside (OUTSIDE 4 px, DECK_INSIDE 12 px on a deck), the tunnel's room told TUBE_NEAR
  72 px either side, dead on the axis SEAM_NEAR 70 px before the wall's top to SEAM_PAST
  14 past it, and FLIGHT_NEAR 160 px before the lip to 20 px past the landing (the jump
  taken straight): 1 397 points, 8 383 px (the axis 8 886).
- **The checkpoints** (MARKS, 19 with the start line), each with its level
  (`levels`): three on the lacets, three on the high deck (the tunnel's north mouth,
  its bend, the ramp's foot), none on the landing (a kart at 200cc flies over most of
  it more than CHECKPOINT_LEVELS 40 px over it, boosted onto the spiral's top floor
  beyond it: a checkpoint missed there, the player's word), SPIRAL_MARKS 7 down the
  spiral (the first ~200 px in, past every landing; one every 0.31 turn: hub-race.ts nearestIndex looks for a kart among the points between
  its last checkpoint and its next whatever their height, so no stretch between two
  checkpoints passes over another: `check`, SEGMENT_RISE 40 px within NEAR_LEVEL 104
  px), the ribbons' entry (`wide`: its gate sealed past the road's edges, a kart
  thrown wide out of the spiral's foot at full speed validates it; none on either lane: a kart drives the one it likes, the
  low one under the rising lava for a while), the wall's foot (FOOT_BEFORE 50 px before the
  fold) and top (TOP_AFTER 2 points past the seam: found past the seam, the sheet
  under the roof crosses its line lower), the descent's middle and its foot (sealed:
  SEAL 110 px on the floor), the start line.
- `falls` "checkpoint": a kart fallen is carried back to its last checkpoint
  (hub-race.ts: FALL_DROP; and FALL_GAP: a kart down off the road 40 px and more under
  the line's ground at its nearest point is carried back at once, notice « Chute »).
  The jump missed at 1.15..1.4 px a tick lands on the ravine's far bank under the
  landing: carried back to the ramp's foot's checkpoint; slower (or at 1.5, against
  the landing's end), into the ravine's lava: a fall, put back there too; from 1.6 on
  the landing. The lava everywhere is a fall at once (the island's lava: water
  without depth); the rising lava over the low lane too, put back at the last
  checkpoint (the ribbons' entry, dry: hub-race.ts `flooded`).
- `dryLine` (`dry_line`): the line's stretch along the low lane (128 points) moved
  onto the right lane's centre, eased from one to the other over the lanes' first and
  last DRY_EASE 110 px (side by side there, no wall yet): the AIs' while the rising
  lava would cover the low lane before they are through it (hub-race.ts `lineOf`:
  chosen from 60 points before, at the kart's speed, x1.4 and 1.5 s more, then kept
  along the stretch); the same indexes as the line (an AI switches lines without
  losing its place). `check`: on the right lane's centre where the lanes are apart,
  its ends the line's.
- `boxes` (ROWS, 4 of 4): past the start line, on the high deck past the tunnel, on
  the ribbons' entry, on the descent's last straight; `over` (the mini-map): the line's
  stretches over another one (the landing and the spiral's upper turns; the wall's
  sheet left out, drawn where it is seen, `sheets`); `dome` DOME 240 px round the line.
- Its site (volcano_crater.py SITE, (-70, 960) from the crater's middle): over the
  start line, (23 477, 6 377).
- Tests: `src/app/engine/hub/race/lava-bench.spec.ts` (on the island as exported: the
  seven AIs round a lap at 200cc, none carried back, none fallen in the spiral, every
  one over the jump onto the landing, 3 502 to 4 276 ticks; the jump cleared at full
  speed; missed at 1.2 px a tick: carried back at once; at 1.0: into the lava, put
  back; the rising lava: a kart left on the low lane falls in when it is high, put
  back on the ribbons' entry; two laps at 200cc with the lava's cycle from the start:
  the AIs take the dry lane 7 times out of 14, none falls in, 8 490 ticks), and
  island-races-bench.spec.ts (two laps at 150cc and 200cc: 12 176 and 8 408
  ticks). `python tools/hub/lava_race.py [island dir] [--view out.png]` prints the
  entry's numbers and problems (the view: the line, white where it is over another,
  the checkpoints, the boxes, the dome).

### L'usine de robots : sa halle et son circuit (`robot_factory.py`)

Le premier circuit intégré dans un bâtiment (cadrage du joueur : docs/nuit/backlog.md
section 4, son illustration docs/nuit/circuits-references/usine-robots.png). Il
remplace la carte à part du même id (`robot-factory` : records et coupe Galaxie gardés ;
sa carte, ses images et son entrée de gamedata.json supprimées).

- **La halle** (`HALL`, x 6 160..7 720, y 15 020..15 920 : 1 560 × 900 px) dans le pré
  au nord de la base Tharsis (au nord du contre-la-montre du sud, qui passe à 130 px) : son sol aplani à 76 px (un anneau de 112 px le raccorde
  au terrain), le sol de la ville dessous ; ses murs (`usineprop` 1 : des sections de
  60 px, 129 px de haut, une rangée de hautes fenêtres allumées la nuit), sa grande
  porte à l'ouest (2 sections ouvertes sur 54 px de haut) et un bout de route depuis
  la route de la Visite Urbaine ; ses colonnes, son toit en sheds vitrés (travées de
  120 × 150 px), deux ponts roulants. island.json `halls` : pas de pluie ni de caméra
  de cinéma dessous (hub.service `underRoof`).
- **Le tracé** : un huit de 3 697 px, demi-largeur 40 px ; au sol (1 359 px : la ligne
  droite des tribunes, la diagonale de la chaîne de montage, le virage nord-est) puis
  le tablier en fer `usine-tablier` (2 338 px, decks.py : la rampe le long du mur est,
  52 px au-dessus du sol au croisement, le portique de scan, la ligne droite haute et
  ses tapis roulants, la descente le long du mur ouest).
- **Les pièges** (features.json, groupe `robot-factory`) : deux bras robotisés
  (`crusher` + `arm`) sur la moitié gauche de la diagonale, deux postes de soudure
  (`arc` + `slow`, ils freinent) sur sa moitié droite.
- **La course** (races.json, `circuit_races.island_only`) : la ligne K1999 (à droite
  des bras), 8 points de passage, 16 boîtes, le dôme : la halle (sa porte dehors).
- **La ligne de départ et la grille** : un décalque de 256 px, posé sur celui du sol.
- **Le sol** (`floor_decal`, un décalque de 1 536 texels pour toute la halle, SEED +
  2264) : dalles de béton et joints, piste sombre bordée, allée piétonne, zones des
  chaînes de montage, des robots géants et du convoyeur. Avec lui les 32 décalques
  permis (`MAX_DECALS`) sont tous pris.
- **Ce qui dépasse du tablier** (`GIANTS`, `HANGINGS`, `RACKS`) : trois robots géants
  dans leurs échafaudages, un convoyeur aérien de robots, des rayonnages.
- **Vue de l'intérieur** (`hub-hall-cull.ts`) : les objets du dehors ne sont pas
  dessinés, sauf ceux que la porte laisse voir (418 à 357 dessins au départ).

Fait en dernier de l'export (après l'île du prélude) : seules changent les régions
r2-7, r2-8, r3-7, r3-8. Le site de la course est mis sur sa ligne de départ dans
island.json seulement (SITES garde l'ancien point : routes, panneaux, plateaux). Ses
nombres au hasard : `SEED + 9700`. `check_island.py` : « factory race ».

`.venv/bin/python tools/hub/robot_factory.py [--view out.png]` : le contrôle de la course
et, avec `--view`, le tracé, sa ligne, ses points de passage, ses boîtes et ses pièges.

### La Soirée de Gala : son palais, son jardin et son circuit (`gala_palace.py`)

Le deuxième circuit intégré (méthode de l'usine). Il remplace la carte à part du même
id (`gala` : records et coupes gardés ; sa carte, ses images, sa façade, sa lanterne et
son entrée de gamedata.json supprimées).

- **Le domaine** (`BOX`, x 8 900..10 100, y 13 960..15 280 : 1 200 × 1 320 px) au
  nord-est de la route du pré, à la place de l'ancien palais (`galapalace`, retiré
  après race_buildings.py pour que le hasard ne bouge pas ailleurs) et de son jardin
  (gala_gardens.py, ses `galaprop` retirés) : sol aplani à 67 px (un anneau de 96 px
  le raccorde, sans toucher l'eau ni les routes), le sol de la ville dessous.
- **Le palais** (`palaisprop`, hub-props.ts `PALAIS`) : deux ailes de 480 × 420 px au
  sud, une cour d'honneur de 240 px entre elles. Aile ouest : la salle de bal (damier,
  verrière, lustres, couples qui dansent, garde-corps doré). Aile est : la salle de
  banquet (parquet, tables dressées, serveurs) puis, derrière la cloison, la galerie.
  Murs en sections de 60 px (bit 1) : 60 px jusqu'à la corniche (deux niveaux de
  fenêtres), 75 px avec la mansarde ; portes de 120 px de large et 39 px de haut
  (deux sections bit 2) pour la piste, 52 px pour l'allée ; toit en travées de
  120 × 105 px (bit 8, verrières bit 16 au-dessus de la salle de bal).
  Échelle : un adulte ≈ 1,3 kart, une porte de passage ≈ 2 karts (les portes de la
  piste plus larges, 120 px, pour qu'on y double : choix assumé), un étage ≈ 2,5 karts.
- **Le jardin à la française** (900 px de profondeur au nord) : allées de sable,
  parterres de broderie, bassins, le grand bassin, la fontaine d'Apollon, une
  colonnade, deux gloriettes, un labyrinthe de haies (`MAZE`), ifs, orangers, statues,
  lanternes, guirlandes.
- **Le tracé** (`TRACK`) : 3 878 px d'axe, demi-largeur 40 px, au sol partout : départ
  sur le tapis rouge de la cour entre deux tribunes, l'aile est (banquet, galerie),
  le jardin (sa chicane autour de la fontaine d'Apollon), l'aile ouest (la salle de
  bal), retour dans la cour. Marqué A_ROAD (`flag_track`) sans ruban de route.
  La ligne droite du tapis rouge est une route large cachée (`carpet`, roadTown sur
  toute sa longueur) : l'arche de la course l'enjambe (hub-markers.ts).
- **Les obstacles d'ambiance** (solides, aucun piège) : tables du banquet, serveurs
  immobiles, couples de danseurs, bassins et fontaine à contourner, gloriettes.
- **La course** (races.json, `circuit_races.island_only`) : ligne K1999 de 3 691 px,
  9 points de passage, 16 boîtes, le dôme : le domaine moins 6 px (l'allée dehors) ;
  écrite sans hauteurs (un seul niveau, `FLAT_KEYS`).
- **Le sol** : décalques 2 × 2 de 256 texels (2,625 px le texel) : damier, parquet,
  piste de marbre bordée d'or, tapis rouge, sable, gravier, broderies, ligne et grille.
- **La nuit** : fenêtres et verrières allumées (faces `bright`), lustres, guirlandes,
  lanternes et gloriettes dans la carte de lueur (`light`).

Fait en dernier de l'export, après l'usine : seules changent les régions r4-6 et r4-7.
Le site de la course est mis sur sa ligne de départ dans island.json seulement. Une
plaque de boost de la route du pré (9 493, 15 795) disparaît : elle est à moins de
SITE_KEEP du nouveau site. `check_island.py` : « gala race ».

**Depuis le 2026-12-27, le jeu dessine tout le domaine** (`src/app/engine/hub/gala/` : les
deux ailes, la cour, le jardin, leurs obstacles). `gala_hall.py` retire de l'île exportée
les anciennes pièces du domaine, donne au site sa propre arche (`ownArch`, `signAt`) et
éclaire la piste du jardin la nuit (`glow.png`) ; le relancer ne change rien. À relancer
après tout export de l'île, puis `painted_map.py` (le palais y vient de `map_places.ts`).

`.venv/bin/python tools/hub/gala_palace.py [--view out.png]` : le contrôle de la course
et, avec `--view`, le tracé, sa ligne, ses points de passage et ses boîtes.

### La Forêt des Champignons : son circuit intégré (`mushroom_forest.py`)

Le troisième circuit intégré (méthode de l'usine et du gala), un circuit NOUVEAU (id
`mushroom-forest`, « Forêt des Champignons » ; au catalogue, hors coupe : les quatre
coupes sont pleines). Fait d'après le cadrage du joueur (backlog 4.3) et son
illustration (docs/nuit/circuits-references/foret-champignons.png).

- **Le domaine** (`BOX`, x 14 600..15 800, y 7 540..8 740 : 1 200 × 1 200 px) au
  sud-est de la forêt de champignons lumineux, entre le chemin de la forêt et les
  pentes de Frost Peak : la forêt à BASE (la médiane du terrain dessous, 68 px), un
  PLATEAU au nord (BASE + 22 à l'ouest, BASE + 44 à l'est) bordé d'une falaise de
  14 px (un mur), la mare au pied de la cascade, le ruisseau vers l'ouest sous le
  pont, son bassin ; un anneau de 96 px raccorde le terrain (ni sur l'eau, ni à moins
  de 48 px d'une route) ; une allée de la route la plus proche à l'entrée de l'ouest
  (dehors le dôme).
- **Le tracé** (`TRACK`) : 3 348 px d'axe, demi-largeur 40 px, une boucle dans le sens
  inverse des aiguilles d'une montre sur l'écran. Départ plein est sur la ligne
  droite du sud, sous l'ARCHE DE BRANCHES entre deux tribunes ; le premier TRONC
  CREUX (150 px, sol libre 34 px de chaque côté de l'axe) ; le virage du sud-est ; les
  REBONDS GUIDÉS vers le nord ; le TOBOGGAN sur le plateau vers l'ouest, en lacets ;
  la RAMPE du nord-ouest ; le second tronc creux ; le PONT DE BOIS sur le ruisseau ; le
  virage du sud-ouest. Marqué A_ROAD (`flag_track`, pas sous les rebonds) sans ruban ;
  la ligne droite du départ est une route large cachée (l'enseigne la prend pour sa
  route).
- **Les rebonds guidés** (features.json `bouncers`, moteur : world/bouncers.ts,
  hub-features.ts) : le tremplin au sol (rayon 46 px, toute la piste) lance le kart
  sur un ARC fixe (900 ms, 34 px au-dessus de son plus haut bout) vers le premier
  grand chapeau, qui le renvoie vers le second (880 ms), qui le pose sur le plateau
  (940 ms) : 2,7 s en l'air, la même trajectoire pour tous, compté en pas de physique
  (déterministe) ; une petite correction en l'air au joueur (18 px de chaque côté au
  plus, vers le bout de l'arc), aucune pour les IA. Le kart garde sa vitesse ; à
  l'atterrissage la course lui retrouve sa ligne (`HubRace.landed`). Aucun point de
  passage sous les arcs. Il faut arriver sur le tremplin dans son sens (à 100° près)
  et rouler.
- **Le toboggan** (features.json `conveyors` : 103 cases de 24 px sur l'eau, chacune
  poussant le long du courant, `boost` 0,32 de la vitesse de pointe du kart ;
  world/belts.ts, le même mécanisme que les tapis de l'usine) : le joueur garde la
  main. Aucun point de passage dans le courant (la poussée des tapis ne passe pas les
  points de passage : hub.service.ts featuresHost `push`).
- **Les pièces** (`champiprop`, hub-props.ts `CHAMPI`, une variante chacune, un
  maillage chacune, des modèles de loin plus simples pour les troncs, les chapeaux,
  l'arche et les arbres ; couleurs fixes, aucun matériau nouveau) : tronc creux (bit
  1, ses deux parois solides), tremplin (2), grand chapeau (4, son pied solide), arche
  (8, ses deux troncs solides), racines lumineuses (16, sections de 60 px le long des
  bords intérieurs : elles ferment les raccourcis et le bord de la falaise), pont (32,
  ses garde-corps solides), lanterne (64), champignons-étagères (128), arbre géant
  (256), cascade (512), lucioles (1024), souche (2048). Le décor : tribunes, drapeaux,
  champignons lumineux teintés de l'île (`glowgiant`, `glowtall`, `glowshroom`,
  `glowcluster`), roseaux lumineux autour de la mare, rochers.
- **La course** (races.json, `circuit_races.island_only`) : ligne K1999 de 3 261 px,
  8 points de passage, 20 boîtes (5 rangées), le dôme : le domaine moins 6 px ; écrite
  sans hauteurs (`FLAT_KEYS`). Banc (island-races-bench.spec.ts) : 4 111 pas à 150cc
  et 2 754 à 200cc pour deux tours, personne ramené. Dans Chrome à 100cc : les IA en
  1 min 45 à 1 min 56 pour trois tours (35 à 39 s le tour).
- **Le sol** : un décalque de 512 texels (2,5 px le texel) : sol de mousse bleutée,
  veines de racines lumineuses, terre battue de la piste et son bord, bois dans les
  troncs et sur le pont, eau lumineuse du toboggan et sa chute, mare, ruisseau, ligne
  et grille.
- **La nuit** : la lumière des champignons retirés ôtée de la carte de lueur de la
  forêt (`unlight`), une couche de lueur du domaine en plus (`light` : l'eau, les
  lanternes, les champignons tremplins, les lucioles, la cascade, les champignons
  lumineux), posée par `lay_light` : la carte garde la première lumière là où deux se
  recouvrent, celle de la forêt couvre le nord du domaine ; la lumière du domaine y
  est donc ajoutée (les sommes avant l'exposition), sinon l'eau du toboggan restait
  terne la nuit.

Fait en dernier de l'export, après la Soirée de Gala : seules changent les régions
r7-3 et r7-4. Le site de la course est AJOUTÉ à island.json (`ownArch` : hub-markers.ts
ne dessine que l'enseigne, au-dessus de l'arche ; `unsigned` : pas une destination des
panneaux, comme Cité rouage). `check_island.py` : « mushroom race » (la course, ses
rebonds et son courant de features.json à jour, chaque arc finissant où le suivant
commence).

`.venv/bin/python tools/hub/mushroom_forest.py [--view out.png]` : le contrôle de la
course et, avec `--view`, le tracé, sa ligne, ses points de passage, ses boîtes, ses
rebonds et son courant.

### Le Labo Toxique : son bunker, son souterrain et son circuit (`toxic_lab.py`)

Le quatrième circuit couru sur l'île (2026-12-22), appelé en dernier de l'export
après le Gala et la Forêt des Champignons. Un bunker de 1 536 × 768 px (BOX) au sud-ouest du carrefour du labo,
dans le marais ; l'ancien bâtiment `toxiclab` posé par race_buildings.py puis retiré.

- **Pas de surplomb dans la carte de hauteurs** : le souterrain est une fosse creusée
  sous le bunker, ses murs posés sur un pourtour de 16 px (SURF) et son plafond en
  bandes ancrées sur le mur nord (la hauteur d'un décor est celle du sol à son point).
  Le niveau haut à −30 px (UP), le fond à −120 (LOW), le poison à −136 (POISON).
- **La mer** sous le niveau 0 : island.json `dryBox` (la fosse et la rampe de l'entrée
  jusqu'où elle remonte à DRY_ABOVE px au-dessus de la mer : `dry_box` ; avant le
  2026-12-22, la boîte s'arrêtait au mur est et la mer coupait le bas de la rampe, le
  « drap blanc ») ; la grille des vagues s'enfonce au-dessus (sommets abaissés, pas de
  discard) et le plan au-delà la rejette (il en avait déjà un) — hub-water.tsl.ts,
  uWaterDry (une seule boîte à la fois : celle du tunnel du prélude, `seaPassages`,
  la caméra dedans).
- **La nuit** : sa lumière sur la carte des lueurs (`light`, en tête des couches, nulle
  hors du bunker et de sa rampe) : des néons au-dessus de la piste et des passerelles
  tous les LIGHT_STEP px, les cuves, le poison, les écrans ; ambiance sombre mais la
  piste et le bord des passerelles se voient.
- **Le décor tout présent dès l'entrée** : le kart dans le bunker ou à CLOSE_MARGIN px
  de lui (island.json `pits`, hub-props.ts HubProps.closed), ses décors dans leur
  modèle complet partout dedans (plus de modèle de loin au-delà de 420 px : les cuves
  et machines n'apparaissent plus en retard).
- **Le poison** : le drapeau lave (chute immédiate, retour au dernier point de
  passage) teint en vert par island.json `lavaTints` (chunks.ts, hub-far.ts). Pas de
  quai sec où un kart tombé resterait coincé : seuls la salle de la spirale et le pied
  de la paroi sont secs.
- **Le tracé** (~3 550 px, sens inverse des aiguilles d'une montre sur la carte) :
  ligne droite des tribunes vers l'ouest au niveau haut, passerelle d'accès (decks.py
  ne lui pose pas de pilier, il tomberait dans les tours de la spirale : un pilier en T
  `laboprop` 512 au sol de la salle de la spirale, hors de ses tours, et deux paires de
  suspentes au plafond `laboprop` 1024), spirale de 1,5 tour autour de la cage d'ascenseur (decks.py helix), sortie
  au fond, passerelle en S sur le poison et son tremplin, trouée de 30 px (`GAP`,
  20 px avant le 2026-12-22 ; réception 10 px plus bas : le pilote automatique en
  100cc va ~1 px par tick, la réception atteinte dès ~0,6 px par tick), passerelle du
  portique laser, paroi anti-gravité de 90 px (wall_fold.py, ligne dépliée à la
  couture), virage vers la ligne droite. Les passerelles ont l'option decks.py
  `poison` (pieds dans la lave).
- **L'entrée** : un bloc agrandi à cheval sur le mur est, une rampe de 300 px
  (~10 %) dans une tranchée ; le bout de route (`door_way`) mène les panneaux à la
  porte. Domaine fermé aux défis (course-ground.ts CLOSED_RACES) ; island.json `halls`
  (pas de pluie ni de caméra cinéma ; check_streets.py ne compte pas sa rampe).
- **Le jour, sous le plafond** : le sol de la fosse (island.json `pits`) d'un béton
  vert-gris sombre et sa piste à peine plus claire (chunks.ts PIT_FLOOR, PIT_ROAD : la
  couleur des sommets, comme la route éclaircie des halles mais dans l'autre sens ;
  aucun matériau nouveau) ; pas d'herbe sous un toit (hub-grass.ts : les `halls`) ; le
  nom de lieu du HUD celui de la course dont le site est sous le toit (hub.service.ts
  roofedPlaces : « Labo Toxique », « Usine de robots », pas « Ville » ; dès la rampe de
  l'entrée : island.json `siteBoxes`, toxic_lab.py `entrance_box`). Les murs du
  bunker, dedans, du même vert-gris sombre (hub-props.ts laboWallInside : humidité au
  pied, coulures, taches toxiques, rouille) ; au pied de la paroi, les plaques de son
  image fondues dans la couleur du sol (wall_fold.py, option `foot` de l'allure). Le
  pilier et les suspentes de la passerelle d'accès en jaune et noir. La lumière
  ambiante elle-même n'est pas baissée (le mécanisme du souterrain, uUnderBox, sert à la
  mine).
- **Décor** `laboprop` (hub-props.ts LABO, une variante par maillage, modèles de
  loin pour les murs, le plafond et l'entrée) ; pièges : les bouches de vapeur de la
  ligne droite et les deux faisceaux du portique laser (`arc` + `slow`).

`check_island.py` : « lab race », « lab wall ». `.venv/bin/python
tools/hub/toxic_lab.py [--view out.png] [--texture]` : le contrôle de la course, le
tracé, et la texture de la paroi (src/assets/img/maps/toxic-lab-wall.png).

### La Mine de cristaux : sa caverne et son circuit intégré (`crystal_mine.py`)

Le cinquième circuit intégré (méthode de l'usine, du gala et des champignons), un
circuit NOUVEAU (id `crystal-mine`, « Mine de cristaux » ; au catalogue, hors coupe :
les quatre coupes sont pleines), le premier SOUS TERRE. Fait d'après le cadrage du
joueur (backlog 4.5) et son illustration (docs/nuit/circuits-references/mine-cristaux.png).

- **La butte et sa caverne** (`BOX`, x 26 004..27 204, y 13 794..14 994 : 1 200 × 1 200
  px) dans le DÉSERT DE CRISTAUX (crystal_waste.py), sa partie nord-est : au nord-est du
  Colosse d'Oum-Dhiba, la jungle au nord, la côte est à ~370 px. D'abord creusée sous le
  désert de sable (x 17 380..18 580, y 13 650..14 850), déplacée le 2026-12-22 à la
  demande du joueur : le circuit TRANSLATÉ tel quel (+8 624, +144 px : ses coins au même
  endroit des cases de 16 px, x0 ≡ 4 et y0 ≡ 2 modulo 16, le sol, les tabliers et la
  course identiques au point près), l'ancien site rendu au sable. La carte des hauteurs
  n'a qu'une hauteur par point (aucun surplomb) : la caverne est un CREUX au sol plat
  (FLOOR 8 px, au-dessus de la mer) et des parois presque droites (WALL 32 px). Autour
  et au-dessus, une MONTAGNE ROCHEUSE (`mine_massif.py`, 2026-12-22, à la demande du
  joueur ; avant, une butte carrée au dessus plat et un plafond de 100 dalles) :
  - ses FLANCS dans le terrain (`flank`, `feet`, `ledge`) : une crête en dents (326 px
    au moins), des falaises en pans de roche décalés, des contreforts, le pied entre 178
    et 330 px de la caverne (226 devant le portique) ;
  - son SOMMET (`mineprop` 1) et la VOÛTE de la caverne (`mineprop` 256), deux modèles
    d'un seul tenant posés au milieu de la caverne, sur la même grille de 44 x 44 cases
    aux points décalés : neuf pics jusqu'à ~680 px, des gradins ; dessous des blocs
    coincés, des masses qui pendent, 60 rochers et 34 cristaux accrochés. La voûte
    laisse ROOM (78 px) au-dessus de la piste. Leurs points sont écrits par l'export
    dans src/app/engine/hub/hub-mine-massif.data.ts. L'ombre de la caverne
    (island.json `caves`) s'arrête à DARK (306 px), entre la voûte et la crête.
  Des blocs tombés et des cristaux au pied et sur les replats (`outcrops`), des éboulis
  sur le sol de la caverne. Les lueurs du désert de cristaux déjà posées dessous
  s'éteignent dans la caverne (`dim_glow`).
  Dedans : une MESA de 100 px au nord-est (falaises), six PILIERS de roche du sol au
  plafond, la RIVIÈRE turquoise (de l'eau peu profonde 3 px sous le sol, sa teinte à
  elle : island.json `waterTints`, la quatrième, hub-water.ts WATER_TINTS).
- **L'entrée** : l'allée (route de 26 px, `WAY_FROM`) depuis le bout du sentier de la
  Station orbitale (26 064, 16 368), dans le sable, prolongé vers l'est puis plein nord
  à travers le plateau de roche sombre et ses cristaux, à ~145 px à l'est du Colosse
  d'Oum-Dhiba ; un PORTIQUE DE BOIS au pied de la butte, la tranchée qui coupe le flanc
  et la paroi, le cadre de bois de la bouche. L'allée suit le sol (lissé) puis descend
  sur ses DIVE (680) derniers px jusqu'au sol de la caverne (`ramp`, adoucie aux deux
  bouts). Libre hors course ; pendant la course le
  dôme (la caverne) ferme la tranchée. Panneaux : un poteau au départ de l'allée et
  une flèche sur le premier poteau de chaque côté de la route (signposts.py
  `sign_new_places`, le nom après ceux de Gorge rouage dans `signNames`).
- **Le tracé** (`LAP`) : ~4 190 px d'axe (ligne de course 3 958 px), demi-largeur 44
  px (88 px de tablier). La ligne droite du départ au sud (planches peintes, arche de
  bois, tribunes, drapeaux), le grand tablier des MONTAGNES RUSSES sur tréteaux
  (decks.py style `mine` : 1 285 px, de 8 à 108 px, au-dessus de la rivière, deux
  VIRAGES RELEVÉS, des bosses où le kart décolle un peu) jusqu'à la mesa, la mesa au
  sol, la RAMPE DE SAUT (110 px, envol contrôlé) au-dessus du gouffre, la réception, la
  SPIRALE de bois (style `minehelix`, 1,25 tour, rayon 150 px, de 108 px au sol), le
  tablier de l'ouest (une bosse, un virage relevé) et retour. Les tabliers « mine » :
  les formes des tréteaux en bois sombre, deux voies de rails décoratives sur les
  planches (hub-decks.ts `mineRails`), une lanterne lumineuse sur le garde-corps tous
  les quelques points (`mineLanterns`).
- **Les pièces** (`mineprop`, hub-props.ts `MINE`, une variante chacune, un maillage
  chacune, des modèles de loin pour le portique, l'arche et les grues ;
  couleurs fixes, aucun matériau nouveau) : sommet (1), voûte (256), portique (4), arche de
  départ (8, son sommet à 66 px, sous l'enseigne), grue (16), lanterne (32),
  stalagmites (64), cadre de la bouche (128). Le décor : cristaux géants et moyens
  (`crystal`) rouges, verts et bleus (GLOW_TINTS 7 et 8 ajoutés : rouge, bleu),
  wagonnets (`minecart`), tribunes et drapeaux (`tinastand`, `tinaprop`), rochers.
- **La lumière** : sous le plafond (island.json `caves` : la caverne et ses parois),
  hub-lamps.ts garde le soleil dehors comme dans la mine de Gorge rouage et prend les
  lanternes proches (pièces et tabliers) pour ses lumières locales ; la carte des
  lueurs y éclaire de jour comme de nuit (uUnderZ.w) : une couche de plus (`light` :
  les cristaux, les lanternes, la rivière et une lueur douce partout).
- **La course** (races.json, `circuit_races.island_only`) : ligne K1999, 8 points de
  passage (aucun dans le saut), 16 boîtes, le dôme : la caverne ; une chute = retour au
  dernier point sûr (`falls`). Banc : 5 804 pas à 150cc et 4 171 à 200cc pour deux
  tours (6 614 à 100cc), personne ramené. La réception est à 35 px du bord
  (CATCH_U) : un kart lancé à 0,7 px par pas l'atteint encore (le pilote
  automatique du jeu roule à 70 % de sa vitesse, ~1 px par pas à 100cc ; à 50 px il
  tombait).

Fait en dernier de l'export, après la Forêt des Champignons : seules changent les
régions r12-6, r12-7, r12-8, r13-6 et r13-7 (la butte, l'allée, un poteau au bout du
sentier). Le site de la course est AJOUTÉ (`ownArch`, `unsigned`). L'île n'a pas eu à
grandir vers l'est : le désert de cristaux avait la place.
`check_island.py` : « mine race » ; les parois de la butte hors des pics de hauteur
(CAVE_BUTTE).

`.venv/bin/python tools/hub/crystal_mine.py [--view out.png]` : le contrôle de la
course et, avec `--view`, le tracé.

### L'horizon (`horizon.py`)

Les arbres et les maisons de l'île au-delà de la portée des décors, en formes de quelques
triangles. `horizon.py` relit l'île publiée (jamais un export complet) et écrit
`horizon.json` (les sortes : forme, taille, couleurs) et `horizon.bin` (12 octets par
élément : place, sol, sol du relief lointain, sorte, biome, rotation, échelle). À relancer
après chaque export ou retouche des décors, après `far_terrain.py`. Le jeu
(`hub-horizon.ts`) en fait une géométrie par secteur de 3 072 px, écrite une fois ; le
shader les sort du sol où les décors s'arrêtent. Portée, part gardée et brume par
appareil : `hub-profile.ts` (`horizonRange`, `horizonKeep`, `hazeRange`). Un modèle
d'arbre ou de maison retouché : revoir sa ligne dans `MODELS` (`hub-horizon.spec.ts` le
signale). Pour voir : `hubDebug.go("horizon")`, `hubDebug.horizon(false)` pour comparer.

### Retro City et la Visite Urbaine : les deux quartiers de la ville (`retro_city.py`, `visite_urbaine.py`)

Le chantier 4.8 du backlog (cadrage du joueur du 2026-12-22) : la zone de la ville
retravaillée en DEUX QUARTIERS, chacun avec son circuit intégré qui remplace la carte à
part du même nom (ids `city` et `urban-tour` gardés : records, coupes). Échelle
RÉALISTE (le kart ~3,5 px de haut, 3,5 px le mètre : un adulte ≈ 1,3 kart, une porte ≈
2, un étage ≈ 2,5 karts, soit ~9 px ; à l'échelle 100 une unité de modèle fait 1,5 px).

**Relevé de l'existant (avant le chantier).** La ville (biome `city`) couvre la baie à
l'ouest de x ~1 900 à ~5 000, de y ~9 800 (le port, Neon Harbour) à ~15 500. Ses lots
tous les CITY_LOT (150) px portent les bâtiments génériques (`tower`, `tower2`,
`block`, `block2`, `shop`, `warehouse`, `house2` : place_buildings), ses rues
(city_streets.py : un seul décalque, 1 380 tronçons, mobilier, feux, abribus), le parc
et l'étang de Retro City avec le tracé peint de l'ancien circuit (curbs roses, flèches,
barrières `roofprop` 8 : city_park.py), la place de la Visite Urbaine (tour de
l'horloge, fontaine, kiosque à musique, bus : urban_tour.py), Toit Néon (l'arène sur
sa tour, neon_rooftop.py : `rooftower`, `roofprop`) et Neon Harbour (circuit tardif).
Trois routes de l'île s'y croisent au carrefour (3 727, 11 878) : la route du port au
nord, celle de Toit Néon au nord-est, celle de Circuit Tina à l'est, celle de l'usine
de robots au sud-sud-est (route 2, jusqu'à (5 187, 14 371)). Les courses Retro City
et Visite Urbaine se couraient encore sur leurs cartes à part (maps/city.json,
maps/urban-tour.json) ; sur l'île, seuls leurs sites (3 662, 11 908) et (4 652,
13 482). Les défis de la zone « ville » (contre-la-montre Toit Néon → Visite Urbaine,
drift, saut, livraison) suivent les routes : aucun ne passe à l'ouest de la route 2.

**Le plan.** Deux domaines fermés pendant la course, posés EN DERNIER de l'export
(comme le palais du Gala : rien d'autre ne bouge que le domaine, son allée et ce qui
le touchait), dans la ville à l'ouest de la route 2, là où il n'y a ni eau, ni route,
ni défi :

- **Retro City** (`retro_city.py`, BOX x 2 450..3 850, y 12 250..13 450, 1 400 × 1 200
  px), quartier à la NEW YORK : un GRAND PARC CENTRAL (572 × 712 px : pelouses, allées,
  le lac, arbres, kiosque, fontaine) bordé d'avenues larges (80 px de chaussée, trottoirs
  de 14 px) en grille, de GRANDS IMMEUBLES (tours Art déco à retraits, tours de verre,
  immeubles de brique et leurs châteaux d'eau, pierre calcaire ; 100 à 260 px de haut),
  des barrières réalistes (grilles du parc, plots, barrières de chantier, séparateurs
  de béton). Le tracé : la rue du nord vers l'ouest (départ, tribunes au bord du parc),
  Central Park West vers le sud avec sa DÉVIATION par le parc (travaux), la rue du sud
  le long du parc, Madison Avenue, une rue transversale, la 5e Avenue le long du parc.
  Nuit : fenêtres, néons, enseignes et panneaux lumineux ; pluie la nuit (la météo de
  la ville). L'allée part de la route 2 vers l'ouest le long d'une rue de la ville et entre par
  l'est dans la rue du nord.
- **Visite Urbaine** (`visite_urbaine.py`, BOX x 3 400..4 600, y 13 830..15 030,
  1 200 × 1 200 px), quartier PARISIEN HAUSSMANNIEN : immeubles de six niveaux (~70 px)
  à balcons filants et toits de zinc, rotondes aux angles, boulevards et avenues aux
  platanes d'alignement, kiosques, colonnes Morris, bancs, terrasses de café ; une
  GALERIE MARCHANDE couverte (un passage vitré bordé de boutiques que la piste
  traverse) et un RESTAURANT OÙ L'ON ENTRE (le circuit du cuisinier : on traverse la
  salle entre les tables puis la cuisine, ses fourneaux et le cuisinier, et on sort par
  la porte de derrière). L'allée part de la route 2 le long de deux rues de la ville et
  entre par l'est dans le boulevard du nord.

Chaque domaine : sol en PLAN incliné ajusté au terrain (moins de déblais qu'un sol plat
sur la pente de la ville), son décalque peint (chaussées, trottoirs, passages piétons,
pelouses, ligne de départ, grille), son type de pièces (`villeprop`, `parisprop` :
variantes séparées, modèles de loin, les grands immeubles vus de loin comme repères,
solides exacts, couleurs fixes, aucun matériau nouveau), sa course (races.json :
ligne K1999, points de passage, boîtes, dôme = le domaine), son arche de départ sur la
ligne (site mis sur la ligne de départ dans island.json seulement), ses panneaux, sa
fiche du carnet (photo prise dans le jeu), son banc (`island-races-bench`), son domaine
dans `CLOSED_RACES` (aucun défi, relais, PNJ ni stand dedans). Les anciennes cartes à
part supprimées ensuite. L'ancien tracé peint de city_park.py (flèches, ligne,
barrières) n'a plus de course : retiré, ses bordures roses et blanches devenues des
bordures grises (COURSE ; le parc et l'étang restent). Dans chaque domaine les rues de
la ville (city_streets.py) sont effacées et ses bâtiments retirés jusqu'au bout de
l'anneau raccordé (city_quarters.py BIG) ; les noms des lieux gardés (place_names.py
OLD_SITES, QUARTER_DISTRICTS). Le reste de la ville ne change pas.

Le module commun `city_quarters.py` (classe `Quarter`) porte ce que les deux partagent :
le sol, l'allée, le drapeau de route sous le tracé, le nettoyage, le passage de l'arche,
la ligne de course, le dôme et le contrôle (`check`, appelé par check_island.py et
circuit_races.py).

### Les pentes nues autour des sommets (`bare_slopes.py`)

Sur la roche et la toundra, là où rien n'est posé, un groupe tous les 240 px environ
(SEED + 2264, tirages selon la position) : éboulis en éventail vers le bas, congères en
altitude, touffes d'herbe rase dans les replats. `off_roads` retire ensuite ceux que les
chemins des maisons, tracés plus tard, traversent. Les grandes taches du sol (herbe
rase, éboulis gris, névés) sont dans le shader : `slopes` des biomes de hub-ground.ts,
`bareSlopes` de tsl/hub-ground.tsl.ts, sans triangle ni texture de plus.

### Les chemins des maisons (`house_paths.py`)

Chaque maison habitée hors de la ville (`HOMES` : sa porte dans le modèle) a un chemin,
de sa porte à la rue du village, au chemin d'un voisin ou à la route. D'abord les rues
tracées (`STREETS` : les deux rues rondes du village), puis les maisons une à une, la
plus proche du réseau d'abord : un plus court chemin (Dijkstra, cases de 8 px) qui
contourne bâtiments, jardins, cultures, eau et pistes de course, suit la pente douce et
ouvre une clôture s'il le faut. La largeur vient du nombre de portes servies : sentier
de pas (10 px), ruelle (18 px), piste vers un hameau à l'écart (22 px). En dernier dans
l'export : seules les plantes et les clôtures sur leur passage partent, le sol est à
peine lissé. `check_island.py` (`houses_without_path`) refuse une maison sans chemin,
sauf `EXCEPTIONS` (huttes et chalets posés au bord d'une piste de course, deux tourelles
perchées de Gorge rouage). Vue : `chemin-village`.

### Le revêtement des routes (`road_surfaces.py`)

`island.json` `roadSurfaces` : le long de chaque route, des repères [px, revêtement], lus
en fondu : 1 la terre (la nature), 1,5 l'empierrée (la campagne), 2 les pavés (au moins
4 maisons à 330 px), 3 l'asphalte (à 420 px de la ville, autour des lieux urbains
`URBAN`) ; `null` : une piste de course, dessinée comme avant. `carve` abaisse le sol de
1,8 px sous une route de terre (1,1 px sous un sentier), un léger bourrelet au bord : la
physique lit ces mêmes facettes ; rien près de l'eau, des ponts, des tunnels, des
circuits, des bâtiments ni des arènes. Le moteur : `hub-road-look.ts` (la terre de chaque
biome, le profil des rubans : ornières, bordure), `tsl/hub-road.tsl.ts` (les motifs au
pixel, dans le matériau des rubans, sans pipeline de plus). Vues : `chemin-foret`,
`chemin-desert`, `chemin-neige`, `route-banlieue`.

### L'éclairage des routes (`road_lights.py`)

En dernier dans l'export, sans rien déplacer (SEED + 2263) : environ 1 200 luminaires au
bord des routes et des chemins (les larges d'abord), et leur flaque sur la chaussée dans
la carte des lueurs (`light`, une couche de plus : check_island.py GLOW_LIGHTS 37 ; aucune
lumière dynamique). Les réverbères déjà là au bord d'une route reçoivent aussi leur flaque.

- `KINDS` : les luminaires de chaque biome ; `LAMP` : leur type, leur variante, leur
  échelle, leur couleur. Les nouveaux sont `roadlight` (`props/road-lights.ts` : lanterne,
  lanterne de papier, torche, balise à neige, lampe de chantier), les autres existaient
  (réverbères réduits sur l'asphalte, champignons luisants, cristaux).
- Un pas de 165 px tout droit, 105 px en virage et aux carrefours (`STEP`, `TRAIL_STEP`
  sur les chemins), en quinconce, décalés au hasard ; `DARK` : les biomes sombres plus
  forts. Jamais sur une route, un pont, l'eau, un circuit, un défi ni devant une porte
  (`Ground.free`, revérifié par `check`).
- Entre deux lampes, le moteur : un liseré clair au bord des routes la nuit, sombre sur
  la neige (`tsl/hub-road.tsl.ts` NIGHT), les lignes de l'asphalte plus vives, des phares
  qui portent plus loin (`hub-light.ts` HEADLIGHT_REACH). Vues : `nuit-foret`,
  `nuit-desert`, `nuit-neige`, `nuit-marais`, `nuit-village`, `nuit-banlieue`.

### Les repères de nuit des circuits, les faisceaux des phares (`night_marks.py`)

`raceedge` (`props/race-edges.ts`, rien n'arrête un kart, le tracé ne change pas) : à Neon
Harbour, un liseré de néon au bord de la piste (cyan à droite, rose à gauche) et des
panneaux de flèches au dehors des virages ; à Frost Peak, des piquets orange à
réflecteur, et des plots ambrés sous les galeries. `lightbeam` : le faisceau translucide
de chaque phare de la côte, posé à son pied, à son échelle et dans son angle, après
`world_scale.apply`. Vues : `nuit-neon-harbour`, `nuit-frost-peak`, `nuit-phare`.

### La ville vivante : commerces, immeubles, lieux (`city_life.py`)

Demande du joueur du 2026-12-22 (« rendre la ville cohérente et homogène, rajouter des
commerces, de la diversité »). Dernière étape de l'export, sur les décors seulement : les
bâtiments génériques de la ville (`GENERIC`) partent, remplacés par des îlots à l'échelle
des deux quartiers (3,5 px le mètre). Le sol, les rues, leur mobilier
ne changent pas. Au hasard par lot : SEED + 12100.

- Un îlot (un lot de 150 px, 94 px entre ses trottoirs) : quatre modules de 34 × 22 unités
  en moulinet (`SLOTS`), une façade et un pignon chacun sur les rues. Un module trop près
  d'une route (ROAD_CLEAR), d'un défi (COURSE_CLEAR), d'une chose gardée ou sur une pente
  (SLOPE) n'est pas posé (un arbre à la place s'il tient).
- Les quartiers (`district`, `MIX`) : `midtown`, `paris`, `port`, `faubourg`, `centre`.
- Les types (hub-props : `props/city-shops.ts`) : `shopprop` (16 commerces ; deux mêmes à
  SHOP_APART px au moins), `homeprop` (immeubles, voitures garées, camionnettes, vélos),
  `cityprop` (école, caserne, marché, terrain de basket, chantier) ; placettes et parkings
  avec les pièces existantes (`SPECIALS`).
- Les voitures garées (`park_cars`) : dans les rues seulement (la chaussée lue sur le
  décalque des rues, `street_reader` : sombre et opaque), loin des carrefours, des routes
  de l'île et des défis.
- De loin (240 px : `from`), un modèle pauvre par commerce (six familles de murs) et par
  immeuble, un maillage chacun (FAR_SPLIT_ALWAYS) ; les voitures et les vélos ne sont pas dessinés.
- La lumière des vitrines sur le trottoir (`light`) : une couche de la carte des lueurs
  (check_island.py GLOW_LIGHTS 36). Contrôle : `check`, dans check_island.py.
- Essai rapide sans export : `python tools/hub/city_life.py` sur une île exportée où elle
  n'est pas encore posée (décors seulement).

### Lava Works' rising lava over the twisted ribbons (`lava_track.py` `lava_rise`)

Step 3 of the new Lava Works (the dangers), section 7: the crater's lava by the
twisted ribbons rises over their low lane for a while, again and again, and goes
down; the right lane, twisted up its basalt ridge, stays dry (docs/nuit/lava-works
3-rubans-tordus.png, D). features.json's `lavaRise` in the `lava-works` group
(lava_tower.py `group`, from the heights as exported; engine: hub-lava-rise.ts):

- `polygons`: the ground it floods at its high level, the low lane's strip (RISE_LANE
  56 px from its line) and the west pool (volcano_crater.py POOLS[3]) grown by its
  bank, where the ground is under RISE_HIGH, the right lane's strip kept out; a cell
  over their edge (the sheet's border under the ground beside); two parts today (the
  low lane's side, the lava behind the ridge), 134 points.
- `low` 145 (LAVA_H), `high` 154 (RISE_HIGH: 5 px over the low lane at 149, 1.8 px
  under the right lane where they join, its lowest); `times` RISE_TIMES 20 s low, 3 s
  of warning (the lava boiling, its spouts, the lamps flashing; its last `up` 1 s
  rising), 8 s high, 2 s going down (the lane covered through its first half).
- `lane`: the low lane's line where it is under the high level; `lamps`: two warning
  lamps on the low wall's ends (where the lanes part and join, RISE_LAMP 14 px over
  them); `spouts`: RISE_SPOUTS 12 sites along the low lane (SEED + 1).
- The clock: a race's time since its start (the same for its players together); on
  the island, the hub's clock (HubClockService `total`: an online party's guests
  follow their host's). A kart on the ground it floods under the lava falls in: on
  the island put back on the last safe place (never on that ground), in a race at
  its last checkpoint. The AIs take `dryLine` (lava_race.py). The mini-map draws the
  low lane red while it is covered. Its look: one flat unlit sheet over the polygons
  (a 32-texel crust texture drifting, its colour the island's lava, brighter and
  pulsing while it boils, ~3 Hz), the spouts' blobs one instanced mesh (36), the lamps
  a post and a bulb each. `hubDebug.lava("low" | "warn" | "high")`, `hubDebug.lava()`.
- `check_rise` (lava_tower.py `check`, check_island.py `lava tower`): features.json's
  is this module's, the whole low lane under its high level inside the polygons, the
  right lane out of them and over the high lava (RISE_DRY 1 px at least).
- Tests: hub-lava-rise.spec.ts (the cycle, the ground covered), lava-bench.spec.ts.

### Lava Works' rock arch over the tunnel 3 (`lava_arch.py`)

Step 2 of the new Lava Works, sub-task 4 (docs/nuit/lava-works/plan-etape2.md).
Random numbers: SEED + 8200 (the outline's wander, the crown, the cracks, the first
lamp).

- `shape`: an isolated spur on the floor's east side round lava_track.py's TUNNEL (its
  plan a superellipse, BODY: 34 px past each portal along the axis, 132 px half wide,
  its middle 16 px east of the axis; WANDER 14 px), sheer flanks (CLIFF: over 22 % of
  its inside), its crown 130..190 px over the tunnel's floor, rough; ~340 x 270 px, its
  top at ~534 (364 over the floor 170). Off the wall's foot (~1 150 px from the crater's
  middle at most), its fall's pool and its scree.
- The tunnel (`lay`, after `dress_lava_walls`), as gorge_track.py's: level at 345
  (TUNNEL_Z) from a (24 497, 5 287) to b (24 517, 5 017), 270 px, tunnels.py's flags,
  `open`, no roof (hub-lamps.ts mineGalleries keeps the roofed ones only: the mine's
  under-box does not grow); the faces over its portals capped at HEAD (64 px), rising
  FACE (3) px per px behind and beside; the rock 64..189 px over the tube. Its portals
  `tunnel` GORGE | GEAR (south), GORGE (north); 6 sections `tunnelsection` ROCK (the
  underworld's dark tube) with a LAMP every other one. The last of the island's tunnels.
- The ledges: the ground exactly at 345 out of each portal over LEDGE (64) + a cell
  along the deck meeting it (lava_track.py DECK_SPECS: `lw-lacets`' end, `lw-pont`'s
  start: it leaves b ~28 degrees west of the axis) and LEDGE_HALF (60) either side,
  and along the axis (check_island.py MOUTH_ALONG), INTO (18) px into the portal's strip;
  a sheer drop beyond (a lone point 56 px off its neighbours' median brought to it:
  the ledges' outer corners, a cliff's notch; their core, CORE 60 px out, 44 across,
  kept at 345).
- `decal` (448 texels, a texel a px, nearest): dark basalt, the cracks (a noise's zero
  lines: an orange rim, a yellow core), transparent off the spur and on the ledges, its
  foot faded; on the flanks the cracks drawn from above run down as streaks.
  `light_spots` (added to `volcano_crater.light`): a spot every 90 px round the flanks.
- `check` (check_island.py): its tunnel among the island's, not roofed, its ledges at
  345 (0.05 px) 0..32 px out across the lane, its crown 130 px over the floor at least,
  no road nor lava on it, off the wall's foot. `python tools/hub/lava_arch.py [island
  dir] [--plan] [--views DIR]` draws etape2-arche-dessus.png and etape2-arche-coupe.png.

### The crater's walls and rim: Lava Works' decor (`lava_walls.py`)

Step 4 of the new Lava Works: the walls and the rim dressed, the floor left to the
race's track (`lava_track.py`): nothing on the floor but the falls' pools. Random
numbers: SEED + 8100 (the scree's clumps, the workers' turns).

- the benches (`benches`, called by `volcano_crater.relief` on the wall's u): level
  terraces held at one u across the wall, eased back to it (EASE along and behind,
  EASE_FRONT under them: a buttress, no spike): high ones (HIGH, u 0.667, ~515 px)
  under each tall piece, a corniche part way up (MID, u 0.38, ~375 px) along
  CORNICHES; no tall piece under the rim road's crest stretch (185..258 degrees: its
  lowered bed's banks ease down the wall's top) nor over the plunge or the tunnel;
- the tall pieces (TALL, `lavaworks` 1 / 2 / 4 at 120..140 %, LANDMARK_VARIANTS and
  their far models): 3 stacks (42, 80, 330 degrees), 2 twin stacks (92, 129), 2 blast
  furnaces (31, 149), 64..119 px over the rim; their smoke `gorgesteam` 2048 / 4096 /
  8192 (gorge_machines.py S_LAVA: not its own);
- the falls (FALLS, `lavafall`, 5: 166, 185, 215, 243, 2 degrees): their foot FALL_IN
  px inside the wall's foot, scaled to the drop from the corniche to the lava (~230
  px); their pools (`pools`, added to `volcano_crater.lava_mask`): half an ellipse
  against the wall's foot (POOL: 80 px along, 46 px into the floor), the lake's lava;
- on the corniche: 3 gear trains (GEARS, `lavaworks` 16, east), 2 pipe runs (RUNS:
  south-west 103.., north-east 339..; a corner, 5 sections, a lit workshop, 2 workers:
  `lavaprop` 2, 1, 4, 32; the workers on the corniche beside the catwalk) and 3 more
  workers up on each catwalk (DECK_WORKERS, 1.3 / 2.9 / 4.5 sections from the corner:
  `lavaprop` 32 lifted onto the deck, DECK 11.6 model units over the section's ground,
  its hue's lift code over KIT_SPAN 64; facing along it or over a rail). `check`: 4 at
  least lifted;
- 2 gantry cranes on the crest (GANTRIES, `lavaworks` 8, 25 and 110 degrees, along it);
- the scree (SCREE_*): ~50 dark rocks and boulders (tint 4) on the wall's level spots
  only (its benches, its ledge: 20..180 px past its foot, SCREE_TRIES spots tried each,
  level within SCREE_LEVEL px per px of the rock's radius), none by the plunge, the
  tunnel, the track's tower wall (138..158), the falls nor the pieces; `settle_rocks`
  (on the heights as written, before platforms.py) removes any rock or boulder on the
  walls hanging off the slope (the scree, the island's own: they stood on their middle,
  their downhill side in the air, read as floating blocks or holes), and the check
  fails on one;
- the light (`light_spots`, added to `volcano_crater.light`: no glow light more): the
  falls (foot and part way up), the furnaces' tapholes, the workshops.

Check (`check`, check_island.py): 4 falls at least, each with lava at its foot
(`lavafall` among WET_OK); the wall's and the rim's pieces off the lava, on level
ground (8 px), the tall ones RIM_OVER px over the rim. Views:
docs/nuit/lava-works/etape4-parois.png (top), etape4-belvedere.png, etape4-cascades.png.

### The crater's floor: Lava Works' venue and life (`lava_floor.py`)

Step 4 of the new Lava Works, its floor round the track (the walls: `lava_walls.py`).
Every piece at a fixed place (map px, chosen on the exported island: the track and its
decks are fixed), off the track, the lava, the tunnels' mouths and the decks' piers,
never under a deck lower than its top (HEIGHT, CLEAR px more). Random numbers: SEED +
8400 (the wagons, the workers' turns, the ore heaps). Called after `lay_lava_arch`.

- the venue along the start straight (y 6 377): 2 covered grandstands and their crowd
  (`tinastand` 1 at 140 %, Circuit Tina's: ~4 800 triangles each near, 226 far) south
  of it either side of the start line (x 23 300 and 23 700; the race's arch over the
  line is hub-markers.ts's, the site's), the timing tower (`tinastand` 2, at 60 %:
  ~65 px high, a stand's scale; 130 % towered over them) in the infield by the line, 2 chequered flags (`tinaprop` 4) short of it, 7 lamp posts;
- the ore line (RAIL_LINE: an arc at 1 272 px round the crater's middle from 56 to 28
  degrees, between the S-bends' first trestles and the wall's foot, then north up the
  east floor): `minecart` rails (6th number 1) from beside the forges' tunnel's mouth
  to the depot under the east wall's gears, wagons of glowing ore (6th number 0: a
  train of 3 at the depot, a few on the way); the depot: a lit workshop (`lavaprop`
  4), a crucible, two heaps of dark ore (rocks, tint 4), 2 workers;
- 5 welding robots (`lavaprop` 8, their sparks `gorgesteam` 16384 on the same place
  and turn) facing a pier: 3 by the S-bends' trestles, 2 under the foundry's high
  deck (~200 px under it), a worker by 4 of them;
- the foreman robot « Boulon » (`lavaprop` 16) on the floor at the forges' tunnel's
  mouth, facing it (no talking characters on the island: LAVA_PROP.foreman's line not
  shown yet), a worker beside him;
- 2 decorative ladles (`lavaworks` 32, their lip, model +x, toward the lava) on the
  big lake's south-east and west banks (the pouring ones, the race's dangers, will
  hang over the foundry's high deck: nothing of the floor's there);
- 2 more lit workshops south of the straight's ends, a worker each;
- the light (`light_spots`, added to `volcano_crater.light`): the workshops, the
  welders' arcs, the lamp posts, the timing board, the ladles' pots.

`dress` drops (and prints) a piece on a road, a tunnel's flag, the lava or off the
floor's level (6 px); `check` (check_island.py): every piece laid, on the floor's
level, none on a road, in the lava, at a tunnel's mouth (70 px), on a pier's leg
(18 px past its footprint) nor under a `lw-` deck lower than its top + CLEAR. ~72
pieces, ~19 000 triangles near (the grandstands ~9 600 of them, the rails and wagons
~3 500). The notebook: « Fonderie du Volcan » (`carnet-catalog.ts`, region volcan,
biome volcano, radius 300: the grandstands, the tunnel's mouth, the plunge's foot; its
photo `assets/img/carnet/fonderie-volcan.webp`; its view tuned in hub-place-view.ts:
the grandstands from the track); « Lava Works et la vallée des forges » is now « La
vallée des forges » (its id `lava-works` kept, its points the valley's).
`python tools/hub/lava_floor.py [island dir] [--view PNG]` checks an exported island,
draws etape4-fond-dessus.png.

### The talking characters: speech bubbles (`npcs.py`)

Characters with a speech bubble over their head (only the bubble for now: no forced
weather, no dialogue choice). The engine (`hub-talk.ts`, the page's `hub-talk`
component) fades the bubble in when the kart is within 220 px and the head is on the
screen and not behind the relief, out beyond 260 px; never in a race, a challenge, the
pause or the cinema view. Each character is exported in `island.json`'s `npcs`: `id`,
`name`, its foot `x`, `y` (map px), `head` (px over the ground: the bubble's anchor),
`view` (the point `hubDebug.npc(id)` puts the kart on, turned toward it) and `lines`
(shown in turn, one per approach). Add one by adding it to `place_npcs`.

- « Vieux Brumaire »: an old villager (`villager`, the last prop type, at scale 150,
  ~9.6 model units high; solid, `SOLID_PROPS`; 362 triangles near, 99 in its far
  model) by the street of the sakura hills' hidden village (ninja_village.py): along
  the spur road within 220 px of `TARGET` (6 110, 3 770), 44 to 62 px off its
  centreline, the clearest spot nearest the target (no road, water or lava within 10
  px, nothing standing within 22 px, the ground level within 4 px), turned toward the
  street (± 8°, `SEED + 8700`); the small things under him removed. Today at (6 105,
  3 701).
- « Boulon », Lava Works' foreman robot already laid by `lava_floor.py`
  (`FOREMAN_AT`): only his bubble (head 22.5 px, view 120 px toward `FOREMAN_FACES`).

`island1_map.py --export` calls `place_npcs` last of the props (after the bosses'
arenas): nothing else moves. `check_island.py` runs `npcs.check`: both characters
there with a name and a line (90 characters at most), their prop at their foot, off
the roads, the water and the lava, their view point dry.

### Lava Works' dangers: ladles, spouts, the chimney's bombs (`lava_hazards.py`)

Step 3 of the crater's track: its dangers, as traps of the circuits' (a group of
features.json of its own, `lava-works-dangers`, added by island1_map.py's
write_features; the engine: `traps/lava-trap.ts` for their logic, `traps/lava-traps.ts`
for their runners, run by hub-features.ts with the races' traps). Places computed from
the fixed line (lava_track.py `pieces`, `_deck_line`), heights the track's (`z`: a
kart on another level is left alone):

- two `ladle`s on the foundry's high deck (`lw-pont`, 520 and 900 px from the tunnel's
  mouth, never by the ramp, its lip and the rings: RAMP_CLEAR): the factory's ladle
  (hub-props.ts LAVA_WORKS.ladle, `lavaLadlePieces`: its portal and its pot round its
  tilt axis) drawn 3.1 px a model unit, its legs either side of the 104 px deck and on
  down to the floor. A loop of 7.2 s (the second one 3.6 s later): 1.5 s of warning
  (the pot shivers, its molten top glows, an orange shadow blinks on the band), it
  tips (the shadow 3 px wider each way as it warns, a glowing fence 7 px high round
  it, fading upward: read edge on from the kart's low camera), ~2 s of pour (a curtain of molten iron onto a 40 px band ~60 px ahead of the
  portal, splashes), it rights itself, the puddle cooling. Each pour's side in turn
  (`pours`: -1 the left half, 1 the right, 0 the whole width);
- three `spout`s by the road's edge: the twisted ribbons' way out, the start straight's
  lake side (west of the line), the spiral's foot (outside it): a crusted vent that
  bubbles and casts its shadow for 1.5 s, then throws an arc of lava blobs (one
  instanced mesh) over the road's edge for 1.4 s every 5.4 s;
- `bombs` of the lake's chimney (volcano_crater.py VENT, its mouth at 206): world/
  volcano.ts's bombs, smoke and blasts, on a fixed rhythm (every 8 s from 3 s), one
  bomb on each of four ZONES (the lacets twice, the grates' foot, the high deck's
  start), each zone's next target each eruption; their shadow blinks where they fall
  for 2.6 s, `bold` (VolcanoOptions, Lava Works' only): a thicker ring, 1.4 times its
  size at the launch shrinking onto the blast, pulsing.

In a race, the race's clock (deterministic from its start, the same on every side of a
race together); elsewhere the group's own clock. A kart caught spins out (the traps'
hit: slowed, no control 1.1 s, no death); the AIs wait before a danger as before a
laser (traps.ts `aiActions`, the trap's level checked: `threat`'s `h`).
`python tools/hub/lava_hazards.py` prints the group and checks it (the ladles off the
ramp, every target and splash on the road). Bench: lava-bench.spec.ts runs the race
with them (the AIs' mean lap +1 %, one hit). Its random numbers: SEED + 8500 (none
drawn).

### The mushroom forest's treants (`treant.py`)

A walking tree, « Tréant » in the notebook (group bois, « La forêt de champignons »):
two root-legs, a mossy trunk with glowing eyes, two branch-arms, a crown of moss and
glowing mushrooms on its crown and shoulders; ~19 model units high at 80-90 % (~22 px,
six karts high, a third of a giant mushroom). One type, `treant` (hub-wildlife.ts),
478 triangles, moved in its vertex shader as the rest of the wildlife (no far model:
the wildlife has none), compiled with the other creatures.

- `treants` (export, after biome_fauna.py, `SEED + 6700`): a jittered grid over the
  mushroom forest, 18 turns tried at each point; a lane kept where its whole rectangle
  (±64 units along, ±10.5 across) is in the forest, off the roads, the water, the lava,
  the sites (200 px) and the built (40 px), on flat ground (1.6 px off its foot's
  height at most: the engine keeps the foot's height) and clear of the giant
  mushrooms' stems and roots (22 px), the tall ones (11), the small ones, the trees,
  the rocks and the snails. Two at most, 1 500 px apart.
- Its motion (`TREANT_*`, KEEP IN STEP with WALK and WEAVE): along its lane from -60
  to +60 units in 75 s (slowing at the ends), weaving ±4, then 7 s turning round on
  the spot; the legs stepping in turn with the distance walked (no sliding), the
  trunk swaying and bobbing, the arms swinging, the crown nodding.
- `check` (check_island.py, « treants »): one or two, their lanes flat, in the forest,
  off the roads, the water and the lava.

Today: 2 treants, at (13003, 7241) and (15852, 7300); debug view `fauna-treant`.

### Bourbeux's clearing (`bourbeux_glade.py`)

The swamp's boss arena (« Le Grand Bourbeux », the notebook's « sud » zone): the dry flat
disc at (9600, 17040), radius 240 px, by the swamp's trail, chosen by hand (no road nor
trail across it). boss_arenas.py
levels and clears it (after the other two), then `dress` (SEED + 9700): two staggered rows
of moss-hung swamp trees, glowing reeds and mushrooms at their feet, open toward the trail
(`GATE`). `puddles` ([{x, y, r}], six) go in island.json's `bosses`: the holes he dives
into, drawn flat by the game (no water, no decal). check_island.py `check`.

### The Kraken's cove (`kraken_cove.py`)

The basalt coast's boss arena (« Le Kraken », the notebook's « basalte » zone): a disc of
open sea at (28240, 11930), radius 300 px, no ground levelled, no prop removed. `build`
(SEED + 14000, after the prelude's arenas) puts three groups of basalt organs beyond the
dome (north, east, south: the shore is where there are none) and three pairs of red and
green buoys from the pier's end to the dome, and gives its entry of island.json's
`bosses`. The pier is the game's own deck (engine/hub/boss/kraken-cove.ts, which also adds
the arena to an island exported before this module; kraken-cove.spec.ts compares the
numbers). check_island.py `check`.

### The Great Canyon of the Winds (`wind_canyon.py`)

A canyon to cross under the glider, cut in the north of the red canyon's zone, west of the
jungle's road: laid after every other place, with its own random numbers (`SEED + 23000`).

- `AXIS`: the middle of its floor from the mouth (level with the road) to the cirque, its half
  width, its height (54..61 px); each bank has its own noise (width, bench, brink).
- `RIM` (270 px): the plateau round it, stepping down to the island's ground (never under it);
  `TABLE`, the plateau inside the bend, reached by `TRAIL` (30 % at most).
- `PADS`, `ROUNDS`: the level places the game's own pieces stand on (the refuge's ledge, the
  marked walls' feet and tops, the bridges' and arches' ends): the same numbers as
  `src/app/engine/hub/canyon/canyon-layout.ts`. Move one, move the other.
- `ROAD` and the island's roads keep their ground (nothing moves within 45 px of them). A point
  over `LONE` px from its neighbours takes their median: no lone column.
- What stood on the moved ground goes; its own rocks, chimneys and bushes keep off `FREE` (the
  updrafts, the walls' run-ups, the bridges' ends). Two of the red canyon's eight stone arches
  stood there: they are set again on the table (`STONE_ARCHES`).

`check_island.py` runs its `check`: the floor rolled, the trail's grade, every level place at its
height, nothing in the way.

### The Stilts of Brumevase (`brumevase.py`)

A fishermen's village on a wading lagoon in the south-west marsh, laid after every other
place with its own random numbers (`SEED + 32000`).

- `LAGOON` (ellipses, a noisy edge) at `LEVEL`: shallow by its banks and in `FORD`, deep round
  `ISLET` (`MOAT`: only a floating kart reaches the heron's chest).
- `ROUNDS`: the level places of the game's own pieces (the frogs' rock, the three walkway ends);
  `WALKS`: the walkways' axes, kept clear of plants. The same numbers as
  `src/app/engine/hub/brumevase/brumevase-layout.ts`: move one, move the other.
- `NORTH`, `EAST`, `WEST`: its trails, to the north road, the lab's side and the beach.
- `CABINS` (without a path on purpose: `house_paths.py` exceptions), `WRECKS`, uneven groups of
  swamp trees, reeds, lilies, frogs, flamingos. `light`: one more light of the glow map.

`check_island.py` runs its `check`: the lagoon's level, the level places, the trails' grade.

### The Giants' Golf (`giants_golf.py`)

The karts' crazy golf in the bare meadow of the west, laid after every other place with its own
random numbers (`SEED + 33000`).

- `golf-ground.json` (`src/app/engine/hub/golf/`): the level, the fairways, greens, cups, humps,
  bunkers, funnel and pond, read here and by the game: one set of numbers. `golf_ground` is
  `golf-layout.ts`'s `groundZ`: change one, change the other (`golf.spec.ts` compares them).
- `WEST`, `EAST`, `SOUTH`: its trails, to Retro City's north road, the forest's road and the
  farms' lanes. `KNOLLS`: low mounds between the holes.
- `FARMS` (a cottage, a barn, a paddock, a trail to the door), `MERES` (wadeable), and `_dress`:
  woods, broken hedges, hay, herds, flowers over `MEADOW`, never evenly. `light`: one more light
  of the glow map.

`check_island.py` runs its `check`: the ground against `golf_ground`, the pond, the trails dry,
clear, gentle and joined to the network.

### The Great Sleeper (`sandworm.py`)

The sand worm asleep in the bare desert of the centre, laid after every other place with its own
random numbers (`SEED + 37000`).

- `sandworm-ground.json` (`src/app/engine/hub/sandworm/`): the level, the basin, the dunes' lines,
  the mounds, the worm's spine, read here and by the game: one set of numbers. `sand_ground` is
  `sandworm-layout.ts`'s `groundZ`: change one, change the other (`sandworm.spec.ts` compares
  them). The level is the ground of the old `launchramp` to the crashed ship (89.1 px), kept where
  it was at the end of the caravans' line.
- `WEST`, `EAST`: its trails, to the caravanserai and to the crashed ship's trail. Nothing changes
  within `TRIAL_CLEAR` px of the desert's time trial, nor in the mothership's domain.
- `OASES` (wadeable, their green ground) and `_dress`: cactus, ruins, bones, rocks, animals over
  `DESERT`, never evenly. `light`: one more light of the glow map.

`check_island.py` runs its `check`: the ground against `sand_ground`, the oases, the trails dry,
clear, gentle and joined to the network.

### The Four Winds Relay (`wind_relay.py`)

A stop at the island's great central crossroads (x 15,510, y 10,525), between the village's road
and the forest's.

- `relay-ground.json` (`src/app/engine/hub/relay/`): the level, the flat, the three lanes and the
  gardens. The one source, read by the generator and by the game (`relay-layout.ts`);
  `relay.spec.ts` compares the exported ground with it.
- The lanes only join the roads: the crossroads' own roads keep their line and width.
- Around it, 700 to 900 px sown unevenly: fields, hay and livestock to the west, mushrooms to
  the north, rocks and dry bushes to the south-east. Nothing tall between the relay and the two
  roads (`screens`), so that its signs show. Nothing solid within 12 px of a road.
- Parked cars and vans are `homeprop` and `tourplace` props (`PARKED`).
- Random numbers: `SEED + 39000`. The buildings and the post are drawn by the game
  (`relay-models.ts`), not exported.

### The Lava Titan's crater (`titan_crater.py`)

The volcano's boss arena (« Le Titan de lave », the notebook's « volcan » zone): a small cone
of its own at (22912, 8256), floor at 40 px, radius 330 px, south of the great volcano and off
the domains of Lava Works and the volcanic jungle. `relief` raises the cone, digs the bowl, its
lava lake and islet, four basalt mounds and a ledge cut in the wall, climbing 100 px round the
bowl (the last phase's flight); `build` (SEED + 19200) flags the lava, dresses the rim, lays the
trail to the road and gives its entry of island.json's `bosses`. The game reads the same shape
from engine/hub/boss/titan-crater.ts (titan-crater.spec.ts compares them once the island is
exported). check_island.py `check`.

### The Ghost Captain's strand (`ghost_beach.py`)

The coast's boss arena (« Le Capitaine fantôme », the notebook's « cote » zone): a beach levelled
at 7 px round (14780, 18720), radius 310 px, below the caravans' camp, where his galleon lies
aground. `build` (SEED + 21000) levels the sand (never the sea's points, nor the ground of the
camp's tents), repaints it, clears the props, dresses the edges and lays the trail to the camp;
it gives the arena's entry of island.json's `bosses`. The ship itself is the game's own
(engine/hub/boss/ghost-ship.ts: hull, ramp and deck, the same numbers as `FOOT` and `KEEL`
here). check_island.py `check`.

### The Celestial Carp's basin (`carp_falls.py`)

The sakura hills' boss arena (« La Carpe céleste », the notebook's « sakura » zone): a meadow
levelled at 106 px round (8080, 4048), radius 300 px, in the hollow under the Semaphore's ridge.
`build` (SEED + 29000) raises a cliff round its north side with a spring, a stream and one high
fall (waterfalls.py `lay_fall`), digs the basin at its foot (wadeable round it, deep in its
middle), leads its brook along the arena's edge into the great river's first pool (that river
had its head there), clears the props, plants its cherry trees and lays its trail from the
hamlet. The water's flags, shallows and shore are redone in its own window only. The game has
the same numbers (engine/hub/boss/carpe-falls.ts; carpe-falls.spec.ts compares them).
check_island.py `check`.

### The Thousand Bulbs Fair (`prairie_fair.py`)

The great meadow of the island's centre-south, its fairground (« La Foire aux Mille Ampoules »,
the notebook's `foire`) round (12330, 13500). `build` (SEED + 31000), after every other place:
the fairground levelled at 69 px, the beds of the five tulip fields, the ramp's landing disc in
the hollow (12560, 14330); the way from the village (11247, 11964) through the alley to the
desert's road (15812, 13716), fording the brook; three farms with a path to every door
(house_paths.py's check); groves, hay, stones and flowering patches in uneven groups. Roads'
lights are kept off the fairground (UNLIT); `light` adds its layer to the glow map (one box
more: 38). The wheel, the rides and the stalls are the game's own (engine/hub/fair/
fair-layout.ts: the same numbers, compared by fair.spec.ts). check_island.py `check`.

### Ixcalune, the lost city (`ixcalune.py`)

The city in the middle of the eastern jungle (the notebook's `ixcalune`), round (19950, 10560).
`build` (SEED + 34000), after every other place: its plaza levelled at 79 px (a rounded square),
the sun disc's clearing at 82 px, the sacred well dug (deep in its middle, its north bank gentle
to drive out), its ways (the paved avenue from the north road, the loop round the pyramid, the
trail east to the river's), the great trees round it, torches, the archaeologists' camp, its
beasts; `light` adds its layer to the glow map (one box more: 41). The pyramid, the disc, the
ruins and the tower are the game's own (engine/hub/ixcalune/ixcalune-layout.ts: the same
numbers, driven by ixcalune.spec.ts). check_island.py `check`.

### The east coast (`east_coast.py`)

Two places laid one after the other, after every other place, each with its own random numbers.

- `cargo` (SEED + 36000): the stranded cargo plane's land, round (25800, 10640) (the notebook's
  `avion-cargo`): the yard levelled at 52 px, the furrow it ploughed and the trees it threw down,
  the wadeable pond under its nose, the level pads of the lost parcels, its two trails. `bare`
  keeps every crown off the nose, the crab's hole and the lying wing's run-up and flight.
- `black` (SEED + 36100): the Black Coast (`cote-noire`), round (26300, 4700): the `blacksand`
  biome (the last of BIOMES) painted along the shore, the beds of the lava veins, the hot pools,
  the level ground of the geysers, the lighthouse and the cabins, its trail, its organs
  (`basaltprop`), its beasts. Scraps of jungle under `SCRAP` points against it turn to sand.
- `cargo-ground.json`, `black-ground.json` (`src/app/engine/hub/eastcoast/`): the heights and
  places read here and by the game: one set of numbers, driven by `east-coast.spec.ts`.
- `cargo_light`, `black_light`: two more lights of the glow map.

The plane, the arches, the lighthouse, the great organ and the geysers are the game's own.
`check_island.py` runs its `check`: the yard, the pads, the pools, the trails dry, clear, gentle.

### Highbough, the village in the trees (`canopy_village.py`)

- SEED + 38000, after everything else, round (13500, 9300) in the central forest (the notebook's
  `village-perche`): the yard levelled at 74 px, the pond under the rope bridge, its brook and a
  second pool, three earth trails (to the mushroom forest's road at both ends of the village, to
  the farms' track in the south; two haystacks there moved off it).
- The undergrowth to 1080 px round it: bouquets (ferns, mushrooms, bushes, stumps, young trees)
  thick or bare after a noise, fallen trunks by the trails, squirrels, owls, frogs. Nothing solid
  grows under the walkways, nothing at all through their low ends.
- `canopy-ground.json` (`src/app/engine/hub/canopy/`): every height and place, read by the game too
  (giant trees, walkways, huts and slide are the game's).
- `light`: one more light of the glow map.

`check_island.py` runs its `check`: the yard, the pools, the trails dry, clear, gentle.

### The World's End Orrery (`north_orrery.py`)

- SEED + 40000, after Highbough, on the bare headland of the north (20250, 1660; the notebook's
  `grand-planetaire`): the terrace levelled at 112 px, the runway's landing below it at 76 px, five
  craters, three earth trails (east to the pirates' cove, south over the pass to the watchtower's
  road, the short way back up from the landing).
- Round it, to 930 px: moor in patches after a noise, bouquets, twisted pines, cairns, dry-stone
  walls, sheep, ibexes, hares and foxes. Nothing solid on the terrace, the trails or the flight.
- `orrery-ground.json` (`src/app/engine/hub/orrery/`): every place, read by the game too (dome,
  planets, ring and runway are the game's). Its trails, craters and parapet are worked out by
  `design/planetaire/chemins.py` on an island WITHOUT the orrery (`ILE=<folder>`).
- `light`: one more light of the glow map.

`check_island.py` runs its `check`: the terrace level, the trails dry, clear, gentle and joined.

### The beavers' great dam (`beaver_dam.py`)

- SEED + 41000, after everything else, round (7300, 7450) in the western forest (the notebook's
  `grand-barrage`): two levels, the pond's bank upstream (88 px) and the yard downstream (74 px),
  the step between them hidden under the dam's body; the pond, the pool under the leaks, the brook
  (its bed falling to 62.8 px), its ford and its mere, all wadeable; the clearing the log flume
  jumps into (66 px); the ground kept under the crest's ramps and the flume.
- Three trails: to the dojo's (5990, 8320), under the dam by the ford, round to the lodge. The
  circuit to the east (Forêt Potage) is left alone: no second way out.
- The wood to 900 px round it: seven cut places (CUTS) of `beaverwood`, the one new prop type
  (variants: 1 a stump cut like a pencil, 2 a pile of logs, 4 sticks, 8 chips), then Highbough's
  bouquets after a noise, reeds, lilies, frogs, squirrels, owls.
- `runs`: the jump's landing and run-out, the crest's two ends: nothing solid grows there
  (`check`).
- `dam-ground.json` (`src/app/engine/hub/dam/`): every height and place, read by the game too.
- `light`: one more light of the glow map.

`check_island.py` runs its `check`: the levels, the waters, the ground under the boards, the jump's
way clear, the trails dry (but the ford), clear, gentle.

### The giant sandcastle's beach (`sand_castle.py`)

- SEED + 42000, after everything else, round (17100, 18830) on the desert's empty south coast (the
  notebook's `chateau-de-sable`): the sand levelled at 10 px under the castle, the shovel and the
  towel, eased out before the sea (`SHORE`: the shore's own slope stays); the rake's furrows (soft
  bumps, one crest every 64 px); three tide pools, wadeable; the ground repainted `beach`.
- Three trails: to the desert's trails in the north-east (18002, 18194) and in the north-west
  (16448, 17728, down the west of the colossus's mesa), and the promenade round the towel. Only what `SMALL` lists is
  ever cleared: a colossus or a ruin in the way stays.
- The beach to 880 px round it: palms in clumps, `beachprop`, the one new prop type (variants: 1 a
  parasol, 2 a surfboard, 4 a shell, 8 a failed castle, 16 driftwood, 32 a starfish), crabs,
  turtles, gulls.
- `runs`: the way in, the jump's flight, landing and run-out: nothing solid, no water (`check`).
- `beach-ground.json` (`src/app/engine/hub/beach/`): every height and place, read by the game too.
- `light`: one more light of the glow map.

`check_island.py` runs its `check`: the castle's foot, the jump's way, the shell and the bar level,
the pools wet, the trails dry, clear, gentle, joined.

### The frogs' great orchestra (`frog_orchestra.py`)

- SEED + 43000, after everything else, round (12750, 14640) in the empty middle of the southern
  swamp (the notebook's `orchestre-grenouilles`): the mud levelled at 20 px, the pit's pool and a
  pond (2 px deep, waded through everywhere). The creek and the lake of the north-east, the deep
  lake of the south-east stay as they are, outside the levelled mud; the tuba sits in a puddle
  that was already there. The fair's landing disc (`prairie_fair.TARGET`, just north-west) and the
  old footbridge on the lake keep their ground; nothing is laid on the disc nor on its way on.
- Three trails: from the end of the northern trail (12630, 14300) to the xylophone, the promenade
  round the pit to the footbridge, and south round the deep lake to the fishing hut's trail
  (13238, 16334).
- Reeds in tufts round the waters, lilies, the public (frogs, ducks, flamingos, turtles),
  will-o'-the-wisps, the swamp in thickets to 760 px. No new prop type.
- `runs`: the run-up, the round of the five drums, the ways out: nothing solid (`check`).
- `frogs-ground.json` (`src/app/engine/hub/frogs/`): every height and place, read by the game too.
- `light`: one more light of the glow map.

`check_island.py` runs its `check`: what stands there level, the drums and pools wet, the drums'
way clear, the trails dry, clear, gentle, joined.

### The jungle's undergrowth (`jungle_floor.py`)

`sow` (SEED + 34500), the last of the props: uneven bouquets over the whole jungle, a slow noise
making them thick or leaving clearings. One new type, `undergrowth` (variants: 1 great leaves,
2 heliconias, 4 a thicket, 8 a mossy rock, the only one stopping the kart), with ferns, bamboo,
trees, logs and flowers. Kept off the roads, the challenges' courses, the circuits, the arenas,
the decks, the doors, the steles, the rare animals' spots, the water, the steep slopes and
PLACES. At most 11 000 of a type on the island. check_island.py `check`.

### The Alley of a Thousand Torii (`torii_coast.py`)

The north-west's coast (x 6 700-10 250, y 1 100-2 700), empty until then (« L'Allée des Mille
Toriis », the notebook's `mille-toriis`). `build` (SEED + 35000), after the fair: `WAY`, a
terrace of its own at the heights written there, from the fox shrine's path (7085, 2668) round the
bay to the fishermen's trail (10196, 2041); `SPUR`, off it to the pagoda's court then along the
brink to the leaps' run-up; `ROUNDS`, the level places; `FORD`, a wadeable loop in the sea under
the great torii; cherry trees, pines, bamboo, stones, flowers and animals in uneven groups.
`light` adds its layer to the glow map (one box more). The torii, the sea stacks, the bridges, the
bells and the lanterns are the game's own (src/app/engine/hub/torii/torii-layout.ts: the same
numbers, compared by torii.spec.ts): move one, move the other. Its cranes are not counted by
bamboo_biome.py (`TORII_LAND`). check_island.py `check`.

### The Azure Dragon's terrace (`dragon_terrace.py`)

The sandstone pillars' boss arena (« Dragon azur », the notebook's « gres » zone): a flat
round of the plateau at (27032, 20536), radius 120 px, north of its road, off the zone's
challenges' lines, chosen by hand.
Small: the fight is up in the sky, on cloud rails (boss/azure-dragon.ts). boss_arenas.py
levels and clears it (`place_dragon_terrace`, once the pillars' land is raised), then
`dress` (SEED + 15000): sandstone stumps, tallest facing the way in, pines, boulders and paper lanterns (`bamboogrove`
POST), open toward the road (`GATE`). check_island.py `check`.

### The Eagle's aerie (`eagle_aerie.py`)

The mountains' boss arena (« L'Aigle des cimes », the notebook's « montagne » zone): a disc
of the peaks at (21360, 3440), radius 240 px, chosen by hand (no road, no trail within 90 px
of its floor). boss_arenas.py levels and clears it (after the other three), then `dress`
(SEED + 16000): boulders, rocks and pines round it, open to the south (`GATE`), where `ramp` lays a gentle
way up from the trail (the peaks' slopes round it are too steep for a kart). island.json's `bosses` gives its floor's height (`floor`): the rocks, the perches and
the nest's spire standing on it are the game's own (src/app/engine/hub/boss/aerie.ts), not
props. check_island.py `check`.

### The Frost Colossus's arena (`frost_arena.py`)

The tundra's boss (« Le Colosse de givre », place « Cirque des Blocs »): a floor of 300 px
at (13 190, 4 800), chosen by hand, no naturally flat disc of that size being free there.

- `build` (export, after every road and before their surfaces, SEED + 17000): the floor
  levelled to 324 px and blended over 130, the taiga repainted in tundra within 470 px,
  the plants removed, the trail from the end of Skjaldvik's to the south gate (the last of
  the roads: no other index moves), then the ring (snowy boulders and stones, blue ice
  spires on the north half only).
- The rocks the Colossus charges into, and its fires, are the game's own
  (src/app/engine/hub/boss/colosse.ts), not in island.json.
- An island exported before this module has no such arena: the boss does not show up on it
  (`hubDebug.boss("colosse")` then makes one round the kart). After the export: the far
  terrain and the painted map again. check_island.py checks the floor and the trail.

### The Harvester's close (`harvest_field.py`)

The countryside's boss arena (« La Moissonneuse », place « Clos des Rocs », the notebook's
« campagne » zone): a meadow of 300 px round (12640, 12120), south of the eastern farms, chosen
by hand (460 px from any road, field, house, water or challenge).

- `build` (SEED + 28000, after every other place and road) levels the floor to its own mean
  and blends it over 120 px, clears the props, lays the trail (`WAY`) from the main road to the
  north gate, between two houses, then dresses the ring: haystacks by groups, heaps of field
  boulders, a few oaks and bushes, open at the gate.
- The rocks she charges into are the game's own (src/app/engine/hub/boss/moissonneuse.ts).
- An island exported before this module has no such arena (`hubDebug.boss("moissonneuse")` then
  makes one round the kart). check_island.py `check`.

### Wukong's bamboo grove (`bamboo_grove.py`)

The second boss's arena (« Wukong », the notebook's « sakura » zone): a round clearing
of flat ground in the sakura hills' west, no biome of its own (design « 12 · Boss
Wukong »).

- `plan` (export, before the late paths, SEED + 9100): the sakura points (every 4
  cells) whose grove fits in the biome (580 px from its edge and the water), 500 to
  1 180 px from a ribbon, 900 px from the sites, 800 px from anything made; the
  north-western third of them (least x + y), one of the 6 flattest drawn (the next if
  its trail fails). Its trail: landmarks_country.trail_to from the nearest road round
  the grove (450 px from the middle) to the gap facing that road, on into the
  clearing; the last of the late paths (evened with the others). `direction`: the
  karts' angle from the gap to the middle.
- boss_arenas.py `place_boss_arenas`: Wukong's arena taken from the plan, its floor
  levelled (as the Serpent's) and cleared, then `dress` (SEED + 9101): the ring's
  plants removed (to R + 430), the wall (3 rows from R + 48, a giant clump every
  ~17 px, its gap at the trail), the forest to R + 520 (a 34 px jittered grid, thinning
  out: 58 % giant clumps, 30 % `bamboo`, the rest ferns), `bamboo` and young shoots at
  the wall's foot, 16 `helmist` sheets (12 in the forest, 4 at the floor's edge), the
  ruined shrine at the back facing the way in (scale 120, two `dojowall` 2 lanterns,
  rubble and shoots), 7 perches (38–80 % of the radius, 100 px apart, off the kart's
  start and the shrine; scale 85–125). island.json's boss: `perches` [{x, y, h}] (h:
  the cut top over the floor, 32 model units × 1.5 × scale) and `temple` {x, y,
  direction}.
- `decal` (export, SEED + 9102): its ground, a `bare` decal (4 px a texel, 1 792 px):
  moss on the floor, a dark forest floor, earth and dead leaves, the trail painted in
  the trails' colour, fading out at the forest's edge.
- `bamboogrove` (hub-props.ts BAMBOO_GROVE, one mesh per variant, SWAY for the giant
  clumps only): 1 a giant clump (4 canes, ~75 px, 185 triangles, 45 afar), 2 a perch
  (its cut top, a sacred rope, 2 young canes), 4 the ruined shrine, 8 rubble, 16
  shoots (no solid), 32 a garland of paper lanterns (a cord 24 model units long tied
  21 high at its ends, sagging 5, four red and orange lanterns hung from it,
  `bright`; ~490 triangles, ~70 afar; no solid), 64 a lantern post (a bamboo pole 12
  high on a stone, its arm 3.4 toward +y, a lantern hung from it; solid 0.6). A
  lantern: an oval paper ribbed in two tones (8 sides), dark bands top and bottom, a
  string and a gold tassel, ~3.6 wide and ~7 high (~5 × 10 px: readable from the
  kart's camera; ~105 triangles, a glowing box afar). The shrine has two lanterns
  under its eaves. Solids: island.ts SOLID_VARIANTS. At night each lantern gets a
  soft warm halo (hub-lampion-halos.ts: one additive point each, all in one draw,
  within the profile's `propRange`, off by day; its places from the props loaded
  round the camera and hub-props.ts `groveLampionSpots`).
- `lanterns` (boss_arenas.py, after `dress`, SEED + 9103: nothing else moves): a
  garland from clump to clump of the wall's first row (R + 48) all round the
  clearing, each between two clumps 28–46 px apart (its scale stretched to the
  distance, its x along them), none across the trail's gap; a post every ~70 px
  (jittered) along the trail, sides in turn, 6 px beyond its edge, from 40 px off the
  road to the clearing's edge (its arm over the trail); two posts before the shrine.
- `light` (export, after the arenas: a box of its own on the glow map, the map made
  again): a warm splash per garland (0.35, 2.4 cells), post (0.45, 2.0) and the
  shrine (0.9, 3.2), the shrine's stone lanterns, and a soft warm fill over the
  clearing (0.65, spread 0.7 × R): its moss floor reads at night, Wukong's ground
  warnings (unlit colours) stay clear on it. The 3D karts and Wukong (toon materials)
  get a warm ambient there at night (hub-kart3d.ts `setLanternGlows`, from
  island.json's Wukong arena: its radius + 220 px; no three.js light added).
- `check` (check_island.py, « bamboo grove »): the arena listed, its floor flat and
  dry, 6–8 perches each with its prop at its listed height and off the kart's start,
  the shrine on the floor, nothing else standing there, at least 200 clumps in the
  wall, a trail from beyond the forest into the floor.

Today: the clearing at (3 344, 5 328), radius 280, way in 259° (from the east), the
shrine at (3 104, 5 281); 856 giant clumps (387 in the wall), 249 `bamboo`, 91 ferns,
37 shoots, 16 mist sheets; its trail from the main road at (4 533, 5 237); 56
garlands (224 lanterns), 14 posts along the trail, 2 before the shrine. ~500 000
triangles and 109 draw calls in view by the shrine (PC profile; the lanterns two
meshes of their own).

### The bamboo grove's biome (`bamboo_biome.py`)

Step 4 of the graphics roadmap (the new biomes, each a whole zone): Wukong's bamboo
forest becomes a biome of its own, `bamboo` (« Bambouseraie »), the LAST of `BIOMES`
(the others keep their index; 21 biomes, the phones' limit ~30). No seed: a part of the
sakura hills repainted round his clearing after everything else (the export, after the
hint steles, the last of the props): the island keeps its size, its roads, its places,
and every other prop stays where it was (checked: an export before and after differs
only inside the zone's box: its biome bytes, its props, the 141 height points of its
discoveries' platforms; island.json's biome list, the maps).

- `zone` (SEED + 9200): the sakura cells within a wobbly disc round the clearing
  (ZONE_RADIUS 1 500 px, harmonics 2 to 6 of ZONE_WOBBLE, a slow grain), stopped by the
  roads (the main road east of the clearing), SITE_AWAY from the sites and SQUARE_AWAY
  from the circuits' squares; the piece holding the clearing, its holes filled, its
  edges smoothed (SMOOTH cells).
- `paint`: those cells get `bamboo` (fin["biome"]: the maps; the exported biomes: the
  regions). The engine's: hub-ground.ts LOOKS (a dark fresh forest floor, jade, straw
  specks of fallen leaves), hub-style.ts STYLE_PALETTES (drawn style), hub-grass.ts (a
  low sparse grass, a clump in six yellowed), ambience.ts (the forest's loop, the
  crickets at night), hub-weather-catalog.ts (misty mornings, drizzle, fireflies).
- `dress` (SEED + 9201, drawn by place: local_random.py): the cherry trees, flowers,
  bushes and grass props removed (kept at its edge, mixing over EDGE_MIX px); a bamboo
  forest on a jittered grid (PLANT_STEP px) beyond the clearing's own forest
  (GROVE_FOREST px): giant clumps (`bamboogrove` 1), `bamboo`, ferns, mossy rocks
  (`rock` hue 7, PROP_TINTS), denser away from the edge (FILL, DEPTH), glades where a
  slow noise falls under CLEARING; off the roads and trails (ROAD_CLEAR), the water,
  anything built (BUILT_CLEAR).
- `places`: the zone's discoveries (carnet-catalog.ts, region « bambou »), at fixed
  points, each on a platform levelled into the slope (never the water, a road, a
  circuit), its plants cleared: « Fontaine des Moines » (3 950, 6 300: highsite's
  fountain, a bamboo fence, stone lanterns, lantern posts), « Oratoire du Roi singe »
  (4 100, 4 480, on the north knoll: highsite's shrine, stone lanterns, a cairn,
  rubble), « Allée des Lanternes » (ALLEY, (2 660, 6 140) to (2 950, 6 300): a stone
  lantern pair every ALLEY_STEP px, fences, a torii at each end). With the clearing
  (« Clairière des bambous », its id `bambouseraie` kept), the zone's 4 places; its
  challenges (challenge-catalog.ts) start from the three new ones (the clearing kept
  as the sakura time trial's start: those challenges unchanged).
- `fauna` (SEED + 9204): red pandas (`redpanda`, PANDAS: in the undergrowth) and
  cranes (`crane`, three each, CRANES: in the glades), hub-wildlife.ts: the red panda
  trots with the fox's motion, the cranes peck with the flamingos' (the same motion
  text: no shader nor pipeline of their own).
- place_names.py: `bamboo` draws from the sakura's roots (BIOME_GROUP); the sakura
  hills' area counted with the bamboo cells for its place (AREA_WITH): its id, its
  name, its order unchanged (src/data/lieux.json names the areas by id). The HUD reads
  « Bambouseraie » (its biome's name) on the bamboo cells.
- `check` (check_island.py, « bamboo biome »): one piece of at least ZONE_MIN cells
  round the clearing, no cherry tree in its core (CORE px), its discoveries' pieces,
  the alley's lanterns, its animals in the biome, off the roads and the water.

Today: 20 104 cells, x 2 080–4 672, y 3 840–6 848; 345 sakura plants removed; 359
giant clumps, 529 `bamboo`, 497 ferns, 58 mossy rocks planted; 41 pieces for the
discoveries; 8 red pandas, 6 groups of cranes.

### The tundra's biome (`tundra_biome.py`)

Step 4 of the graphics roadmap, the second new biome: `tundra` (« Toundra »), the LAST
of `BIOMES` (the others keep their index; 22 biomes, the phones' limit ~30). Where a
tundra grows: between the forest and the snows, so on the north-east massif's natural
band, the upper edge of the taiga and the rock under the snowfields, above the
mushroom forest's lake (CENTER (14 150, 4 230), a wobbly ellipse of RADII (1 650, 720)).
No seed: painted after everything else like the bamboo grove; the island keeps its
size, roads and places, every other prop where it was (checked: an export before and
after differs only inside the zone's box: its biome bytes, 1 218 props, the 234 height
points of its discoveries' platforms; island.json's biome and prop type lists, the maps).

- `zone` (SEED + 9300): the taiga and rock cells within the ellipse (harmonics of a
  wobble), SITE_AWAY from the sites (Skjaldvik's village kept taiga, EXTRA_SITES), the
  circuits' squares avoided, its streams kept inside; the largest piece, its holes
  filled, its edges smoothed.
- `paint`: those cells get `tundra`. The engine's: hub-ground.ts LOOKS (ochre and olive
  lichens, snow patches as specks, grey stones), hub-style.ts STYLE_PALETTES (muted:
  no lime nor orange push), hub-grass.ts (short, patchy, olive to straw, a few white
  tufts), ambience.ts (the wind by day, nothing at night), hub-weather-catalog.ts
  (« Vent de toundra »: wind, fine snow, clear sky; frost and aurora nights common).
- `dress` (SEED + 9301, drawn by place): the taiga's plants and perched owls removed in
  the core; at its edge (EDGE_MIX px) the trees thinned and shrunk (the treeline). On a
  jittered grid (PLANT_STEP px): `tundraprop` (hub-props.ts TUNDRA_PROP, one model a
  variant, SPLIT_VARIANTS, far models): dwarf birches (1, rusty and orange crowns on
  twisted stems), lichen cushions (2), caribou antlers (4), the warden's lavvu (8, a
  canvas tent on six poles, solid), cotton grass (16); grey rocks, pebbles, snowy
  boulders and bones (existing props); cairns (`alpinesite` 512) on knolls.
- `places` (carnet region « toundra »): « Camp du Gardien » (13 080, 4 340: the lavvu, a
  campfire, hides, a woodpile, barrels, antlers), « Cercle des Aurores » (14 420, 4 250:
  eight runestones round a cairn, the north one's runes glowing, `nordprop` 1),
  « Combe des Bois de renne » (15 400, 4 370: antlers, bones, a cairn), each on a
  platform levelled into the slope, its plants cleared. Challenges: a time trial
  (camp → combe), a drift (cercle) and a jump (combe), challenge-catalog.ts. No boss
  (boss.service.ts: a zone without one wakes none; its save unchanged).
- `fauna` (SEED + 9304): musk oxen (`muskox`, pairs, MUSKOXEN) with the yaks' motion,
  ptarmigans (`ptarmigan`, three each, PTARMIGANS) with the pigeons' (the same motion
  text: no shader nor pipeline of their own; legs inside the body).
- The northern lights: hub-sky.ts' aurora (already compiled at the load) shown on clear
  nights over the tundra (hub-weather.ts BIOME_CLEAR_AURORA: its share fading with the
  clouds and the snow) and drawn higher and wider over the kart when in the biome
  (`auroraOverhead`): no new material, no new pipeline.
- place_names.py: `tundra` draws from the north's roots; the taiga's area counted with
  the tundra cells (AREA_WITH).
- `check` (check_island.py, « tundra biome »): one piece of at least ZONE_MIN cells, no
  tree in its core, its discoveries, its animals in the biome.

Today: 11 809 cells, x 12 640–15 808, y 3 472–4 960; 92 taiga plants removed, 59 edge
trees shrunk; 701 dwarf birches, 61 lichens, 152 cotton grass, 36 rocks, 41 pebbles, 8
snowy boulders, 4 bones, 4 antlers, 2 cairns; 22 pieces for the discoveries; 5 pairs of
musk oxen, 9 flocks of ptarmigans.

### The basalt coast's biome (`basalt_biome.py`)

Step 4 of the graphics roadmap, the third new biome: `basalt` (« Côte de basalte »), the
LAST of `BIOMES` (23 biomes). Where: the jungle's east coast under the volcano (its old
lava flows cooled into columns), between Roc-Vigie's fishing village (27 107, 7 009)
and Écumevent's lighthouse (27 976, 14 504): a shore with no road, place, circuit nor
river (the nearest one meets the sea at y 13 300), only jungle and a strip of sand; not
the lighthouse's beach nor Neon Harbour. A wobbly ellipse (CENTER (27 500, 10 100),
RADII (1 500, 2 250)) cut to the land within INLAND (760 ± 160) px of the sea. No seed:
painted after everything else like the tundra; the island keeps its size, roads and
places, every other prop where it was (checked: an export before and after differs
only inside the zone's box: its heights and biome bytes, its props; island.json's biome
and prop type lists; the water flags, the shore map and the shallows unchanged).

- `zone` (SEED + 9400): the jungle and beach cells as above, SITE_AWAY from the sites
  and EXTRA_SITES, the circuits' squares avoided; the largest piece, its edges smoothed
  (the sea counted in, so its shore stays in the zone).
- `paint`: `basalt`. The engine's: hub-ground.ts LOOKS (grey-green salt heath, dark rock
  patches, orange lichen specks, black rock on the cliffs, a crust cracked in
  polygons), hub-style.ts STYLE_PALETTES, hub-grass.ts (short, grey-green, pink sea
  thrift), ambience.ts (the waves), hub-weather-catalog.ts (« Embruns »: strong wind and
  salt drizzle, « Grain »: a squall without lightning; sea mist common).
- `cliffs` (SEED + 9401): the zone's land raised into a plateau rising gently toward
  the sea, CLIFF (78–124) px high at its rim (a slow noise), dropping straight into the
  water; faded into the land around over FADE (360) px (one drives up onto it from the
  jungle and the beaches next to it). Only the zone's land cells move. At the Giant's
  Steps (CAUSEWAY, 380 px wide, 500 px deep) the cliff opens into steps down to the
  water, STEP_W (80) px long, STEP_H (21) px high: the kart takes off from each one.
- `dress` (SEED + 9402, by place): the jungle's plants removed in the core (the palms
  everywhere), thinned and shrunk at its edge (EDGE_MIX px); the jungle's and the
  beach's animals gone. On a jittered grid (PLANT_STEP px): `basaltprop` (hub-props.ts
  BASALT_PROP, one mesh a variant, SPLIT_VARIANTS, far models): organ pipes (1, twelve
  hexagonal columns in a honeycomb), column stumps (2), causeway paving (4, flush with
  the ground), sea thrift (8), lichen boulders (16), drying nets (32); the rim (RIM px of
  the sea) and outcrops (a slow noise) in organs and stumps; black pebbles (`pebbles` 2),
  rocks; gulls (`birds`) over the cliffs.
- `places` (SEED + 9403, carnet region « basalte »): « Cabane du Guetteur » (27 560,
  8 330: a fishing hut, drying nets, crates, barrels, a cairn), « Lande des Macareux »
  (27 460, 9 840: an open heath, its drift), « Marches du Géant » (27 420, 11 330: the
  steps paved with columns, columns rising out of the sea, organs on both sides, foam at
  their foot, a wreck offshore). Challenges: a time trial (cabane → marches), a drift
  (lande), a jump (marches). No boss.
- `fauna` (SEED + 9404): puffins (`puffin`, three each, PUFFINS) at the cliffs' rim with
  the pigeons' motion, seals (`seal`, SEALS) on the low ground with the turtles' (the
  same motion texts: no shader nor pipeline of their own).
- place_names.py: `basalt` draws from the coast's roots; the jungle's area counted with
  the basalt cells (AREA_WITH). check_island.py's WET_VARIANTS: the columns in the sea.
- `check` (check_island.py, « basalt biome »): one piece of at least ZONE_MIN cells, no
  road in it, its rim at least RIM_MIN px over the sea on RIM_SHARE of it (away from
  the steps and the faded ends), no tree in its core, its discoveries, its animals.

Today: 13 419 cells, x 26 752–28 096, y 7 760–12 528; cliffs raised 60 px on average,
up to 124; 116 organ groups, 172 stumps, 387 thrift, 152 lichen boulders, 145 pebbles,
35 rocks, 3 gulls; the steps' 276 pavings, 28 columns in the sea, 33 organs on their
sides, 7 foams, a wreck; 6 flocks of puffins, 5 seals.

### The sandstone pillars' biome (`sandstone_biome.py`)

Step 4 of the graphics roadmap, the fourth and last new biome: `sandstone` (« Piliers de
grès », Zhangjiajie-like), the LAST of `BIOMES` (24 biomes), on NEW land: the island
grown south by a row of regions (`grow_south`, 1792 × 1408 cells), the land raised in
the south-east's sea (WINDOW, cells j 1090–1396, i 1415–1780: a COAST polygon), tied to
the desert by a sand isthmus south of Station orbitale. Built last of everything in
`export` (`build`, its own random numbers by place, SEED + 9500): every other prop and
height stays where it was; only the regions the join touches change (r11-7, r12-7:
the road's first stretch; r11-8, r12-8, r11-9, r12-9, r13-9: the isthmus, the road,
the new land; r11-10, r12-10, r13-10: the new row). Its ground green (the biome's
colour), its rock ochre (hub-ground.ts LOOKS.sandstone `rock`, strata on the steep
facets).

- `raise_land`: plateaus TOP (224 ± TOP_WOBBLE) px high, cliffs (CLIFFS) over the sea
  but a beach where the isthmus lands (RAMP); two GORGES cut in them (« Gorge des Mille
  Piliers » from the north-east to its mouth in the south, its west arm), walls of one
  step each (WALL_STEP) with grassy ledges (LEDGE_AT, LEDGE_WIDE: the gorals'), their
  rivers (RIVERS) at the floor joined to the sea; four BUTTES (the rope bridges'
  pillars), the CLEFT (« Faille du Tigre », CLEFT_DEEP px, its way out at both ends),
  three FALLS (streams from a spring pond on the plateau to a straight wall: the
  « Cascade du Dragon », the west and south falls), the RAMP_WAY trench from the gorge
  floor up to the south plateau. Sea notches filled, lone spikes evened (gorge.py
  `despike`).
- `lay_ways`: the road from the desert's road (ROAD_FROM) across the isthmus to the
  belvedere, round the « Ruines de Kef-Ambar » (only grass, flowers, ferns, bushes and
  mist taken away under it on the old land: 3 pebbles and a cactus went); TRAILS to the
  source, the west bridges and the corniche.
- `dress`: `sandstoneprop` (hub-props.ts SANDSTONE_PROP, one mesh a variant,
  SPLIT_VARIANTS, far models; LANDMARK_VARIANTS: needles, towers, arches, claws drawn
  afar): needles (1), towers (2), stumps (4), the arch over the gorge's mouth (8: its two
  feet in its middle's region, island.ts SOLID_VARIANTS), claws (16), pines on the tops
  (32), boulders (64), fences (128); grass, flowers, ferns, bushes. The gorges' mist is
  the weather's (« Brume des gorges »), not props.
- `falls`: waterfalls.py `lay_fall` (plungefalls of 101, 122 and 148 px, their mist).
- `places` (carnet region « gres »): « Belvédère des Mille Piliers » (25 472, 19 904),
  « Corniche des Singes d'or » (27 232, 20 736), « Faille du Tigre » (23 900, 19 700),
  « Cascade du Dragon » (27 440, 19 700). Challenges (challenge-catalog.ts, from the
  places): a time trial (belvédère → cascade), a drift (corniche), a jump (faille). No
  boss yet. place_names.py: the area « Piliers de Roche-Lanterne » (area-12, LATE_BIOMES:
  last of its kind, the others keep their ids), the `gres` roots (LATE_ROOTS).
- `fauna`: golden snub-nosed monkeys (`goldmonkey`, a pair, the yaks' motion) on the
  rims and the butte tops, gorals (`goral`, the ibexes' motion) on the ledges, an eagle.
- DECKS: six `suspended` rope bridges (decks.py), their ends on flat landings
  (`landings`: the ground under the deck lower than it), grades ≤ 11.2 %.
- `unpit`: the window's points a kart could neither leave nor fall from (gorge.py
  `trapped`) raised to their lowest neighbour.
- `check` (check_island.py, « sandstone biome »): one piece of at least ZONE_MIN cells,
  gorges at least GORGE_MIN px deep, its high falls, its places and animals on its dry
  land, no trapped point.

Today: 42 585 cells; gorges 169 px deep (plateaus 231, floor 62); 82 needles, 20
towers, 44 stumps, an arch, 4 claws, 486 pines, 157 boulders; 13 golden monkeys, 9
gorals; 6 rope bridges.

### The prelude's island (`prelude_island.py`)

Where the game begins (2026-12-22, step 4 of zones/challenges/progression): a small
island of its own in the sea the second row of regions opened south of the swamp
(EXTRA_ROWS), a basin ringed by sheer `sandstone` cliffs (no new biome), its lessons,
its guardian's arena before the tunnel's door. Built last of all by the export, its
random numbers by place (SEED + 9600): nothing else moves but the swamp's coast under
the Belvedere's mound and its road (regions r4-9, r5-8, r5-9, r6-9; the island itself
r4-10, r5-10, r6-10, r4-11, r5-11).

- `raise_island`: the land (a noisy ellipse, COAST, with a promontory, BULGE, over the
  tunnel's descent), the basin's floor at FLOOR_H px (flat under the lessons and the
  arenas), its walls straight up to RIM px (over 70°: walls for the kart, inside and
  out), a pond fed by a high fall from a stream cut in the rim.
- `lay_tunnel`: `open` galleries with a `roof` (hub-tunnels.ts galleryGround) end to
  end along x = TUNNEL_X (13 today), made of whole SECTION px sections (41 today, the
  model's at scale 100: one profile from end to end, laid end to end without overlap
  nor gap — 2026-12-22, the player saw through the shrunk sections of the old rounded
  curves), each on a whole per cent grade (exact in slope_hue: the sheared sections'
  cuts meet to the pixel), the slopes eased section by section (EASE: 6, 12 % …): a
  level stub at the basin's door (`lock: "prelude"`; the engine's bars stop the kart
  themselves, prelude-gate.ts; the door brought north to a whole number of sections
  from EXIT_Y, the rim notched in front of it, its sides sheer), down 15 % under the
  rim, level under the sea (−59 px), up 21 % under the mound (RISE_EARLY section
  before the coast, within RISE_SLACK px of RISE_GRADE's floor) to EXIT_Y, one level
  section at the exit — high on the mound (69 px today); a `tunnel` portal at each
  end, A_TUNNEL / A_PORTAL bits; the ground over the tube COVER px at least, its sides
  on the mound's side RIDGE_SIDE px a px. `sea_passage`: island.json `seaPassages`
  (a box per section and the height under which the camera is in the tube, one in
  front of each portal): the camera in one, the sea (its waves, its plane) not drawn
  over the whole tunnel (hub-water.ts HubWater.follow; its level cut the tube where
  it goes under it: a white sheet across).
- `raise_mound`: the Belvedere's mound on the swamp's coast (swamp ground, its area
  where it was), the ledge before the exit (TERRACE_LEN x TERRACE_HALF at the exit's
  floor, a sheer drop on its north edge, fenced), the road leaving it by its east edge
  (ROAD_BENDS) down to the swamp's road on an embankment (`_embank`, DESCENT_GRADE
  12 %, the ponds under it filled), a trail to the top. The Toxic lab (LAB_BOX, its
  pit and hall, a margin) is never touched: its heights put back at the end.
- `dress`: needles, pines and boulders of `sandstoneprop` on the rim and in the
  basin (none on the lessons), grass; the mentor (`villager`, npcs.py VILLAGERS).
- `hamlet` (2026-12-22): « Le Bout-du-Tunnel », a hamlet at the ledge's foot on the
  swamp's flat east of the road down (HAMLET_SQUARE (12 045, 18 385), r5-8 and r5-9
  only, x < 12 288): a well on its square, a lane (`trail`, HAMLET_LANE) from the road,
  five of the start village's houses (HAMLET_HOUSES: `house`, `house2`, `cottage` at
  132-140 %, the same models and far models) facing the well, the ground flattened
  under them, each a fenced or hedged garden behind it (croprows, tomato stakes, a
  scarecrow, a fruit tree, a bench, swing or clothesline: `gardenprop`, `potager`), a
  `lamppost` on the square, a signpost at the lane's corner (`signpost` 1 and an arrow
  to the village, 12 km by the road: HAMLET_VILLAGE_KM); the swamp's plants under it
  removed. place_names.py names it (HAMLET_NAME, `hamlet`, last of the hamlets: the
  other places keep their names and ids); its folk are the engine's
  (src/app/engine/hub/village/hamlet-folk.ts), the ledge's shot ends on it.
- `lessons` / `write_courses`: the lessons' courses (a loop of drift gates, a ramp
  and its targets) and the prelude's places for the engine,
  src/app/engine/hub/prelude/prelude-courses.data.ts; island.json `prelude` (box,
  spawn, mentor, range, guardian, gate, exit, belvedere), the range and the guardian
  in `bosses` (zone `prelude`), the mentor in `npcs`.
- `check` (check_island.py, « prelude island »): one piece, the basin walled (no slope
  under 68° from its floor to its rim), its arenas flat, the tunnel covered everywhere
  (94 points under the sea), its two portals, its mentor.

Today: 30 908 cells; floor 16 px, rim ~235 px; tunnel 1 984 px from (11 600, 20 674) to
(11 600, 18 690), 21 galleries, 50 sections, its exit at 69 px on the Belvedere's
ledge; 1 226 props (463 pines); a 207 px fall; the hamlet: 5 houses, 5 gardens, 91
props. The engine plays a short shot from the ledge when the kart reaches it
(hub.service.ts playPanorama, ~5 s, no flight over the island): north toward the
village, the marsh, then down on the hamlet.

### The hint steles (`hint_steles.py`)

A carved stone by a road telling, in a short poem, where and when a rare animal shows
itself (design « 11 · Faune rare, stèles, PNJ », frame « 2 · Stèle d'indice »). One
for now: the white fox's (`renard-blanc`), in the Collines sakura, far from its shrine
(highlands_west.py's « Sanctuaire du Renard blanc », hw-sanctuaire, (6 950, 2 500)).

- `hintstele` (one prop each, scale 100, hub-props.ts `hintStele`, `HINT_STELE`): a grey
  slab on its plinth, its top rounded, a fox's glyph glowing azure on both faces (bright
  triangles), three engraved lines, moss and stones at its foot; ~21 px high, 176
  triangles; its far model (FAR_MODELS, beyond 420 px) its plinth, slab and glyph, 34.
  It stops the kart (island.ts SOLID_PROPS, its plinth's box). Compiled at the load with
  the other props (a mesh per type).
- `place_hint_steles` (export, last of the props after the bosses' arenas, SEED +
  8600): the island's roads (not the trails nor the circuits) sampled every 24 px, a spot
  58 px off the centreline on either side, 1 500 to 3 000 px from the site, its biome all
  round (48 px), off every ribbon (20 px from its edge), the water, the lava and the
  bridges, on flat ground (3 px of spread within 28 px, the road beside it within 5 px:
  seen from it), 450 px from the sites (island.json's, the places' too), 36 px from
  every prop not a plant nor a creature; sorted by flatness and distance to 2 250 px,
  one of the 6 best (120 px apart) drawn. Turned to face its road; the plants within 22
  px removed. island.json's `hintSteles`: `[{id, species, x, y, direction}]`.
- The engine (carnet/hint-steles.ts): the card opens by itself within 80 px, closes
  beyond 110 px (in a fade), not in a race nor during a challenge; its first reading
  writes the hint into the notebook's save (`hints`, CarnetService.readHint) and tells
  « Indice trouvé · Renard blanc » in the pile. `hubDebug.stele()`: the kart on the
  road in front of it.
- `check` (check_island.py, « hint_steles »): each one listed and placed, in its biome,
  off the roads, the water and the lava, on flat ground, at its distance from its site.

Today: the white fox's stele at (5 014, 4 483), 2 771 px south-west of the shrine, by
the main road climbing from the Dojo Sakura toward the north-east, ~120 px south-west
of the junction of the trail going north to the coast.

### The woods' variety (`woodland.py`)

The generic woods (meadow, forest, taiga, the low mountain's pines) repeated a few
models. The export calls `dress_woodland` after the ninja village (SEED + 2030): a
small share of their trees (oak, birch, pine; none with a 6th number) is replaced in
place by `woodland` (PARTS bits; SOLID_VARIANTS):

- 1 a clump of three silver birches; 2 an autumn broadleaf; 4 a dead tree; 8 a mossy
  fallen trunk along x ([14, 3]); 16 a mossy stump.
- Birches and autumn trees come in groves: the island cut in GROVE (1100 px) squares,
  each drawn a theme (birch, autumn or none); elsewhere a few dead trees, fallen trunks
  or stumps.
- A fallen trunk only where it lies flat (FALLEN_SLOPE), clear of water, roads
  (ROAD_CLEAR), trails (TRAIL_CLEAR) and other props (FALLEN_CLEAR); else a stump.
- No variant within BUILDING_KEEP of a made thing, DRESSED_KEEP of the dressed sites,
  SITE_KEEP of the others; other biomes untouched.
- Sizes: SAPLINGS become small (55..78 %), GIANTS big (135..165 %, far from roads and
  buildings).

The variants sway in the wind (SWAY, `partSwayMaterial`). Nothing is added or moved.
Each tree's numbers are drawn by its place (`local_random.py`).

Today: 873 `woodland` (forest 162 autumn, 62 birch clumps, 69 dead, 51 fallen, 72
stumps; meadow 43, 35, 13, 3, 26; taiga 152 birch clumps, 61 dead, 38 fallen, 77
stumps; rock 10 dead, 2 fallen, 7 stumps); 168 saplings, 134 giants.

### The countryside's landmarks (`landmarks_country.py`)

The export calls `place_country_landmarks` after the woods' variety (SEED + 2033):
only the plants under the new props are removed.

- Water mills (`watermill`, MILLS = 3 at most, MILL_APART apart): stone and
  half-timbered, a millrace with its water and sluice in front (+y, toward the river);
  its paddle wheel turns (SPINNING, `current`: one slow turn in CURRENT_TURN = 8 s on
  HUB_TIME, uniform `uSpinCurrent`). On dry land MILL_RIVER cells from a river, WAY px
  from a road or trail with the river not between them (RIVER_WAY), on flat ground
  (MILL_FLAT), levelled over MILL_LEVEL, eased over MILL_EASE. Solid: `WATERMILL_WALLS`.
- A ruined castle (`castle`, PARTS, SOLID_VARIANTS): 1 its curtain wall with four round
  towers and a breach 16 wide (`CASTLE_WALLS`: the kart drives into the courtyard); 2
  its keep (~44 high); 4 fallen blocks. Its courtyard (variant 1, a floor) is paved in
  the model (`courtyardPaving`, CASTLE_GROUND, a fixed hash). On the best clear hilltop
  (HILL, RISE above LOW, below TOO_HIGH, a road within CASTLE_ROAD_FAR), at
  CASTLE_SCALE, its breach toward the nearest road; the hilltop levelled into a plateau
  (PLATEAU, PLATEAU_EASE). A landmark. Two torches flank the breach (BREACH_TORCHES).
- The castle's trail (`trail_to`, shared with the sakura temple): trails.py's search
  (MAX_GRADE) from the breach to the nearest road, ending just inside (BREACH_IN);
  appended to the trails.

Today: mills at (12 128, 7 392), (11 136, 9 888), (10 032, 11 824) along the Grand
fleuve; the castle at (11 840, 5 984) (rise 58 px), its trail 387 px.

### The hills' landmarks (`landmarks_hills.py`)

The export calls `place_hill_landmarks` after the dressed sites (Visite Urbaine),
before the tunnel (SEED + 2052): only the plants under the new props and along the new
trail are removed.

- Stone watchtowers (`castle` variant 8, `stoneLookout`), TOWERS = 3 at most,
  TOWER_APART apart and from the castle: a tapering round shaft (~50 high), a lit slit
  over its door, a signal fire on top (glowing at night). Solid radius 8.6. On crests
  of meadow, forest, taiga and rock (CREST, RISE above LOW, below TOO_HIGH, a road
  within TOWER_ROAD_FAR), highest rise first; levelled (TOWER_EASE), plants cleared
  (TOWER_CLEAR).
- A sakura temple in the sakura biome, TEMPLE_SITE px from Dojo Sakura and Dédale
  Ninja, on a flat high point (TEMPLE_FLAT) with a road within TEMPLE_ROAD px: a mound
  (TOP, BUTTE, RUN), a small shrine (`dojohall` 2 at 45 %), a torii (`dojohall` 32),
  four stone lanterns (`dojowall` 2), a flight of steps (`dojowall` 8, `templeSteps`,
  STEPS_SCALE) on a ramp of the same slope (`_ramp`): the kart climbs them. SAKURAS
  cherry trees round it.
- The temple's trail (`landmarks_country.trail_to`), appended to the trails.

At night (`hill_lights`, right after): each tower's fire (FIRE_TINT, FIRE_POWER 0.7,
FIRE_SPREAD 3.2 cells) and the temple's lanterns (TEMPLE_LANTERNS, LANTERN_TINT,
LANTERN_POWER 0.45, LANTERN_SPREAD 1.4) each a box of their own (LIGHT_PAD): four
lights on the glow map.

Today: watchtowers at (18 192, 7 296) rot 326 (rise 124 px), (7 200, 14 144) rot 280
(50 px), (8 464, 8 464) rot 284 (41 px); the temple at (6 304, 8 304) rot 96, 10 cherry
trees, its trail 1 235 px.

## Circuits laid into the island

### How a circuit is laid (`circuits.py`)

`stamp_circuits` stamps each circuit of `CIRCUITS` into the grid after `finalize`,
before the props (the LATE_CIRCUITS after them, see below). From its map: its relief
(the heightmap relative to grey 128, set on the median island height round its square,
the `base`), its road (the grounds' white), its water and lava (the map's
`water.colors`: blue water, warm lava; filled in within 8 cells of the square's
sides), its biome, its props (models and sprites as hub prop types at their circuit
size: scale / 1.5) and its centreline as a closed road (`roadHalves`: its half width).
The island's ground is eased into the square over BLEND (20 cells by default); the
island's props stay out of the square. A circuit is turned `turns` quarter turns
clockwise, its top-left corner at (x0, y0) px; its site is moved to its start, its
former point kept in `FORMER_SITES` (its plateau, road cone, clearances and dressing
stay there: no other road, trail or region moves) and, when its dressing still needs
it, `KEPT_PLACES` / `kept_places()`. Each spur road is appended last in ROADS (the
other roads' meander seeds don't move) and starts more than 12 cells from the start
(no plateau cone).

Options per circuit (its CIRCUITS entry): `arena` (no track of its own: the island's
road flags kept in its square), `rim` / `apron` (a round mound eased over `apron` px
beyond the rim's crest instead of the square blend), `built` (made by
tools/build_circuits.py from tools/circuit_specs.py: its centreline the spec's segments,
`_centerline`, or its own script's `centerline()` when the spec has none (Circuit
Tina's, tools/tina_map.py); no heightmap means flat at the ring's median; no light
baked in),
`tilt` (laid on the least-squares plane of the ground round it), `lake` / `pools` /
`sea` (its void or water handled as water), `deck` (a bridge deck over its water),
`roof` (a deck raised on a building), `sprites`
(its sprite types as hub props, at a share of their size), `buildings` (its map's
boxes as a hub type; `skip_facades`: the boxes of these facades left out), `headings`, `boxes`, `spill` (its biome spilt round the square,
a noisy edge), `swept` (no weather cover on its decal: `hubSwept` in hub-light.ts),
`bare` (no wild grass on its decal), `unlit` (a hand-drawn map, no light to divide
out), `fit` / `floor` / `smooth` / `torrent` / `despike` / `cut` / `road_red` /
`models` / `marks` / `run` (Frost Peak's: see below), `module` / `castle` /
`link` / `edge_fill` (Dédale Ninja's: see below). Each square and its ring are
also kept in `fin["ring"]`: no half tunnel is cut there. A module may give `build()` and `baked_light(t)` (the light divided out of its
map).

Its ground: `decal_image` returns its image (the map turned, its baked light divided
out, the props' blob shadows kept, water and lava transparent), packed into the decals'
atlas by `export`, and its `island.json` `decals` entry ({x, y, size, fade} px, its
`page` and `rect`). `hub-decals.ts` paints it over the ground, the road ribbons and the
far island in its square, fading over `fade` px. A track's decal (not an arena's) is
transparent over the island's roads crossing its square (their half 26, fading over
DECAL_ROAD_FADE 4 px); the circuit's props within ISLAND_ROAD_CLEAR (36 px) of those
roads are dropped (`_on_island_road`).

Its starting grid (`start_grid`, `grid_marks`; not an arena's: its karts start on its
spawns): its race's 8 places (race.service.ts getGrid: two columns 44 px apart, rows
GRID_ROW_SPACING 20 px, the second column GRID_COLUMN_OFFSET 10 px behind, the pole on
the left) painted white on its decal before it is turned: each place a box open behind
(GRID_BOX: 22 px across, its bar 10 px ahead of the kart), its number (1 to 8, a 3 x 5
font, GRID_DOT 2 px) upright for its driver. The checkered line is its map's own.
`check_island.py` (`check_grids`): every circuit's places on its road, painted on its
decal in the atlas. Today 9 grids.

Late circuits: LATE_CIRCUITS (Toit Néon, Neon Harbour) are
stamped after `place_props`, because the desert's, the coast's and the city's placers
draw their places over the whole area (a square there first would move them all). The
LATE_ROADS (the last three of ROADS) get no band in `generate`'s relief nor a profile
in `finalize`: `lay_late_roads` lays them then as `finalize` does (a smooth profile at
ROAD_GRADE at most, no water crossed). Toit Néon's spur ends at its tower's main door
(`stamp_circuits`, `_door`);
Neon Harbour's spur (LATE_ROADS_AFTER) is laid after the squares, on the eased ground.
The props under them are removed, then `clear_late_ground` removes the buildings whose
lot the late squares and roads moved (LATE_MOVED) or that reach the road (40 today),
and `lay_lampposts` lines the late roads in the city.

Today (base px, props, the export's summary):

- Jungle Volcanique (`volcano-jungle`): x0 23 760, y0 8 704, 1 turn, road half 52;
  jungle, volcano within `volcano_radius`; base 63, 834 props, 245 lava points.
- Cratère (`crater-arena`, arena, tools/crater_arena_map.py): x0 14 960, y0 14 272,
  3 turns, desert; start (15 575, 14 751). Its spur `["crater-arena", CRATER_JUNCTION]`
  runs east to the desert crossroads (0.56, 0.72), the rim cut down along it (GATE_HALF
  40 px flat, then GATE_SLOPE). `rim` 360, `apron` 480. Props: cactus, red boulders and
  rocks (`tints`), red-brown `spire`, `crate`, `barrel`, banners as torches; 98 props.
- Patinoire Glacier (`ice-arena`, arena): x0 18 576, y0 6 064, 2 turns, snow; start
  (19 026, 6 325), at the foot of the snowy mountains south of their frozen lake. Spur
  `[ICE_GATE, ICE_JUNCTION]` from the snow 310 px north of the rink up through a gate to
  the mountain road's end (0.665, 0.277). `rim` 380, `apron` 360, base 416. Props:
  `snowpine`, `boulder` hue 1 (`tint_all`), ice crystals as `spire` hue 2, `cottage`,
  the boards as `fence` sections (FENCE_TYPES), `igloo` and `snowman` (from
  world/props/ice.ts, FACING_TYPES); the rink's red line erased along the way in
  (`erase_red`). 179 props.
- Dojo Sakura (`dojo-arena`, arena in the open): x0 5 008, y0 5 696, 1 turn, sakura; its
  gate west facing the road, start (5 589, 6 162). Spur `[DOJO_ROAD, DOJO_GATE]` from
  the road from the city (4 622, 6 257) to the gate (5 002, 6 080). Former site
  DOJO_JUNCTION. `rim` 380, `apron` 300, `yard` 292 (the decal cut at the walls'
  square), `bare`, `water_all` (its pond's colours all water). Props: `sakura`, rocks,
  `dojohall` (1 hall, 2 side hall, 4 gate, 8 bell pavilion, 16 pagoda, 32 torii, from
  world/props/dojo.ts) and `dojowall` (1 wall 24 long, 2 stone lantern, 4 bamboo fence),
  their solids per variant (SOLID_VARIANTS: the gate open in its middle); 164 props.
- Forêt Potage (`soup-forest`, `built`): x0 8 720, y0 6 416, 2 turns, forest, road half
  50, its map flat, set at 96 px with a relief of its own on the island (`hills`,
  `forest_relief.py`: the track's height along its lap from `profile` points, smoothed
  round the loop over PROFILE_SMOOTH 80 px, then held level through each corner of the
  centerline (a turn of CORNER_TURN 20° or more: CORNER_LEVEL 52 px either side at the
  corner's height, eased back over CORNER_EASE 90 px: a slope through a corner made a
  crease on its inner side under the ribbon's fanned rows, a road kink of 39° at
  (9 631, 6 557)); no camber: the road, and SHOULDER 28 px
  beyond, at its centerline's height, then eased over REACH 260 px into the forest's
  own ground: `mounds` and a faint roll, ROLL 5 px, SEED + 2720; the square's border
  keeps its relief, the ring eases the island into it). The lap: level on the starting
  grid (within 0.1 px), a first rise (+24), a shelf, the knoll of its south-west corner
  (146 px at (8 968, 7 519)), down to the dell of its north side (65 px at (9 309,
  6 625)), back up to its start: 81 px of relief, 23 % at the steepest (the slopes on
  the straights, the corners level), under 1 px across the road; a knoll with a level
  top in its middle (`plateaus`: +42 at (9 409, 7 115), top 105 px, foot 250 px: the
  great soup pot's). The race keeps its flat map. Today 78 px of relief (the dell's
  corner level for its anti-gravity section). `dig` 9: the road and DIG_SHOULDER 24 px
  beyond its edge 9 px under the verges all round the lap, the ground back up over
  DIG_BANK 16 px (a cell: a bank, the grass over the road; dug after the grid's
  smoothing; to see: (9 700, 7 300)); the bank painted on the decal where its facets
  are (`_paint_banks`: `dig_share` read on the island's facets; its flank brown earth,
  darker at its foot, a line of lit grass at its top, soil strewn over the shoulder).
  `kerbs`: a green and cream striped curb painted along the inner edge of 3 corners
  (`_paint_kerbs`). `anti_gravity` (`island_zones`, the island's
  own: the race's map has none): the dell's corner (map (896, 1 152), island (9 109,
  6 569)) rounded by an arc of 120 px between 90 px of its two straights (the bank's
  ramps), banked 85° on its outer side, half 46, curb 4; written to features.json
  with the races' own (`circuit_features`), painted on the decal as Circuit Tina's
  sections (`_paint_zones`: blue road, neon edges, chevrons, dark and neon curbs; the
  race's road left past the wall given back to the forest's tile), road on its
  rounded inner side (`zone_road`), the profile level all along it and ZONE_LEVEL
  76 px beyond (an assert), its neon on the glow map at night (the 19th light),
  no prop on it (check_island.py). `lush` 1: thick grass on its decal and LUSH_REACH
  192 px round it (hub-decals.ts `hubDecalLush`, hub-grass.ts: every clump kept).
  Its forest of giant carrots and broccoli trees and the pot: `potage_forest.py`
  (below). North-west of its soup kitchen (former site SOUP_JUNCTION (0.36,
  0.39)). Start (9 799, 7 102) on its east side heading south; spur `[SOUP_ROAD,
  SOUP_BEND, SOUP_TRACK]` from Valhalla's road (10 497, 7 267). Sprites: carrots
  `soupprop` 2 (60 %), broccoli `soupprop` 4 (50 %), toadstools `mushroom` (72 %); 73
  props.
- Circuit Tina (`tina`, `built`): x0 5 888, y0 10 976, 2 turns, meadow, road half 60,
  flat at 64 px. Drawn by its own script (tools/tina_map.py, its spec `built_by`: a
  modern circuit, its centreline the script's `centerline()`). In the open meadow
  north-west of its former site, the crossroads of the roads from the village, Retro
  City and the gala (TINA_JUNCTION (0.26, 0.62): its flags and billboards kept). Start
  (6 828, 11 998) on its south straight heading west; spur `[TINA_ROAD, TINA_BEND,
  TINA_TRACK]` from the village road (7 062, 12 755), meeting the diagonal before the
  straight. Sprites: flags `tinaprop` 4, tyre stacks `tinaprop` 2; its map's two
  infield stands (La Paroi's, the back straight's) as `tinastand` 1 (`buildings`,
  turned toward the track, `track_px`), its start straight's stands and its pits left
  out (`skip_facades`: tina_ring.py lays the venue's grandstand and pits there); 62
  props. Its three anti-gravity sections (curled walls in the race, the engine's
  `antiGravity`) are curled on the island too, as in the race (see "The circuits'
  features": `features.json`, hub-antigravity.ts): around (6 027, 11 805) La Paroi
  (88°, rising left), (6 747, 11 455) Le Toboggan (55°, rising right), (6 047,
  11 175) L'Épingle Magnétique (75°, rising left). Their flat paint stays on the
  decal under the walls (hidden by them).
- Frost Peak (`frost-peak`, `fit`, `run`): its mountain run (tools/frost_peak_map.py,
  map 1 408 px, its precise heightmap -35..~350 px) at x0 15 808, y0 5 344 (square
  x 15 808–17 232, y 5 344–6 768), not turned, snow. On the slope south of the pass:
  its east side where the former square's was (the hamlet east of it, LATE_REACH, and
  its ground unchanged), 192 px further south (road 6, kept, runs round its
  north-west corner: no cliff against it). Its relief on the mountain's: `fit` 0.5
  (least squares of its border against the ground round it: a level and a north-south
  tilt, half the tilt kept: 7.2 %), raised so its lowest point (the torrent's floor)
  stands `floor` 12 px over the sea (+59 px), `smooth` 5 (the border's ridges blurred
  into the ring), `despike` 50 (the lone points at its cliff's edge). Its torrent
  (`torrent`: its water at its own sloping heights, not levelled) ends cleanly short of
  its east side (EDGE_FILL; no stream near to join). Its road the grounds' red 255
  (`road_red`). Start (16 332, 5 535, h 174) on its col heading east. Spur
  `[FROST_ROAD, FROST_BEND, FROST_TRACK]` straight south from road 6 below the pass
  (16 214, 4 742) to the col, ~120 px before the start, cut into the ridge (`cut`:
  within 40 px of its centreline the ground set to a straight grade, 184 → 172 px over
  781 px, its sides sloping 1.2 px per px back to the ground, eased into road 6 over
  96 px). `keep_roads`, `spill` 16, `swept`. Its models: firs `snowpine` (marked 1,
  `marks`: those standing on its piste, dodged as in its race), boulders, spires, snow
  poles `frostprop` 2, chalets `chalet` 1 (`models`), snowmen. Its heights are the
  race's heightmap as it is (checked: the island's points equal the race's to 0.1 px),
  but the race walls its turns' snow banks in its grounds and the hub has no such walls:
  `flatten_turns` (`frost_run.py`, before the fit) lays the snow beside the turns at
  the tunnels' foot (the race's `turn_zone`: the cliff hairpin's inner side, the
  valley's bottom bending into the gallery) flat at the road's height within
  TURN_FLAT (40) px of its curb, without the race's low-poly jitter, then rising
  TURN_BANK (1.3) px per px up to the mountain's ground, never under the road; the
  cliff's drop and the water as they are. The same over the whole valley's floor
  (`FOOT_KINDS`: `bottom`, both sides) and over the tunnels' cuttings' last stretch at
  their lower portals (the race's rock walls fading out along the road: snow mounds on
  the island right beside the way out of the rock tunnel and into the gallery, up to
  30 px over the road at x 15 904-15 936, y 6 512-6 544 and x 16 064-16 096,
  y 6 480-6 512), but only in front of a portal, more than PORTAL_FRONT (8) px out of
  its face (`_in_front`, from the map's `frost-tunnel` points: the rock behind it and
  beside the vault kept); the cuttings at their upper portals (col, kicker) as the race
  has them (413 points, 150 of them within 40 px: no point of the valley within 60 px
  of the curb over that profile, the rest of the square within 0.1 px). `run`
  (`frost_run.py`, after its props, on its relief as laid): its two tunnels (the
  gallery along its west side x ≈ 15 997, y 5 644–6 487, and the rock tunnel in the
  south, (16 255, 6 401)–(16 486, 6 502)) as `frostvault` 1 vault sections every 24 px (36 px long, ceiling 26 px, a
  lamp 2 on every other one) between portals 4 at both ends, each leaning with the road
  (SLOPED_PROPS 32: hue = bits + 32 × code); its safety nets `frostvault` 8 every 24
  px (along the cliff, and along the ridges walled between the lacets' legs: the
  race's `ridge_nets`, frost_peak_map.py, fencing the `walls` mask's ridge band;
  the island's plants and stones crossing a net, a vault section or a portal removed
  at the very end of the export, `clear_run`: RUN_SOLIDS their boxes, RUN_DECOR the
  decor's radii; 5 of Frost Peak's own firs, one through the net at (16 757, 5 665)); its chairlift (856 px, bottom (16 123, 6 549), top (16 113, 5 653)): two
  `cablestation` 1 at 83 %, its pylons placed where the relief needs them
  (`lift_supports`, as frost.ts `liftSupports` in the race: each span as long as it
  can, 60..170 px, its cables, straight with a light sag, never less than 28 px over
  the highest ground across the line; a pylon 34 px high, raised up to 70 on a bulge;
  none where its footing would show), `cablepylon` scaled for its arm to carry them
  (its feet carried down under the ground: footings.py PLINTHS), its spans
  `frostvault` 16 (two cables and chairs) every 48 px at most, overlapping, each
  leaning with its cables from one support to the next (their lift unclamped: `_code`
  `free`), so the cables run unbroken from station to station through every pylon's
  arm (8 pylons, 23 spans today, cables 29..71 px over the ground);
  `frostrun` 1/2/4/8 its banners, 16 its finish banner across the road, 32 its turns'
  chevron boards (the race's `frost-chevron`: posts, a board, red chevrons; their
  posts and the finish banner's the only solids). Vault walls stop the kart
  (SOLID_VARIANTS: walls at ±30.1 units, portal rock, net posts); the camera (8 px up)
  passes under the 26 px ceiling. 722 props then (48 vault sections, 4 portals, 49 nets,
  8 pylons, 23 spans, 22 banners, 4 chevron boards, 1 finish). (hub-props.ts
  `PropMaterials.resize` keeps a grown mesh's userData: a sloped prop's mesh grown
  past its first size had lost its `hubSlope`, its spans and vaults then drawn flat.)
  No invisible wall (a player's report: « encore beaucoup de murs invisibles »; before,
  every pixel steeper than 1 was walled, 10.7 % of the square: the kart was stopped on
  the brink of a slope going down, on the mountain over the tunnels, with nothing in
  its way: 146 such faces, 7 544 px). `run_walls` (`frost_run.py`, called by the export
  through `write_features` with the island's final heights and its own roads) now
  writes two masks (WALL_CELL 2 px cells; features.json `x`, `y`, `cell`, `cols`,
  `rows`: each row its runs from its west side, alternately open and set):
  - `walls`: they stop the kart whichever way it goes, each fenced by something seen:
    the race's banks of packed snow between two legs of the track (their nets all
    round), and the tunnels' cuttings from the road's edge out to the orange nets now
    standing on top of them (the race's `frost-net` models, frost_peak_map.py
    TUNNEL_NET 30 px beyond the road's edge, both sides of both tunnels: 308 net
    sections on the island today, 208 before);
  - `slopes`: its banks too steep to drive (the island's ground as laid, on the facets
    the engine draws, steeper than WALL_SLOPE 1.0; not the cliff's face over the
    gorge, the kicker's and moguls' sides, the hairpin's apex, the water). They stop a
    kart climbing them only (hub-features.ts `climbing`: the ground at the step's end
    more than SLOPE_CLIMB 0.5 px per px higher; in the air, higher than the kart):
    down them or along them it drives on. None in a patch lower than SLOPE_RELIEF
    (8 px) from foot to top; the banks round a hollow the kart could drive down into
    and never out of are opened (POCKET_OPEN).
  None within WALL_BORDER (24) px of the square's sides nor within WALL_ROAD (24) px
  of an island road's edge. Today: walls 26 963 cells (5.4 % of the square), slopes
  33 145 (6.7 %), 3 hollows opened.
  `tools/check_frost_walls.py [--island] [--plot out.png]` (run by `check_island.py`:
  `frost_walls`) is the control: every wall's face next to the ground the kart
  reaches must have, within 3 px, a drawn piece in the way (a net, a vault, a portal,
  a prop's foot) or a bank rising before the kart (5 px within 8 px, on the ground as
  drawn); the banks to climb steep as drawn and high enough; no hollow closed in.
  Today 0 on the island and 0 in the race (the race: 162 faces, 7 005 px before; its
  steep banks are no walls in its grounds any more but its JSON's `banks`, the
  engine's ledge rule: climbing a slope over 1 only). In game (the engine's own
  `blocked`, every 4 px of the square, 8 ways): every stop is a solid prop, a fenced
  wall or a climb. The props' side of it, for the whole island:
  `src/app/engine/hub/hub-solids.spec.ts` (each solid of SOLID_PROPS / SOLID_VARIANTS
  against its model's faces under 10 units along its outline, the outline of all its
  boxes together; Frost Peak's all seen; 2 others listed there as known, left with
  their circuits until those are redone: the gala's palace, Toit Néon's tower.
  Valhalla's longship fixed after 0.1.17 (`LONGSHIP_HULL`: five boxes narrowing to
  its stem and stern, 8 x 12 amidships, not one box of 10 x 34 whose corners stood
  in the air). Fixed on 2026-12-12 (the solid cut to what is
  drawn): the caravanserai (its walls at their faces, its towers and gate piers: it
  was 12 px too wide all round), the buried colossus' head (its head, its hand, its
  fallen stone: not one box round them), the dragon's skull (five boxes narrowing to
  the snout) and leg (its foot only: the kart drives under its raised knee),
  Skjaldvik's drakkar (its pointed ends), the half tunnels (their whole rock, from
  the cut face back into the slope, a foot drawn under it) and the alien ship (its
  belly and its sides on the sand: the kart drives under its raised back, and onto
  its hull over its sunk front).
- Dédale Ninja (`ninja-maze`, `module` ninja_castle_map, `castle`): its Japanese
  castle in tiers (tools/ninja_castle_map.py, map 1 536 px, its precise heightmap) at
  x0 5 584, y0 4 224 (square x 5 584–7 120, y 4 224–5 760), turned half round (its
  court and start in the north, toward the village), sakura, road half 35 (its ribbon 30, its lane: `ribbon_half`), `road_red`.
  In the old maze's square south of its hidden village, between the road from the city,
  Dojo Sakura and the river (the Ruisseau du port, skirting the square 256 px out
  round its south-east corner: `skirt`, see "The order of the export"; before, the
  square cut it at (7 028, 5 654)); eased over `blend` 9 cells, over a `ramp` along its spur;
  no plateau at its start (UNFLATTENED). `relief` (`ninja_castle.py`, after the lake
  step): the court at 130 px, its floors terraces on the island's points (a point on
  floor f when its Chebyshev distance to the keep is within HALVES[f] + 8: each step
  between two rows of points) at 162 / 198 / 234 / 270 px; its structures (galleries,
  stairs, the chute, the road's edges) keep the race's heights; every point of a facet
  over its road (within 15 px, a Chebyshev square, of a road pixel: under the
  galleries' walls too) on the road's own surface (`road_h`, not the heightmap's
  ground: before, the facets along a covered floor's edges tilted up into the race's
  walls, up to 12 px, and the stairs' turns dipped up to 9 px; now the road within
  0.5 px of the race but on 0.9 % of its pixels (2.4 % of the covered floors), up to 4.2 px at the stairs' turns
  (a twisted ramp the 16 px facets can't follow) and the kicker; rms 0.15 px, 0.36
  before), the chute's deck at
  the road's height out to CHUTE_DECK (16) px past its curb (its rails on a flat
  facet; before, the points just past its curb were the terraces' and its edges
  dipped up to 8 px); a floor's lip (the first row past a floor's last one, off the
  road, the road flat on that floor and only its curb reaching the facets down to it)
  left to the floor below: the chicane's curb, 4 px past the second floor's south row,
  raised six points into a lone step out of the south face (x 6 096 to 6 176, y 5 520),
  and `ribbon_on_floors` (`stamp_circuits`) draws the hub's ribbon in off such a lip
  (LIP_OVER 6 px at most, 5 points moved 1 to 5 px: its rim would fold 68° down the
  face); its moat the island's
  water (1 366 points, 116 px, WATER_SURFACE relative), the band between the base and
  MOAT_IN at the court's level on the court's side; dry points next to the water at
  least BANK (3) px over it; its border's water kept up to `edge_fill` 2 cells from the
  square's sides (no water wall); the second `shape_banks` skips it
  (`fin["banks_kept"]`). Its spur `[NINJA_ROAD, NINJA_STREET, NINJA_GATE]` unchanged
  (the village and its relief unchanged) from the road through the village (5 985,
  3 637) straight south over the moat on a causeway (CAUSEWAY 48 px: the spur's ribbon's edge and a cell beyond it; 40 left
  a point of the moat under it, the edge diving to it at (6 298, 4 287), ground at the
  court's level, no water) into the court, then `link` (half 26) on to the track
  beside its start. Start (6 442, 4 457, h 130) in its court heading west; keep
  (≈ 6 351, 5 111) on the summit (270 px). `lay_castle` (after its props, on its
  relief as laid): `castlewall` 1 faces (32 px sections on each floor's lattice square,
  their eave tips 32 / 64 at the corners; their white wall 40 px high, NINJA_FACE.wall,
  over the upper floor, under a curved roofed wall's roof: its eave flared 13 px out,
  its ridge 11 px over the wall, its back down onto the upper floor; each floor's
  faces lifted FACE_LIFT (16) px more than the one under it (their hue's lift, the
  SLOPED_PROPS code at grade 0, `free`; their wall's foot 36 px down in the ground):
  the floors are 36 px apart and set back 112 to 120 px, so from the court only a
  floor's rise less its setback × the view's slope showed over the roof in front of
  it (nothing past the first floor), now the three floors step up clearly), 2 the
  stone base round the lowest
  floor, 4 parapets (24 px, where the race's run), 8 covered gallery sections every
  16 px (ceiling 26 px, a paper lantern 16 on every other one), 128 the chute's rails
  (the race's `castle-rail`: a section from each post to the next, red lacquered
  posts and rails, a timber skirt 44 px down over the floors under the chute; solid),
  256 a face with nothing over the upper floor along a floor's lip (a gallery's dark
  timber wall carried down as a skirt over the top of the bank between the two rows,
  8 px out of the upper one, its top boarded back to it, its ends closed, no solid:
  4 sections of 28 px under the chicane's gallery, x 6 080 to 6 192, y 5 520, where
  a face's roof would lie over the lane and the top of the bank showed bare and
  brown; the bank's stone under it as on either side),
  the galleries and rails leaning with the road (SLOPED_PROPS 512: hue = bits + 512 ×
  code; the rails' lift unclamped upward, `free`); `castlekeep` 1 the keep (five
  white storeys under curved roofs, their eaves' corners turned up, gables
  (chidori-hafu) on the first and third, on a battered stone platform, ~190 px over the
  summit, NINJA_STOREYS: it dominates the floors' roofs from the court and afar; a
  landmark: LANDMARK_TYPES, the same masses beyond LANDMARK_FAR_FROM, no details),
  64 the corner turrets (two storeys, NINJA_TURRET, at TURRET_SCALE 1.25, on each
  floor's corner TURRET_IN 4 px in from its last points where the race's road and
  walls are not within TURRET_CLEAR 22 px: 8, the court's west corners of floors 1 to
  3 among them; their foot solid, 15 px a side), 2 its gates, 4 / 8 / 16
  nobori (red, white, dark), 32 the galleries' portals; its finish banner `frostrun`
  16. No animated trap. Its cherry trees, pines, stone lanterns (`dojowall` 2) and
  rocks as the island's (`models`, turned at random: `spin`, local_uniform); the props
  on the spur dropped (`off_spur`). Solids: the faces, the base's edge, the parapets,
  the galleries' walls (±33.8 units: the road between them free), the keep's platform,
  the gate and portal posts, the rails, the turrets' foot; the camera (8 px up) passes
  under the 26 px ceiling. Its decal is `bare` (no wild grass on its roofs, gravel and
  paving). Its north faces, toward the court, are in the shade (the ambient light
  only): its white walls and stones drawn with a gain (LowPolyBuilder.gain,
  NINJA_GAIN 1.4: albedo over 1, under the glow's 1.5), pale rather than grey, white
  in the sun; its roofs darker (NINJA_TILE) against them; its windows lit at night
  (`lamp`). 877 props (160 faces, 120 base, 253 parapets, 53 gallery sections, 70 rail
  sections, 2 portals, 2 gates, 5 nobori, 1 keep, 8 turrets, 1 finish). The
  village's `_road_axis` skips the spur (SPUR_NEAR).
- Lava Works (`lava-works`): no longer laid into the island (its site now the
  volcano crater's floor, `volcano_crater.py`; the paragraph below kept for its history).
  Was: `built` with its void's heightmap: x0 25 904, y0 8 320, no
  turn, biome `forgevalley` spilt 16 cells, road half 52, base 47 px. In the lowland at
  the volcano's eastern foot, below its valley of forges (LAVA_VALLEY (0.875, 0.36),
  FORMER_SITES and KEPT_PLACES), 680 px from the sea (coast_sites.py's CIRCUIT_CLEAR is
  500 px). Its lava inside the loop VOID_DEPTH (4) px under the track: 2 244 points
  (its border filled as ground, EDGE_FILL); its ten floating blocks as `forge`
  (`buildings`, WET_OK in check_island); its lamps as `lamppost` 67 %. Start (26 112,
  8 480) at its north-west corner heading east; spur `[LAVA_ROAD, LAVA_BEND,
  LAVA_TRACK]` from the hairpin of the road up to the valley (24 452, 8 600). 34 props.
- Valhalla (`valhalla`, `built`): x0 9 984, y0 4 160, 1 turn, road half 50, its own
  biome `helcrater`. South-west of its hall (VALHALLA_CORNER (0.41, 0.17),
  FORMER_SITES and KEPT_PLACES). At the bottom of a crater (`crater`,
  `valhalla_crater.py`, below: its relief, its lake, its wall, drawn for the island
  only; the race keeps its map), set at the height of the island's road where its
  spur leaves it (`base_at`: 90 px); its decal its track's slabs alone (the island's
  rock, cliffs and lake beside them), the island's own dark stone and not its map's
  blue pixel art (`valhalla_slabs.py`, "Valhalla's track's stone" below), read
  `smooth`; `swept`. Sprites: its trees as `nordprop` 32
  (65 %), its runestone lamps as `nordprop` 1 (78 %), those on its ledges only,
  off its island lap's road (`on_ledges`, LAP_CLEAR: 2 of 57). Start (11 078, 4 400) at its north-east corner heading
  south; spur `[VALHALLA_ROAD, VALHALLA_BEND, VALHALLA_TRACK]` from the road down to
  Forêt Potage (11 694, 4 320), bored under the wall (`valhalla_gate.py`). A lap of
  its own on the island (`detour`, `valhalla_detour.py`, below: a figure of eight on
  two levels, two passages across the lake and through the peak, one under the
  other; the stretches of its ring it leaves are the lake; the race on
  its map apart keeps its ring). Its anti-gravity corner, the island's own as Forêt
  Potage's (`anti_gravity`: its south-east corner, map (1 088, 256), island (11 007,
  5 248), an arc of 90 px between 50 px of its straights, 251 px in all, 120 px wide,
  banked 82° on the crater's wall itself, `wall`; its paint the runes' pale blue:
  `zone_neon`, `zone_paint`). Raced on the island (`island_race`, margin 320: the dome
  just behind the crater's crest; 843 line points, 10 checkpoints, a dome of 35 sides).
- Toit Néon (`rooftop-arena`, arena, `roof`, `door`, late): x0 4 416, y0 9 760 (its
  map 1 280 px wide: the void round the tower and « La Façade »'s road down its south
  face, tools/rooftop_arena_map.py), `square` 768: only the map's middle 768 px are
  laid (`_crop`, `square_cells`, `_stamp`), 1 turn. On the meadow's hillside east of
  the road leaving Retro City for the sakura hills, across that road from its neon
  block (ROOFTOP_CORNER (0.15, 0.51), FORMER_SITES and KEPT_PLACES). An immense tower:
  its middle (5 056, 10 400), its deck (its arena's 640 px square) at the ring's median
  (base 55) + `height` 520 + its relief: 575..593 px, out to `edge` 328 px; its walls
  drop sheer to the ground (`fall` 8 px) behind its building's façades (`_shell`,
  `_shell_run`): 81 `roofshell` sections (2 half) and 4 corner pillars at 320 px from
  its middle, their lit windows drawn by position (`local_random`, SEED + 2062). The
  deck's biome `rock`, its walls `crystalwaste` (dark violet grey, as the tower's
  glass: the near relief is drawn over the far landmark). No ramp: the spur road ends
  at its main door (`door`, `_door`, ROOF_SPIRE).
  - The tower's body: a `roofspire` 1 at its middle (a landmark, `LANDMARK_TYPES`,
    `LANDMARK_VARIANTS` 1: dark glass, spandrels, window runs by position, neon
    corners, from 54 px under the deck down to 460; its far model
    `farRoofSpireParts` beyond LANDMARK_FAR_FROM). Its footprint is flattened out of
    far.bin (`far_terrain.flatten_towers`: the far relief keeps the highest point
    round each point, the deck would stand out as a wide sloping block); its 4 deck
    corners are left out of the spike check (`check_island.py`: the façades' pillars
    stand round them).
  - At night, a neon beacon: its windows light up one by one at dusk as the villages'
    (`lamp()`, a third stay dark; blue glass by day), its cyan and pink signs keep
    glowing, a neon band runs round it every 8 floors (`spireBand`: cyan, then pink),
    neon strips up its four edges, and a mast on each corner of the façades' top
    carries a red light blinking at night (`BLINK`). The far model has its faces at
    the façades' (the deck's sheer ground just behind would hide the body's), big
    windows lit at night (lamp ids by row and column), its bands, edges and red
    lights chunkier: a lit block from 4 000 px. The coarse relief (`chunks.ts`
    `sample`, coarser than the finest level) puts the tower at the ground round it:
    `island.json` `towers` ([x, y, reach, ground] px: `circuits.raised_towers`, 352 px
    reach, also used by `flatten_towers`); a coarse facet carried the deck's walls far
    out as a slope that hid the tower afar. Its neon washes the ground round its foot
    (`neon_rooftop.spire_light`: cyan and pink in turn along the faces, SPIRE_ALONG,
    the corners in their strips' colour, the main door's pink canopy brightest; a box
    of its own after the arena's deck light).
  - Its main door, a `roofspire` 2 (a lit doorway, concrete frame, canopy, neon
    outline, pink arrow, a cyan frame on the ground) where the spur road meets the
    façades: on the W face at (4 716, 10 414). `island.json` site `doors`: [{x, y, toX,
    toY, rotation}]: the main door takes the kart up onto the deck at (4 839, 10 576)
    (ROOF_SPIRE `arrival`, facing the arena's middle); the stairwell's door at (4 775,
    10 636) (`exit`) takes it back down in front of the main door (4 644, 10 415),
    heading out (`out` 72 px). The engine: `hub-doors.ts` (HubDoors: DOOR_REACH 18 px,
    a door taken only when the kart drives onto it, never where it is put), in
    `hub.service.ts` `tick` after the pads (`teleport`). Its spur road ends `DOOR_GAP`
    10 px short of the door (island1_map.py: its points past the façades dropped; its
    ribbon's corners off the tower's sheer foot, whose cell's ground rises up the
    wall: that was the grey spike in front of the door), and `_door` clears the road
    bit under the façades (they were 3 props on the road: two sections and the door).
    `arches.py` skips the "off its road" check for a site with `doors` (its arch on
    its deck, its road ending at its door).
  - « La Façade » on the island: two climbing lanes up the W face either side of the
    door (`climb` in the `roof` spec, `facade_climb.py`, engine/hub/hub-climb.ts),
    their middles at y 10 336 and 10 464 (`lanes` ±64 px along the face), driven both
    ways from the ground at the tower's foot (x 4 656..4 712) over the parapet onto
    the deck (x 4 728..4 768). The race's own fold (down the face and back up) is not
    laid: it folds the race's void, here the ground in front of the tower. Each lane
    is an anti-gravity `fold` (angle -90, up) with the island's fields: `rise` (the
    wall's height: 538 and 537 px; past it the profile bends back flat over the same
    `radius` 16 and goes on flat), `before` (40 px flat before its edge), `under` and
    `base` (its flat start's level, 37.1 and 37.8 px: the ground there levelled, eased
    over 32 px). Its unfolded road lies where it stands, under the deck (as Gorge
    rouage's wall under its plateau, step 5 of its track), from its edge at x 4 696
    east: only a kart at its foot's level is on it, so the ground at the foot goes on
    into it; its sides are walls past its foot's quarter pipe (`HubClimbs.blocks`).
    Its top is a seam (`HubClimbs.seam`, in `hub.service.ts` `tick` after the height):
    past it the kart is moved on the map to where it is drawn (onto the deck), drawn
    where it was (its height reset; the chase camera's smoothed ground and shift moved
    back as much: `AntiGravityRig.rebase`); driving onto its flat end on the deck
    moves it into its sheet. (Until 2026-12-27 the sheets lay in corridors of the
    meadow north of the tower, walls whatever the kart's height, a hedge round them:
    unseen walls in the air for the karts driving off the roof.)
    The kart and the camera pitch with the wall as in the race; on a lane the camera
    turns with the kart at once (its shift and pitch, AntiGravityRig `follow`) and is
    kept out of the tower along its profile (HubClimbs.keepOut: 6 px off the wall, the
    parapet's bend and the deck, 2 px over the foot's quarter pipe, eased between),
    its sprite the same size all the way down. The export (`lay_climbs`,
    last before `flatten_zones`) levels the flat starts' ground, takes the façades'
    sections across the lanes out (4 `roofshell`: the parapet's gaps) and removes the
    props on the lanes' ends; `write_features` adds the folds
    (`folds`, from the heights; read from the island's files when run alone). The
    lanes' image: `src/assets/img/maps/neon-tower-climb.png` (64 x 640, `python
    tools/hub/facade_climb.py` writes it: asphalt, chevrons pointing up, neon edges,
    hazard stripes at the seams). `check_island.py` (through `circuit_features.check`)
    checks each sheet under the deck, the flat starts dry, they and the deck under the
    flat ends at their levels, no prop in their way. Tests: `facade_climb.py --test`,
    `engine/hub/hub-climb.spec.ts`.
    A kart only goes down a lane from the deck on purpose: going its way within
    CLIMB_AIM 40° and within CLIMB_AXIS 20 px of its middle (`HubClimbs.seam` takes the
    kart's speed vector). While climbing, the minimap and the island's map show the kart
    where it is drawn (on the façade, `HubService.position(true)`,
    `HubAntiGravity.drawnAt`). The lanes' image is lit by the hour as the rest (`AntiGravityView.setLight` tints the folds' own images; the neon lines
    stay bright).
  The map's light is the night's: `rooftop_arena_map.baked_light` paints it again, the
  decal divides it out and draws the albedo at `night` 0.9; `night_light` is the deck's
  glow at night (`night_glow`). Props on the deck: cars `roofprop` 2/4, barriers 8, AC
  units 16, lamp posts 32 (VARIANT_SCALES), crates, barrels; its stairwell, water tower
  and radio masts (`roofgear` 1, 2, 4). 150 props.
  - `roofshell` (PARTS, SOLID_VARIANTS, `roofShellParts`, its top at the deck's edge,
    front +y outward): 1 and 2 a section (two window patterns; its face down to -56,
    a pink neon band, six floors), 4 a corner pillar (a cyan neon strip), 8 half a
    section, 16 a ramp wall section (a parapet with hazard paint, sheared with the
    ramp). `roofgear` (`roofGearParts`): 1 the stairwell, 2 a water tower on four legs
    (`roofWaterTower`; solid its legs only), 4 a radio mast. Two types: the façades
    draw only their own light parts.
- Neon Harbour (`harbour`, hand drawn by tools/harbour_map.py, `unlit`, late): x0
  1 344, y0 8 192, 1 turn, city, `bare`, road half 52. On the west coast just north of
  the bay, across the river's mouth from its container port (HARBOUR_PORT (0.115,
  0.53), FORMER_SITES and KEPT_PLACES). `sea`: set at `base` 5 px, its water at the
  sea's level and flagged the sea's: its sea strip west, its canal along the square's
  south side, its basin and channel (1 894 points). `deck`: the channel goes on under
  its bridge, a level deck 12 px up (17 px) on 70 px ramps; the deck's ribbon takes the
  bridge colour. `headings`: 16 bollards (`portprop` 8); `boxes`: its 10 stacks of
  containers as its race's own boxes (`harbourbox`, 128 x 52 px, 32 high, along their
  long side; variant by paint, HARBOUR_BOXES: 1 red, 2 blue, 4 green, 8 orange) in its
  race's facade textures (assets/img/buildings/facade-container-<paint>-side, -end,
  -roof, each face once across as the race's "stretch" fit), the twelve images drawn
  at load into one 512 px atlas (hub-props.ts harbourBoxAtlas: a paint per 256 px
  square, nearest, no mipmaps), one material, one draw, 120 vertices; solid [64, 26]),
  6 warehouses and the office (`portcrane` 4), the lighthouse; pink lamps as `lamppost`, floodlights as the
  port's masts (`portprop` 16). `kit` (HARBOUR_KIT): its race's own models
  (world/props/harbour.ts) at the map's size (100 / HUB_PROP_SCALE %, a model unit a
  map px), as in its race: its four containers the road goes through (`harbourtunnel`
  1 red 180 px, 2 blue 160, 4 orange 170, 8 green 160: hub-props.ts HARBOUR_TUNNELS;
  their walls at 66-70 px from the road's axis stop the kart), its arched bridge over
  the channel (`harbourkit` 16, 226 px: its spans and half the level deck's pad each
  end, in place of the island's `bridgedeck` spans; its railings stop the kart; built
  with its deck 17 px over the sea, HARBOUR_BRIDGE, its piers into the water, then
  lowered onto the deck; check_island.py VARIANT_BRIDGES checks its deck; a landmark,
  LANDMARK_VARIANTS 16, named as a bridge by place_names.py), its exit
  gantry across the three lanes (`harbourkit` 32, its feet 220 px apart), its two gate
  booths on their lane islands (`harbourkit` 64), the roundabout's anchor among its
  palms (`harbourkit` 128). Two types: the containers (~7 000 vertices each) are not
  drawn under every other piece (`harbourkit` ~19 000 vertices). Its container ship
  at a real one's scale (`harbourship`, HARBOUR_SHIP: its race's cargo-ship at 3
  times its size, a hull 1 566 x 270 px, its deck 72 px over the sea, rows of
  containers 120 x 30 x 30 up to 5 tiers, its superstructure and funnel at the stern
  raised 1.5 times over its deck (harbourShipPoint, `raise`: its bridge ~250-280 px,
  clearly over the highest containers at ~221, its mast ~380); 8 800 vertices, a landmark): moored along the west quay in the sea
  west of the square (1 298, 8 912, bow south), its hull 22 px off the quay's edge;
  check_island.py SHIPS checks all of its footprint is on the water with no prop
  under it (`ship_aground`). Its 4 gantry cranes (`harbourcrane`, HARBOUR_CRANE: its
  race's gantry-crane, its points moved (harbourCranePoint): its legs kept on the
  rails painted 60 px apart (±30), along the quay 2 times (legs ±70: the two on the
  south quay 170 px apart keep apart), up 3.8 times (boom 228-251 px, over the
  ship's highest containers; A-frame ~430), out 2.6 times beyond ±34 (boom ~410 px
  past the legs, over the far side of the ship); its rails cut to the painted ones'
  ±160; 3 300 vertices, a landmark; solid its four legs on their bogies,
  HARBOUR_CRANE_LEGS; its trolley and container not stretched, `load`: a container
  of the stacks' size, 128 x 52 x 32, its long side along the quay, hanging under the
  boom on the land side behind the legs, 62 px from the middle, 130 px up, never
  through the ship's stacks) at the race's places (1 519, 8 612 and 8 892 over the ship;
  1 709 and 1 879, 9 616 over the canal). Its 48 parked cars
  on the parking lot's bays: Toit Néon's (`roofprop` 2 pink for the warm paints, 4
  teal, 131 %: 22 px long, VARIANT_TYPES; on its asphalt, check_island.py
  ON_ROAD_VARIANTS). The ground is the race's own map (its decal: quays' tiles,
  asphalt, markings, the gates' lanes, the parking's bays). Start (2 649,
  9 142) on its east side heading north. Spur `[HARBOUR_ROAD, HARBOUR_BANK,
  HARBOUR_SLOPE, HARBOUR_SHORE, HARBOUR_EDGE, HARBOUR_STUB]` (3 341 px, 65 down to 5 px)
  from the road north of the river's bridge down its west bank to the roundabout,
  laid after the square (LATE_ROADS_AFTER). 138 props.

### The circuits' features (`circuit_features.py`)

The laid circuits' traps and conveyor belts, read from their race maps
(`src/assets/json/maps/<id>.json`: `traps`, `conveyors`) and put on the island with
the pose's own transformation (`circuits.py` `to_island`: `turns` quarter turns
clockwise, the corner at x0, y0, one map px an island px; heights are not stored: the
engine reads the island's relief as laid). Points (`x`, `y`, `a`, `b`, `to`, `exit`)
are turned; ways (`dx`, `dy`) turned as vectors; a blade's `angle` + 90 per quarter
turn; rectangles along the map's axes (a belt's x, y, width, height; a crusher's or a
trapdoor's width / depth) are the box round their turned corner pixels, swapped on odd
turns; timings and heights over the floor kept. Written to `features.json` (its own
file, `{"format": 1, "circuits": [{id, name, box, traps, conveyors, antiGravity?}]}`)
by the export (one line in `island1_map.py`), or alone:

    .venv/bin/python tools/hub/circuit_features.py          # features.json only
    .venv/bin/python tools/hub/circuit_features.py --test   # the transformation's checks

`check_island.py` reports them (`features`) and fails on one out of its circuit's square
or in the water. A group's `walls` and `slopes` (Frost Peak's) must lie in its square, its
start, traps and belts off them. Today: Frost Peak 2 snowball launchers and its gallery's belt
(x 15 978-16 018, y 5 756-6 461, pushing north, its arrows running north: checked in game), Dédale Ninja 12 traps (3 blades,
2 trapdoors, 3 shuriken launchers, 4 lanterns); no other laid circuit has any (the
alien ship's lasers and the robot factory's belts are indoors, not laid).

Anti-gravity sections (`antiGravity`, the race's curled walls: Circuit Tina's three)
go with them: each centreline point `to_island`, the rest (half, curbs, rising side,
angle, flat share, ramp) as is (a quarter turn keeps the driving direction's right on
its right). The wall is a mesh over the island's ground, which must stay flat under it:
the export levels the ground under each section's road and wall (`flatten_zones`, its
median; Circuit Tina's square is flat at 64 px already, nothing changes) and
`check_island.py` fails on a section out of its square, in the water, on uneven ground
(more than `ZONE_FLAT` 1 px) or with a prop on its road or wall (half + curbs + lip +
4 px from its centreline). A race's folds (Toit Néon's « La Façade ») are not placed:
the island lays Toit Néon's own climbing lanes instead (folds with a `shift`,
`facade_climb.py`, see Toit Néon above), their own checks (`facade_climb.check`).

In the engine (`hub-features.ts`), the races' code runs them (`Traps`, `Belts`,
`beltPush`) through the hub's `TrapHost` (the island's heights and walls, `spinKart`
the races' spin-out, a trapdoor's fall putting the kart back past it). In a race on
the island they run on the race's clock (ms since its start: the same on every side of
a race together, each judging its own karts, `OnlinePowers.trapHit`), hit the player
and the AIs (not one in the magnet), and the AIs wait before them as in the races
(`HubFeatures.aiActions`, `Traps.aiActions`). The traps are
lit by the hour as the island (`Traps.setLight`, every frame with the kart's light:
their meshes are in a group of their own, each material tinted from its own colour;
the glowing ones are left bright, additive or marked `userData.glow`: a lantern's
firebox, a launcher's eyes, the race traps' lights; the races never call it). The island's
ground has no hole (`TrapHost.solidFloor`): a trapdoor there draws its own pit
(`solidFloorPit`, castle-traps.ts): while open, its opening (2 px over the floor,
over the ground's decals) marks the stencil (the hub's renderer has one) where it is
seen, then its inside (4 walls and a bottom facing in, 18 px deep, brown at the rim
down to black) is drawn there over the ground, its depths written; its doors swing
down into it and hang along its walls; the kart falling in sinks into it; shut, dark
sills round the hatch frame it. The races' trapdoors as they were. A circuit's group
is built only within the profile's `featureRange` of its square (600 px phone, 750
tablet, 900 desktop and ultra) once its regions are loaded, freed 250 px further
(`FEATURE_HYSTERESIS`); each has its own clock from 0, ticking with the hub's physics
only (still while paused). A belt's strip is drawn 0.9 px higher than in the races
(`BELT_LIFT`: the island's road decal over it otherwise). Measured on desktop: under
0.06 ms a frame near the castle (12 traps), 0.02 near Frost Peak, nothing elsewhere.

A section on a rock wall (`wall`: Valhalla's crater's, `circuits.py` island_zones) is
the exception to the flat ground: the rock rises under its curled half (see Valhalla's
crater below), only its level part is levelled and checked, and the engine keeps the
karts' ground level across it (`HubAntiGravity.overlay`: the ground under its
centreline). Its `neon` (a colour) draws its lines in it instead of the cyan.

A group's anti-gravity sections (`hub-antigravity.ts`, built and freed with it) run the
race's own code: `AntiGravityView` draws the curled road (its texture the circuit's
decal on the atlas page, `decalSurface`; each row on the island's ground height, its
`base` option; lit by the hour: `setLight`, the kart's light), the wall's back, the
pulsing neon and the glow under the kart; `AntiGravityRig` lays the kart on the
surface and rolls the hub's chase camera with it (same smoothing as in the race,
back upright off the sections); `playAntiGravitySound` hums as the kart goes on one.
The physics stays flat, as in the race. One thing the race doesn't need: the island's
meadow has no track walls, so a wall's top stops the kart (`HubAntiGravity.blocks`,
through `HubFeatures.blocks`: past the curbs on the rising side where the bank is over
30 %; a kart already there drives away). So that it doesn't stay perched on the edge
with the camera rolled to the sky, `HubAntiGravity.settle` (after each physics tick,
in `hub.service.ts`) slides it back down toward the road within 18 px of the top (up to
1.4 px a tick at the top), turns its nose along the wall when it climbs into the top
(4° a tick, toward the road's nearest way: it drives on along the edge), and slides a
kart stopped on the steep part (over ~57°) on down to the road (0.8 px a tick); never
into something that blocks, never on the climbing lanes' folds. A few hundred quads per section, basic
materials, no shader.

### Circuits on the island: status

Every outdoor circuit is part of its site, every indoor one a building (audit of
2026-12-07). Outdoor / indoor is read from each circuit (`tools/circuit_specs.py`
`kind`, its map's theme). Laid: its map stamped into the island (`circuits.py`);
dressed: its site dressed by a module of its own; building: `race_buildings.py`.

| Circuit | Kind | On the island |
|---|---|---|
| city (Retro City) | outdoor | the city itself; its park, pond and course brought into the city round its arch (`city_park.py`) |
| harbour (Neon Harbour) | outdoor | laid late (`sea`, `deck`) on the west coast; its port dressed at the road's end (`neon_harbour.py`), its fence (`harbour_fence.py`) |
| urban-tour (Visite Urbaine) | outdoor | dressed (`urban_tour.py`); not laid |
| rooftop-arena (Toit Néon) | arena | laid late (`roof`) east of its neon block (`neon_rooftop.py`) |
| tina (Circuit Tina) | outdoor | laid (`built`, drawn by tools/tina_map.py; its anti-gravity sections curled as in the race, `features.json`), its venue (`tina_ring.py`) |
| gala (Soirée de Gala) | indoor | building (`galapalace`) and its garden (`gala_gardens.py`) |
| robot-factory (Usine de robots) | indoor | raced in its great hall on the island (`robot_factory.py`); its map apart deleted |
| soup-forest (Forêt Potage) | outdoor | laid (`built`), its kitchen (`soup_forest.py`) |
| dojo-arena (Dojo Sakura) | arena | laid |
| ninja-maze (Dédale Ninja) | outdoor | laid (`castle`: its castle in relief, its moat, walls, galleries, keep), its village (`ninja_village.py`) |
| valhalla (Valhalla) | outdoor | laid (`built`, `crater`: at the bottom of a crater, `valhalla_crater.py`, its tunnel `valhalla_gate.py`, dressed by `valhalla_decor.py`), its hall (`valhalla_hall.py`) |
| frost-peak (Frost Peak) | outdoor | laid (`fit`, `run`: its relief, tunnels, chairlift), its station on the pass (`frost_pass.py`) |
| ice-arena (Patinoire Glacier) | arena | laid |
| volcano-jungle (Jungle Volcanique) | outdoor | laid (the volcano, its lava, its road) |
| lava-works (Lava Works) | outdoor | raced on the island in the volcano's crater (`lava_track.py`, `lava_tower.py`, `lava_race.py`: its entry made from the island, its map apart the menu's), its valley of forges (`forge_valley.py`) |
| crater-arena (Cratère) | arena | laid, a gate through its rim |
| alien-ship (Vaisseau alien) | indoor | teleport pad on the crash crater's rim (`alien_crash.py`) |
| illusions (Route des illusions) | outdoor | not on the island any more (a race of the menu's alone): Gorge rouage stands where it was (`gorge.py`) |
| gear-city (Cité rouage) | island only | no map apart, no entry in the menus: Gorge rouage's own lap, raced where it lies (`gorge_race.py`) |
| toxic-lab (Labo Toxique) | indoor | building (`toxiclab`) |
| orbital-station (Station orbitale) | in orbit | building (`launchbase`) and its space centre (`orbital_base.py`) |

Each arch stands on its circuit's start line (or by its building, pad or dressing).

### Races on the island (`circuit_races.py`, engine: `hub/race/`)

A laid circuit may be raced where it lies, on the island's relief, under a dome, instead
of on its map apart (first one: Forêt Potage; then Valhalla, in its crater: the AIs
lap along its cliffs and round its anti-gravity corner without being carried back, 3
laps watched). A circuit is raced on the island when
its `CIRCUITS` entry has `island_race` (`{"margin": px}`: the dome's wall that far
beyond its road's edge, 72 by default; `rows`: its item boxes' rows' shares of the
lap, the races' by default); the others keep their map. A circuit may have a lap of
its own there (`detour`: Valhalla's figure of eight, `valhalla_detour.py`): its line
is the island's (`circuits.py` `_centerline`), its checkpoints those of its race it
still drives through, one across the middle of each of its bridges and its spec's own
(`checkpoints`: a tunnel always lies between two of them, so where two stretches of
the line cross on two levels a kart's stretch is known: its respawns, its point of
the line after a swap, `HubRace.nearestIndex`), its grounds its lap's road alone
(between the railings, in the tunnels' lanes; the lake, the peak, its `divider` and
the road of its race's ring it leaves are walls), its dome round its race's whole
ring too, and `over`: the stretches of its line passing over another one (the
mini-map draws them across it, `hub-race-map.ts`; absent for a line that never
crosses itself). Also raced there: Circuit Tina (its three
curled walls the island's own, `features.json`; start 6 828, 11 998), Frost Peak (its
banks in `features.json` `walls`, its tunnels open cuttings under their vaults, no
portal; start 16 332, 5 535) and Dédale Ninja (its floors terraces of the island's
relief; start 6 442, 4 457) and Jungle Volcanique (start 24 250, 8 782: its volcano's
crater lake and streams the island's lava, inside its dome and off its road, the
island's own volcano 2 700 px north of the dome; its eruptions, `world/volcano.ts`'s
lava bombs, are its map apart's only: not on the island for now; its relief, the
circuit's heightmap, laid with it) and Neon Harbour
(start 2 649, 9 142: its containers the road goes through open, their walls solid,
`harbourtunnel`; its sea, canal and the channel under its bridge the island's water),
each with the default margin. Frost Peak's line
hugs the inside of its tight bends (`hug`: [(x, y), reach, px] map px, its points
within reach moved up to that much toward the side it turns to, 20 px off the road's
edge, eased out by a cosine, `clearance` written 16 px at most there, the AIs' lanes
closed: on the line, not 10 px outside it): a slow turner goes no tighter than ~80 px
round at 1 px a tick, the centreline of its hairpin over the gorge is 51 px round, so
at 200cc a kart ran wide, up the bank outside the hairpin west of the gorge or off the
road out of the one over it, down into the gorge, and was carried back. Its hairpin
west of the gorge (424, 975; 150, 14), over the gorge (785, 1245; 110, 16) and its way
out (735, 1295; 110, 16), the bend into the gallery (225, 1215; 150, 12); seven
neighbouring settings benched clean as well. Neon Harbour's bend out of its car park
too (563, 1234; 130, 30): at 200cc a kart sped up out of it before it was round, ran
wide onto the quay past its 5th checkpoint's end (the line drawn across the road
only) and was carried back; six neighbouring settings benched clean. `circuit_races.py`
writes `races.json` beside `island.json` (format 1; the export calls it, or alone in
2 s: `.venv/bin/python tools/hub/circuit_races.py`), everything in the island's frame
(`to_island`), nothing computed at run time:

- `start` (x, y, `direction`: the map's, 90 less a quarter turn clockwise), `grid` (its
  8 places as painted on its decal, `start_grid`);
- `checkpoints` (its race's, in lap order, the last one the finish line) and `gates`
  (the lines driven through: drawn on past their ends over the road and up to 48 px of
  slow ground, racing-line.ts `sealCheckpoint` ported: `seal`);
- `line` (the AI karts' racing line, a point every 5 px from the finish line in the
  lap's direction: its centreline, `_centerline`, the island's own anti-gravity corners
  spliced in, `island_zones`, smoothed where the road leaves 24 px), `clearance` (each
  point's distance to the road's edge) and `checkpointIndexes` (the line as written,
  rounded to 0.1 px, crosses each checkpoint and gate between the same two points as
  on its map: `keep_sides` nudges a point the rounding put on the line or past it
  back by 0.1 px; Circuit Tina's 10th checkpoint had a point 0.02 px short of it,
  Dédale Ninja's 18th a point on it, Frost Peak's 10th one too: one point each);
- `boxes` (its item boxes where its race on its map has them: `item_boxes`, powers.ts
  `placeBoxes` ported: 4 rows of 4 across the line at 12, 38, 63 and 86 % of the lap,
  9 px apart, closer where the road is narrow), `music` and `musicVolume` (its map's);
- `dome` (its outline: the track's reach on a grid of 8 px, the ground it encloses
  filled in, simplified within 9 px: 28 sides for Forêt Potage) and its `box`;
- `volcano` (a map with a volcano, Jungle Volcanique alone: `eruptions`): its crater's
  middle and its bombs' 67 targets on the island, its lake's radius, its rim's height
  over its lava (`rise`, 29.5 px: the lake itself the island's lava, its height the
  island's ground there), its eruptions' rhythm (6.5 to 11 s) and bombs (4); the
  other races have no such key.

In the engine (`src/app/engine/hub/race/`): `hub-race-data.ts` reads the file
(`HubService.raceCourse(id)`: null means the map apart), `hub-race.ts` runs the race
(the races' AI, respawns, bumps, grid, objects and slipstream on the island's terrain;
a kart off the road 3.5 s, out of the dome or missing a checkpoint is carried back by
the magnet), `hub-dome.ts` draws the dome. The objects are the races' own
(`world/powers.ts`, its `relief` option: slicks and rings tilted to the slope; its
host's `barrier`: the dome stops what is thrown), built by `HubService.startRace` on
`boxes` and gone with the race; a race's `volcano` erupts as on its map
(`world/volcano.ts`, its options `lake: false`, `relief: true`: no lake of its own,
the bombs' marks tilted to the slope; 70 puffs at most; `HubService.raceVolcano`),
alone only (a race together has none); the music is played from the countdown to the finish. `check_island.py` (`island races`): the file there and up
to date, the line a closed loop on the island's road flags, never over the water, each
checkpoint crossed at its index in lap order, each gate holding its checkpoint, the
16 item boxes on the road, on the line's rows, off the water and 20 px inside the dome,
the grid on the road before the finish line, the dome a simple outline 40 px beyond the
line at least. `circuit_races.py --test`: the same on each circuit's own map.

Migrating a circuit:

1. It must be laid as a track (`circuits.py`, not an arena) with its starting grid
   painted (`check_grids`), its road flagged on the island all round its lap.
2. Add `"island_race": {"margin": 72}` to its `CIRCUITS` entry; run
   `circuit_races.py --test`, then `circuit_races.py` (or the whole export) and
   `check_island.py`.
3. Look at its line and dome over its map, then race it in the game: the AIs lap
   without being carried back, the dome closes its entrances, its results come up.
   Headless: add it to `BENCHED` in `src/app/engine/hub/race/island-races-bench.spec.ts`
   (the exported island read from the disk through a stubbed `fetch`: its regions,
   props' solids, `features.json`'s walls, banks and anti-gravity walls, the traps
   left out; 7 AIs, 2 laps at 150 and 200cc, 2 carried back at most: today none, on
   Circuit Tina, Frost Peak, Dédale Ninja, Jungle Volcanique and Neon Harbour; under
   1 s each).
   A kart carried back there: trace it (its place, speed, rotation, line index, road
   flag a tick) back to where it left the road; a bend its line takes too tight for
   the AIs' turning: `hug` (above).
4. What this first slice does not handle yet: a circuit whose race needs walls the
   island does not have (Frost Peak's banks are in `features.json` `walls`: fine), its
   tunnels entered by a portal (the hub's tunnel floor follows the player's kart
   only, `TunnelTerrain`; an `open` tunnel, nothing driven over it, is every kart's:
   Valhalla's two through its peak, crossing one over the other: each kart on the
   floor nearest its own height),
   water or void inside its square (the karts are put back on the line, but the dome's
   outline is the track's reach only), late squares on a deck or a roof, an arena's
   own item spots (`itemSpots`: only the rows across the line are written). Arenas are
   not races: not concerned.

### Battles on the island (`arena_battles.py`, engine: `hub/race/hub-battle.ts`)

An arena laid into the island whose spec has `island_battle` (circuits.py
`CIRCUITS`: all four, Cratère, Patinoire Glacier, Dojo Sakura and Toit Néon) has its
**Bataille** played where it lies, under a dome on its borders' top, instead of on its
map apart. Its other games (Survie, Bombe, Épidémie, Zone, Drapeau) keep their map
apart. Everything the battle needs is written offline to `arenas.json`
beside `island.json` (`island1_map.py --export` writes it after `races.json`; alone:
`.venv/bin/python tools/hub/arena_battles.py`, its self-test `--test`), in the
island's frame (circuits.py `to_island`; an arena's respawn ring may have its own share
of the floor, `island_battle` `ring`: the rink's passes inside its boards, `rinkboard`):

- `arena` (its floor's middle and radius), `spawns` ([x, y, direction]: the
  direction turned with the map, `circuit_races.py turn_direction`), `itemSpots`,
  `bases`, `music`;
- `line`: a ring of points at `RING_SHARE` (0.65) of the floor's radius, 5 px apart,
  on open ground only: where a kart taken out of the dome or the water is put back
  (the races' respawns: the battle is run as a race of the island with no
  checkpoint);
- `dome`: on the arena's borders' top, its spur road's gate shut by it: a regular
  polygon of `DOME_SIDES` (32) sides `dome_radius` px from the floor's middle
  (`DOME_RADIUS`, 318, by default), or a square of `dome_square` px half side round
  the arena's square's middle (`island_battle`'s options):
  - Cratère: a circle of 360 px, on its rim's crest (its floor open out to ~300 px, its
    inner slopes up to the crest in play: the AIs keep to the floor, the slopes past
    330 a wall of its grounds; the karts may climb them);
  - Patinoire Glacier: a circle of 380 px, on its glacier's walls' top (`rim`);
  - Dojo Sakura: a square of 292 px, just behind its walls (286 px; `yard` 292), its
    south gate shut;
  - Toit Néon: a square of 316 px round its tower's middle, on its deck's flat top: the
    deck's last point is 320 px out (the island's 16 px points), its walls falling from
    there (a dome at the parapet, 324, stood on that slope: the karts slid down against
    it, wedged); the kart comes up by the tower's main door, the climbing lanes' gaps
    are shut while it is played (no door is taken during a race);
- `nav`: the AIs' path-finding grid (racing-line.ts `NavGrid`, its 5 px cells) over
  the dome's box: each cell's ground from the arena's grounds image as a digit 0..9,
  column by column, the cliffs (game.service.ts `cliffCells`, ported: two samples a
  step apart over the cell and 3 px round it differing by more than the step) and
  everything out of the dome walls or within `DOME_MARGIN` (12 px) of them (the AIs
  kept off the dome where it stands over open ground); its corner on the island's
  multiples of 5 px (the same cells whatever the dome); 117 x 118 (Dojo) to 153 x 153
  cells (Patinoire), ~14 to 23 kB.

`check_island.py` (`island battles`): `arenas.json` up to date, its starts, item spots
and bases inside the dome and on open cells, 8 starts, its ring nearly whole.

The engine: `hub-arena-data.ts` decodes an entry into a `HubArena` (its battle as a
`HubRaceCourse`: the starts its grid, the ring its racing line, no checkpoint, the
dome its mini-map's outline); `HubService.startBattle` launches a `HubBattle` (a
`HubRace` subclass: its physics, falls, magnet and dome kept; the battle's rules of
game.service.ts: hearts, knock-outs, the end after `BATTLE_END_DELAY`, results with
hearts; the AIs of `ai/battle-ai.ts` on the grid). The hub's page sends the arena's
choice there when the game is « Bataille » and the arena is in `arenas.json`.

The bench (`arena-battle-bench.spec.ts`, `BATTLE_BENCH=1` prints the figures,
`BATTLE_DEBUG=1` the AIs stuck or carried back, with their goal): each arena's battle,
8 karts all driven by the AIs, 3 seeds, on the exported island and on its map apart;
on the island, every seed: 6 hearts lost a minute at least, 15 objects a minute, a
first K.O. before 100 s, 8 karts carried back at most, no AI stuck, no kart out of the
dome, its starts and boxes in it. Today 8.5 to 23.8 hearts lost a minute on the
island (8 to 21 on the maps apart); Patinoire Glacier's AIs carried back 3 to 6 times
a battle, wedged on its boards (as on its map apart).

Still to do: playing it together online; Patinoire Glacier's slippery ice on the
island (its map apart's weather grip, 0.4, everywhere; on the island the grip is the
island's weather's there); for the other
games: their `ArenaMode` (arena/*.ts) on a `HubBattle` (an `ArenaHost` from the hub:
its scene, `knockOut`, `spin`, the dome as the floor).

### The indoor races' buildings (`race_buildings.py`)

The races held indoors get a building at their site (BUILDINGS: site -> type, scale %),
the race's arch (`hub-markers.ts`) left over the road in front of its door: Usine de
robots, Labo Toxique, Station orbitale (its launch base) and Soirée de Gala. The
outdoor circuits and arenas get none. `place_props` calls `place_race_buildings` after
the crystal waste, before the banks are shaped again (no random numbers). Each building
faces away from the roads leaving its site, its front (+y) FRONT px from the site
(TURNS tried in turn if the footprint plus MARGIN meets water, road, lava, a circuit or
a taken cell); the ground is flattened under it (median), two rings blending in. Types
(in LANDMARK_TYPES, solids in `island.ts`, trails' OBSTACLES):

- `factory` [48, 30]: steel hall, sawtooth roof, rolling door, two chimneys, a giant
  orange industrial robot on the roof;
- `toxiclab` [46, 26]: concrete block, green-lit slits, blast door, two glowing tanks;
- `launchbase` [18, 20, 26] (two pads at ±26 along x): domed control building, dish, a
  rocket by its red gantry;
- `galapalace` [50, 26]: cream palace, lit windows, gilded dome, a portico under a
  pediment, a red carpet out to the road, two searchlights sweeping the sky at night
  (SPINNING).

Today: robot-factory (6 063, 16 729: still laid, then taken away by `robot_factory.py`,
so that the props drawn at random round it stay where they were), toxic-lab (11 725, 17 953), orbital-station
(25 348, 16 620), gala (8 962, 15 245).

### The sites' arches kept clear (`arches.py`)

The engine draws an arch over the road at each race and arena site (`hub-markers.ts`
`arch`, across the road `roadAt` picks). `export` calls `clear_arches` last, just
before the files are written (no random numbers). Every prop in an arch's passage is
removed: a box PASSAGE_SIDE (22) px beyond its pillars across the road and
PASSAGE_ALONG (48) px along it, but the ground's own pieces (FLOOR_OK: Visite Urbaine's
paving, the bridges' decks, Toit Néon's façades) and the birds. `road_at` mirrors
`roadAt` (a road through the site wins over one ending there, a circuit's over the
island's, within 120 px). Sites with no road within reach, on a circuit's road (its
start line) or entered by a pad have their passage left alone; every arch's pillars,
the circuits' starts' too, are cleared all the same (a prop's trunk within PILLAR_KEEP,
12 px, of a pillar's axis: today a `nordprop` at Valhalla's start, a fern at Jungle
Volcanique's). `roadAt` turns the arch of an arena with no road near toward the nearest
road (its spur road's end).

The arches put back on their road (`ON_THEIR_ROAD` / `SITES_ON_ROAD` in
island1_map.py): where the road through a site meanders off the site's point, or the
site is where two roads meet, the arch goes to the nearest point of the road's
centreline, slid along it (4 px steps, up to ARCH_SLIDE 160 px) until both pillars are
PILLAR_CLEAR (16) px beyond the half width of every other road; island.json's site is
that point, the dressing gets it as `arch` (Visite Urbaine's boards, Toit Néon's spur
road, the gala's forecourt, Retro City's course and start line). Today: Visite Urbaine
(4 652, 13 482), Toit Néon's former arch (4 392, 10 481; its arch in the game stands at
its start on the deck, 4 777, 10 400, across the end of its spur road), Soirée de Gala
(8 864, 15 398; was 45 px off the road, a pillar on it), Retro City (3 662, 11 908;
was 57 px off the road at the end of the roads north and south, a pillar on the north
one: slid 48 px toward the harbour, off them) and Labo Toxique (11 734, 17 794; the site where
the gala's road meets the road to Gorge rouage, a pillar on the latter: slid 32 px
back up the gala's road). Everything else stays laid round the site's point in SITES.
`check_island.py` lists
what is left (`props_in_arches`, none allowed; today 0) and the arches against the
roads (`arch_faults`, none allowed; today 0): an arch more than ARCH_ON_ROAD (8) px off
its road's centreline, or a pillar within another road's half width plus PILLAR_CLEAR
of its centreline, a circuit's start's arch too (across its track: the island's road
running by it, its spur road joining the track there). Those kept off: Jungle
Volcanique's north pillar (24 252, 8 712) stood on the axis of the road from the
village (ROADS 7: the meanders ran it past the start, grazing the track's bend west of
it; its pillar on the grass, the road's ribbon not drawn there): `PILLAR_DETOURS` in
island1_map.py pushes that road sideways after its meander, PILLAR_DETOUR (48) px off
the pillar's axis, eased over DETOUR_REACH (420) px along it (45 px today, the rest of
the road as it was);
Valhalla's spur road ended 40 px from its arch's east pillar: its bend and end 8 and
14 px north (53 px).

### Lava Works' valley of forges (`forge_valley.py`)

The volcano's south-east foot (Lava Works' old site; its track no longer on the
island, its new site the crater's floor, see "The volcano's crater") is dressed as a
valley of forges. `export` calls
`dress_forge_valley` right after the trails (SEED + 2024; the valley's plants, CLEARED,
removed). The valley's frame: its axis the way the road comes in (AXIS_LOOK), its
centre SHIFT px past the site, an ellipse HALF_LENGTH x HALF_WIDTH px. In it:

- relief: the floor lowered FLOOR_DROP px and levelled across inside LEVEL (its height
  along the axis the floor's median every LEVEL_STEP, never rising toward the head:
  the forges stand on the floor, not perched on the volcano's flank), the flanks raised
  up to WALL_RISE px (times WALL_NOISE), faded out at the mouth (MOUTH) and near the
  circuits (CIRCUIT_FADE); the walls opened round the roads (ROAD_GAP: no fill under a
  road) and trails (TRAIL_GAP);
- ground: BIOMES `forgevalley` (« Vallée des forges », no seed). Engine: LOOKS
  `forgevalley` (black cinders, cracks), no grass, BIOME_WEATHERS, BIOME_EMBERS 0.3;
- lava (A_LAVA), one network flowing downhill: a spring on the volcano's flank
  (SOURCE), a canal down onto the floor and along its NW side into the cooling basin, a
  second branching off it past the road's end (its first point on the first canal, its
  surface there), across the floor and along the SE side into a small pool (CANALS,
  MEANDER, END_POOLS), both ending either side of the foundry; never within LAVA_CLEAR
  px of a road, trail or the site; the surface LAVA_DROP px under the (smoothed) ground,
  never rising downstream, the banks at least LAVA_BANK above it and eased down to it
  within BANK_BAND px (BANK_SLOPE: a gentle cut; the canals had sat in trenches up to
  100 px deep, flowing uphill from a head lower than the mouth);
- props: `forge` (FORGES: a brick hall, glowing vents and furnace mouth, two smoking
  chimneys; solid [32, 22]; its stone slab a floor; a landmark), on the floor beyond
  the canals, front toward the axis, the foundry at the head; `crucible` (solid 10, two
  by each forge, clear of its slab); `minecart` (rails 24 long; hue 0 with its glowing
  wagon, solid [4.2, 5], never within LAVA_NEAR px of the lava; 1 the rails alone, no
  solid: the canals' footbridges; WET_OK): a main line down the axis from the road's
  end (RAIL_FROM) to the foundry, a spur from each forge to it (RAIL_MAX); slag heaps
  (SLAG: black rocks and boulders, PROP_TINTS 4); lampposts along the road (LAMPS); any
  prop within LAVA_NEAR px of the lava removed.

Today: centre (25 296, 7 217), 477 lava points in one network, 6 forges, 12
crucibles, 60 rail segments, 24 slag rocks, 6 lampposts. `check_island.py`
(`forge_valley`) checks it: its 6 forges (outside the circuits' squares: Lava Works'
track blocks are forges too), its lava within VALLEY_REACH px one network, nothing of
it (forge, crucible, lamppost, wagon, slag) within its radius of the lava. The map's
« Forges de … » place (place_names.py) counts the valley's forges alone (a landmark
standing in the lava is the track's): it had stood in the jungle between the two.

The lava's edge is drawn cut, as a shore (chunks.ts pushLavaEdge, hub-shore.ts
lavaEdge: a facet with one or two lava points cut where the smooth share of lava
points around crosses a half, the lava flat at its surface, the bank down to it; the
far island cut halfway): before, a facet with two lava points of three was all lava,
its third point up the bank, the edges drawn in teeth (the valley, the crater, Lava
Works' lake).

### Dédale Ninja's hidden village (`ninja_village.py`)

Dédale Ninja's castle is laid into the island just south of here (see "Circuits laid into
the island"); its former site (6 021, 3 686, on the sakura hills), the crossroads its
spur road leaves from, is dressed. `export` calls `dress_ninja_village` after Lava
Works' valley (SEED + 2026; plants and small things under its pieces removed). Its
frame: u along the road, v across it toward the lower side. In it:

- relief: terraces flattened to their median (YARD, GARDEN) and a low butte (COMPOUND,
  +8 px), capped at MAX_RELIEF, faded out near roads (ROAD_GAP), trails (TRAIL_GAP),
  circuits and water;
- the old small maze (MAZE_SIZE, MAZE) is gone; its random numbers are still drawn so
  every other piece stays where it was;
- the compound on its butte (HALLS): `dojohall` 2 (the hall), two pagodas (16), the
  bell pavilion (8), a torii (32), stone lanterns (`dojowall` 2);
- the training yard across the road: `ninjaprop` 1 dummies (DUMMIES), 2 shuriken
  targets, a bamboo palisade (`dojowall` 4) open toward the road;
- the koi pond (POND), its water dug one level under the garden; `ninjaprop` 4 (Dojo
  Sakura's red arched bridge) across it, scaled (BRIDGE_SCALE, 115-145 %) to reach the
  banks; its points a bridge's deck (`bridges.lay_walkway`, BRIDGE_FLOOR along the
  arch), its rails solid (WET_OK); reeds and lilies off the bridge's way;
- `watchtower` (TOWERS, 5, the last by the maze's gate; a lantern lit at night; solid
  [7, 8]); cherry trees (SAKURA).

`ninjaprop` variants: PARTS bits 1, 2, 4; SOLID_VARIANTS (the footbridge: its rails
only); the footbridge's geometry lowered by its crown (`LowPolyBuilder.lift`).

Today: relief -15 to +29 px; 18 bamboo sections, 6 lanterns, 1 hall, 2 pagodas, a bell
pavilion, a torii, 9 dummies, 3 targets, the footbridge at (6 415, 3 776) (scale 145,
35 deck points, floor 233 to 250 px), 5 watchtowers, 16 cherry trees, 16 reeds, 6
lilies; the pond 73 points.

### Forêt Potage's forest and pot on its circuit (`potage_forest.py`)

`export` calls `dress_potage_forest` right after `dress_soup_forest` (SEED + 2730):
the great soup pot (`soupprop` 1) on the level top of the knoll in the loop's middle
(9 409, 7 115), its ladle toward the start, 4 heaps and a ring of 11 small toadstools
round it, no tree within POT_CLEAR 200 px (no giant within 330); giant carrots and
broccoli trees over the circuit's square and OUT 260 px round it (forest biome only),
in three sizes by their scale (TIERS: 46 giants 240-330 %, 170 big 160-230 %, 400
medium 95-160 %; no new type), the circuit's own (its map's sprites) grown where they
stand. Never within TRACK_KEEP 20 px (and their foot) of the track's edge, nothing
over 170 % within 60 px of it, nor on the anti-gravity section (its wall and 10 px),
within SITE_KEEP 150 px of the start, ROAD_KEEP 64 px of the island's roads, 36 px of a
trail. Today: carrots 28 -> 388, broccoli trees 29 -> 275 (within 380 px of the
square), 178 plants removed under them; `soupprop` 717 in all (MAX_PER_TYPE 12 000).
To see: (9 409, 7 345) rotation 180 (the pot), (9 766, 7 300) rotation 8 (the forest
along the track), (8 905, 6 745) rotation 132 (the anti-gravity corner).

### Forêt Potage's lamps, walls and other vegetables (`potage_lights.py`)

`export` calls `dress_potage_lights` after `dress_potage_forest` (SEED + 2740), with
the one new type `potageprop` (last of PROP_TYPES; hub-props.ts `potagePropParts`, 7
variants in one model, ~2 230 vertices; SOLID_VARIANTS; check_island.py
ON_ROAD_VARIANTS for its pumpkins and walls at the track's edge): giant leek lamps (1)
every LAMP_EVERY 300 px along the lap, one side then the other, LAMP_OUT 98 px from
the centerline, their lit bell toward the track; gourd lanterns on a gallows (64)
between them on the other side and 4 round the pot; their light on the ground at night
one box of the glow map (`light_layer`: the 20th light, check_island.py GLOW_LIGHTS;
Valhalla's crater's the 21st),
brighter than the other lights (LIGHT_MAX 1.0 for GLOW_MAX 0.55) and tight (LAMP_LIGHT:
strength 1.1, spread 2.8 cells): a green-yellow pool ~65 px round under each bell, half
as bright on the centerline, the track dark between two lamps;
log walls (16; one in WALL_WHITE 3 painted white, 32; three thick logs between two
dark posts, 18 px high), solid, WALL_OUT 59 px out:
round the outer side of WALL_CORNERS and along WALL_RUNS; cabbages (4, CABBAGES: three
sizes), leeks without a lamp (2), pumpkin clumps (8, not solid) at the track's edge.
None within ZONE_KEEP of the anti-gravity section, SITE_KEEP 150 px of the start,
SPUR_KEEP 80 px of the spur road, POT_CLEAR 215 px of the pot (but its lanterns). Today:
12 lamps, 14 lanterns (26 lights), 41 wall sections (13 white), 76 cabbages, 30 leeks,
46 pumpkin clumps; 15 vegetables and plants removed under them. To see: (9 790, 7 330)
rotation 150, (9 080, 7 500) rotation 290; at night `H.clock.force(23)`. In the
game, fireflies drift over the circuit's square from dusk to dawn whatever the weather
(hub.service.ts LUSH_FIREFLIES: the weather's `fireflies` particles, at least this
dense on a `lush` decal and LUSH_REACH px round it; none by day). They gather round
the leek lamps' bells and the lanterns' gourds, so along the track (hub-particles.ts
`gatherAt`: a firefly within LIGHT_PULL 220 px of a light is drawn nearer to the
nearest one, at 0.3 of its distance next to it, where it is at 220 px and half way
to the next light, so none jumps; away from every light one in three only is drawn).
The pool's own points moved, no other mesh: at (9 790, 7 330), 25 lights within 960
px (looked up among the regions' props every 160 px driven or 2 s, island.ts
`propsNear`), 187 fireflies, 106 lit at a time, 61 of them within 100 px of a light
(39 of 92 with a 130 px pull, spread evenly before).

### Forêt Potage's soup kitchen (`soup_forest.py`)

Forêt Potage's track is laid into the island north-west of here (see "Circuits laid
into the island"); its former site (10 322, 7 987, the crossroads of the roads to
Valhalla and to Frost Peak) is dressed after its map (giant carrots, red toadstools,
broccoli trees, the soup they end up in). `export` calls `dress_soup_forest` after the
countryside's landmarks (SEED + 2035; plants under its pieces, CLEARED, removed).
Everything within REACH (1 100 px):

- relief: a low mound west of the site (HEARTH, HEARTH_TOP, HEARTH_RISE, HEARTH_FOOT)
  and the garden's plot flattened (GARDEN), capped at MAX_RELIEF, faded out near roads
  (ROAD_GAP) and trails (TRAIL_GAP), never on water;
- the great soup pot (`soupprop` 1, POT_SCALE, a landmark) is no longer here (`pot`
  False: on the circuit, `potage_forest.py`; `hearth_light` finds it there, the glow
  map's fourth box): a giant broccoli tree (OLD_HEARTH_TREE 300 %) on the mound, the
  heaps of vegetables (`soupprop` 8, HEAPS) and the ring of the forest's `mushroom`
  (TOADSTOOLS) round it;
- giant carrots (`soupprop` 2) in CARROT_ROWS on the plot, SITE_CARROTS by the arch,
  WILD_CARROTS in the forest;
- giant broccoli trees (`soupprop` 4) in GROVES round the crossroads.

`soupprop`: PARTS bits 1, 2, 4, 8; SOLID_VARIANTS; FOOTING_VARIANTS (the pot); a
landmark; the leaves and crowns sway (SWAY). Today: relief -4 to +13 px; mound at
(9 891, 8 007), top 96 px; 4 heaps, 34 carrots (8 wild), 20 broccoli trees (the
mound's giant one), 28 toadstools; 32 plants removed. To see: (10 080, 8 150) looking north-west (rotation
235).

### Valhalla's hall of the fallen (`valhalla_hall.py`)

Valhalla's track is laid into the island south-west of here (see "Circuits laid into
the island"); its former site (11 756, 3 482, on the taiga's edge) is the corner where
the road from Dédale Ninja ends and the road down to the Forêt Potage starts.
`dress_valhalla` dresses it after its map (runes glowing blue, spectral trees; an
original Norse legend). The export calls it after the soup kitchen (SEED + 2034; plants
under its pieces removed). Pieces placed in the map's axes, px from the site:

- relief: terraces for the compound, the thing's ring and the ship's yard, a low butte
  under the hall (+14 px), at most MAX_RELIEF (tanh), never within ROAD_GAP of a road,
  TRAIL_GAP of a trail, the water or a circuit;
- `longhall` (PARTS, SOLID_VARIANTS, a landmark): 1 the great hall, half 17 x 37
  (tarred planks on a plinth, shields, dragon-headed bargeboards, doors open on the
  fire, glowing at night), north of the site; 2 the longship on rollers, its room
  half 10 x 34 (valhalla_hall.py SHIP_HALF), its solid its hull (`LONGSHIP_HULL`),
  beached between the roads;
- `nordprop` (one variant each): 1 runestones (RUNE_GLOW), 2 braziers, 4 shield racks,
  8 palisade sections (24 units, SECTION px), 16 the gate (driven through, solid
  `[1.8, 1.8, 11]`), 32 spectral trees. The palisade rings the compound; an avenue of
  runestones to the gate; the thing's ring of 9 runestones round a brazier;
- footings: `longhall` in FOOTING_VARIANTS, the hall in PLINTHS.

At night the braziers light the snow (`brazier_light`, BRAZIER_TINT, BRAZIER_POWER,
BRAZIER_SPREAD, a box BRAZIER_PAD cells wider).

Today: the hall (11 826, 3 032), the gate (11 826, 3 217), the ring (12 056, 3 592),
the longship (11 416, 3 752); relief -30 to +45 px; 36 plants removed; 2 `longhall`,
77 `nordprop` (16 runestones, 9 braziers, 5 racks, 32 palisade sections, 1 gate, 14
spectral trees).

### Valhalla's crater (`valhalla_crater.py`)

A player's idea: « Valhalla : dans un cratère, invisible de loin, accès par un tunnel
des enfers ; dedans, du relief et de vrais précipices, une autre teinte d'eau, et
l'anti-gravité pour rouler sur les parois du cratère. » `circuits.py`'s `_stamp` calls
`lay_crater` in place of the square's blend (`_ease`) for a spec with `crater`: the
square's points and those OUT (480) px round it (SEED + 2800: a noise read at each
point's place, the same whatever the window). As Forêt Potage's relief
(`forest_relief.py`, its `lap_profile`): level across the track, through each corner
and on the starting grid.

- `profile`: the track's height along the island's lap (a figure of eight on two
  levels, `detour` below): 0 on the grid, up to the high level (+64 px) from the
  banked south-east corner over the high passage to the north side, down the
  north-west arc to the low level (-24 px) on the west side, level over the low
  passage, up the last ramp to the grid: 88 px of relief, 22 % at the steepest (the
  west descent 21 %, the last ramp 14 %); level through each sharp corner
  (`forest_relief.py` lap_profile: the lap's two wide arcs, 110 and 300 px, are no
  corners).
- The pit: inside the track's loop and its notches (the centerline's convex hull) the
  ground falls over CLIFF (40) px beyond the road's shoulder (28 px, level) to a lake
  LAKE (70) px under the circuit's 0: drops of 46 to 134 px, 1 596 water points
  (only where the pit holds water: a hollow too narrow to reach the lake's level,
  the foot of a notch's causeway against the hull's side, stays a ledge eased into
  the track over LEDGE_EASE 140 px: a dry trench there trapped the kart). The hull
  is still the race's ring's (the crater's shape, its wall where it was); where the
  island's lap leaves that ring (north-east, south-west: « maintenant c'est un
  gouffre ») no ledge is left along the hull: the pit there wherever the hull's
  nearest point is itself off the lap's shoulder, the lake up to the wall's foot (no
  water up the wall). The
  lake is the island's water: a kart driving off the edge falls in and is put back on
  the track, as in the race's void. Its tint is its own: `lake_tint`, island.json's
  `waterTints` (hub-water.ts: a spectral green inside the square, glowing a little at
  night; one more uniform, no other shader).
- `peak`: a rock peak in the lake's middle, its top level (206 px over the 0, 108 px
  round: the hall's; that high so that the hall's stone footing, 87 px deep, stays
  over the high tunnel's vault: at 128 px it stood in the tube), its flanks sheer
  (140 px round at its foot) and uneven: the lap's two tunnels under it; `stacks`:
  three lone rocks in the lake.
- The wall: outside the hull, a ledge (LEDGE 30 px beyond the shoulder), then the
  rock rising WALL (160) px across to the crest, CREST (250) px over the 0 (uneven:
  CREST_ROUGH 42 px, a ridged crown; its foot wandering WANDER 18 px), level over TOP
  (30) px, falling back to the island's own ground over OUTER (240) px. The island's
  roads keep their ground (ROAD_CLEAR 36 px, eased over ROAD_EASE 90 px: the road down
  to Forêt Potage runs along its east foot). Up to 330 px over the island's ground:
  from outside, a ring of rock with snow on top, nothing of the circuit over it; on
  `far.bin` too (the highest point round each of its points).
- Biomes: the crater's own inside up to the crest (`helcrater`, the island's 20th:
  dark cracked slate, `hub-ground.ts` LOOKS, its weathers `hub-weather-catalog.ts`),
  `rock` outside where the wall stands a third of the way up at least, `snow` over
  SNOW_FROM (0.62) of its height (3 970 points), the island's own below.
- Kept as laid: `fin["keep"]` (the softened steps, the streams), `fin["banks_kept"]`,
  `fin["ring"]` (no half tunnel); no lone point more than DESPIKE (48) px off its
  neighbours' median (check_island.py's spikes: 60). `natural_heights(fin)`: the
  heights without it, for `landmarks_country.py`'s hilltops (the ruined castle at
  (11 840, 5 984) is no longer the highest point within 976 px: it stays where it
  was).
- The hub's ground has no walls of its own (a kart climbs any slope):
  `crater_slopes` writes the ground steeper than CLIMB (0.8 px per px) off the roads
  to features.json's `slopes` (a mask of 8 px cells over the square and OUT px round
  it: 25 100 cells), `hub-features.ts` stops a kart climbing them, as Frost Peak's
  banks. Driving off a cliff is not climbing: the kart falls.
- The anti-gravity corner on the wall itself (a player's request: « rouler en
  anti-gravité sur la paroi du cratère elle-même, pas sur une rampe ajoutée »; its
  zone's `wall`): no ledge left behind the curled road. The rock rises from under the
  road's top edge (`circuits.py` `zone_wall_foot`: the sheet's cross-section, flat up
  to u0 then a quarter pipe; the rock's foot ZONE_WALL_GAP 9 px under the top edge at
  ZONE_WALL_SLOPE 3 px per px: 15 px from the centreline where the bank is whole, out
  past the curbs where it is still flat, drawn away past its two ends), the crater's
  wall brought in to it round the corner (up to 150 px), as steep at its foot as the
  road is curled. `flatten_zones` and `check_island.py` level and check its level part
  only (`zone_cells`); its decal has no ground of its own on the rock (its colours
  kept: the curled road's mesh reads them); no ribbon of the road under it
  (`stamp_circuits`: the road's evening would level the rock); the rock past its curbs
  in the `slopes` mask. In the engine (`hub-antigravity.ts`): the karts' ground all
  across a `wall` section is the ground under its centreline (`overlay`, as the
  climbing lanes': the physics stays flat, the rock under the unfolded road counts
  for nothing), its neon lines in its own colour (`neon`).
- The island's own lap (`detour`, `courses`, `lap`): see `valhalla_detour.py` below.

`python tools/hub/valhalla_crater.py [out.png]` draws the relief alone in seconds. To
see: (11 090, 4 470) rotation 0 (the start), (10 693, 5 122) rotation 180 (the high
causeway, the hall), from outside (11 900, 4 900) rotation 270.

### Valhalla's gate: the tunnel of the underworld (`valhalla_gate.py`)

The only way in. The spur road no longer cuts the wall (without `crater.tunnel` it
does: the wall cut down to the 0 along it, GATE_HALF 40 px flat, its sides at 1.3 px
per px): it is bored under it, a tunnel as Frost Peak's pass's (`tunnels.py`, its
constants and its flags; island.json's `tunnels` has four, the last two Valhalla's
lap's through its peak, `valhalla_detour.py`), straight and level at the
circuit's 0. No random numbers. In three steps:

- `shape_gate` (with the crater): the portals where the wall rises COVER (56) px over
  the floor across the whole tube; a forecourt cut down to the floor out of each; the
  ground over each portal capped at its headwall's top; the island's road flag
  cleared under the wall.
- `gate_roads` (right after the circuits are stamped): `data["roads"]`' spur becomes
  the outer approach alone, straight from its junction to the outer portal's apron
  (ROADS as it was: the relief round it and the other roads' meanders unchanged).
- `lay_gate` (after `lay_tunnel`): the tube's points and the portals' strips flagged,
  kept by the softened steps and the streams; the inner approach a road of
  island.json (after the trails; not given to the signposts); the portals (`tunnel`,
  variant 2) and the sections (`tunnelsection`, variant 2, every other one with 4).

Today: (11 510, 4 324) to (11 202, 4 332), 308 px bored at 90 px, the wall 59 to
250 px over it, forecourts of 184 and 117 px, 7 sections. In the engine `tunnel` and
`tunnelsection` are drawn in variants (hub-props.ts `tunnelParts`,
`tunnelSectionParts`, one model in two looks: `TunnelLook`): the pass's masonry, or
(bit 2) the underworld's dark rock, a dragon's head over the mouth, horns, skulls,
runes and braziers burning green (`helGate`); a section's bit 4: a green rune on each
wall and an ember under the crown (dark inside, green glows). To see: (11 640, 4 321)
rotation 271 (the outer portal).

### Valhalla's track's stone (`valhalla_slabs.py`)

The track kept its race's ground on the island (its map's blue rune slabs, pixel
art); it now has dark stone of the island's own, after the crater's illustration
(`docs/nuit/retours-2026-12-08/valhalla-reference.png`). The race is unchanged (its
map `src/assets/img/maps/valhalla.png` is not written). `decal_image` (circuits.py)
calls `slab_ground` for a `crater` circuit, in place of its map's colours; nothing is
drawn at run time and no image is kept in the repository (the stone is drawn at each
export, ~7 s).

- It follows the track as the tool gives it, no place of its own: the centerline
  (`_centerline`), the road's half (`road_half`: the decal's alpha, unchanged) and the
  starting grid (`start_grid`). Its random numbers by position (`local_random.py`,
  SEED + 2860, passed by `export` to `decal_image`): moving the track moves the border
  and the line with it, the flagstones away from the change stay the same.
- Flagstones: the cells of a jittered grid of sites (SLAB 30 px, Voronoi: polygons,
  the island's low-poly look), 5 flat anthracite shades (53 to 92, a little cold, a
  little paler than `helcrater`'s rock: no change to the biome), a slow noise over
  them (WEAR), joints 2 px wide (JOINT_SHADE), a thin bevel inside them lit from the
  north-west, a crack across 14 % of them.
- Runes: 11 % of the flagstones whose site is 9 px inside the border at least carry
  one glyph of 10 (GLYPHS: straight strokes, 15 px high, turned by eighths), a dark
  groove, a blue-green core (RUNE, near the anti-gravity section's `zone_neon`), a
  faint halo on its own flagstone.
- Border: the road's last 8 px either side, paler dressed blocks 22 px long along the
  track (along the arc round a corner's outer side), 13 % of them dark with three
  small glyphs.
- Start line: two rows of 6 px black and white squares across the road, 20 px ahead of
  the grid's first row, between the borders (as `tools/build_circuits.py` draws the
  race's, but across the grid's own way). The grid's white boxes are painted over the
  stone by `decal_image` as before (`check_grids`).
- The anti-gravity section (`_paint_zones`): its road a deep blue-green on this
  track (`zone_road` in its spec, Circuit Tina's blue by default) and, on a `crater`
  track, mixed in smoothly at its ends with a slow noise for its shades (no dither,
  no 4 px blocks); its neon lines, chevrons and curbs as before.
- Drawn 3 times finer than the decal (AA) and averaged down, a texel a map px as the
  other circuits (1 280 texels a side, the same place in the atlas: no more texture
  memory). The decal's entry is `smooth`: `hub-decals.ts` reads it between its texels
  (the streets' way: 4 reads instead of 1, inside its square only), smooth lines
  instead of the texels' stairs.

`.venv/bin/python tools/hub/valhalla_slabs.py [out.png]` writes a preview of the
track's ground on the crater's rock without the whole export.

### Valhalla's own lap: a figure of eight on two levels (`valhalla_detour.py`)

A player's drawing after racing the first island lap (one bridge, one tunnel:
`docs/nuit/retours-2026-12-08/valhalla-trace-en-8.png`): « on avance, on a un virage
antigravité, on passe un pont et un tunnel pour traverser le piton, au bout on tourne
à gauche et ça descend plus bas, on tourne ensuite pour repasser un pont et un tunnel
sous l'autre tunnel, ensuite on passe un pont qui nous remet proche de l'arrivée et on
monte une pente pour se remettre au niveau du sol. J'ai agrandi la zone de gouffre ».
On the island only (`circuits.py`: the spec's `detour`; the race on its map apart
keeps its ring: nothing of the 16 races changes).

`detour` is the whole lap: `lap`, its vertices (map px, a closed loop in the lap's
direction; a third number rounds that corner by an arc of that radius: `_lap_vertices`),
and `passages`, its straight ways across the lake and through the peak, each from one
vertex (`leave`) to the next (`back`), level at `floor`. From the grid (north-east
corner, heading south): the east side up to the high level, the banked south-east
corner on the wall, the south side to its middle (the ring's own vertices so far, its
east one rounded); **the high passage** north (map (960, 576) to (128, 640), floor 64:
island (10 687, 5 120) to (10 623, 4 288), 834 px); left on the north side, down the
north-west arc and the west side (a line of its own, 30 to 50 px inside the ring's
hull) to the low level; round an arc of 110 px into **the low passage** east (map
(738, 945) to (476, 298), floor -24: island (10 317, 4 897) to (10 965, 4 636),
698 px, 22° north of east), under the first in the peak; left up the last ramp (24 px)
to the north side, round an arc of 60 px onto the ring's north side and its
north-east corner, the grid. 4 263 px (the ring: 3 700). On the island: the high level
154 px, the start 90, the low level 66, the lake 20.

- The relief (`valhalla_crater.py` `courses`, `crater`, its `lap`): the track is the
  lap on the ground (not over its passages between their abutments); the stretches of
  the race's ring the lap leaves are the lake (see the crater, above); the lake comes
  nearer the track's edge beside the passages (SHEER 110 px: the shoulder 8 px for
  28); before each portal the peak is cut down to the deck (COURT_HALF 64 px) and
  shaped round it as the gate's (`tunnels.py`'s numbers). A passage's `spur` (from,
  to: px from the peak's middle): its portals stand at the end of a spur of rock out
  of the peak's foot, as high as their headwalls (SPUR_SIDE, SPUR_BEHIND: the rock
  rises sheer behind them), so the peak's top, far over their floor, is left whole
  for the hall (without it the headwalls' caps cut a trench across the top). The
  lake's points and the lower half of the fall to it within DECK_HALF (74) px of an
  axis are the bridges' decks (the island's bridges': both bits, the kart rolls on
  their height, the water drawn under them); where two passages' strips meet round
  the peak each point is the nearer one's. The two floors LEVELS_APART (72) px apart
  at least: here 88 (the lower tube's vault ~47 px, 41 px of rock).
- Its road (`detour_road`, `decal_image`, `_track`): the road's flag within the
  road's half of the lap on the ground, on the bridges (between the railings) and
  before the portals, nowhere else (the race's ring's own road flag is not read); the
  track's stone along the lap (`valhalla_slabs.py`), none on the planks nor in the
  tunnels; two ribbons, one for each stretch on the ground from a passage's last
  bridge to the next one's first (none under the planks), the first cut a sample
  short of the banked corner either side (`stamp_circuits`: the roads' evening, a
  band beyond the ribbon's edges, off the rock).
- `lay_detour` (right after `lay_gate`; no random numbers): for each passage, the
  tube's points and the portals' strips flagged, kept by the softened steps and the
  streams; the portals and sections the gate's (the underworld's look); the spans
  (`valhallaprop` 128, hub-props.ts `helBridgeSpan`: planks as wide as the track, a
  low railing each side that stops the kart, island.ts SOLID_VARIANTS, a trestle of
  two tall posts down into the lake; 48 px each, drawn level, a little onto the rock
  at both ends); no section's middle within CROSSING_CLEAR px of the other
  passage's axis (one more section then).
- Two heights at the same place (`hub-tunnels.ts`): the tunnels are `open`
  (island.json's `tunnels`: nothing drives on the peak over them, so any kart in a
  tunnel's band is on its floor, a race's AI karts too) and cross in the peak. The
  terrain is asked by place only, so the hub tells it whose ground it is asked for
  before each kart's step (`attend`: the kart's height; `HubService.applyActions`,
  `updateHeight`, the race host's `push` and `settle`): where bands overlap, the
  floor nearest that height, its lane and its walls. A kart has been on its floor
  since its portal, so that is the tunnel it came in by; nothing lets it change
  (88 px apart). A kart put down on the racing line (a fall, the magnet, a swap) is
  on the tunnel it faces along (`attendAlong`, the race host's `resetHeight`). Two
  karts LEVELS_APART (40) px apart in height don't bump (`hub-race.ts`,
  `kart-bumps.ts` `apart`). A tube's props stand on the floor of the tunnel whose
  axis they are nearest (`tunnelFloorAt`). Out of the portals the island's own
  ground (the bridge's width, the portal's wing walls); no named place of the
  notebook. In a race the tubes count as road (`HubRaceHost.isRoad`).
- Finishes (the player's captures, `valhalla-pont-barriere.png`,
  `valhalla-tunnel-jour.png`, `valhalla-piton-creux.png`). A prop's scale is its
  whole model's, so: each bridge's spans are fitted to it (`detour_courses`: from
  the portal's apron, DECK_APRON 14 px onto it at most, to DECK_ONTO 2 to 14 px
  onto the ground; as many spans as end nearest their own 48 px, drawn within
  DECK_FIT 12 % of it: today 2, 4, 2 and 2 spans at 98, 100, 100 and 90 %), their
  railings and their solids ending with their planks (whole spans stood out up to
  50 px over the road); the tubes' sections are drawn at 100 %, the first and the
  last flush with the portals' faces, the others evenly between, a little into one
  another (drawn shorter to fit they were narrower and lower: a slit of daylight
  between tube and portal). Under each portal the spur's end is no ground (the
  strip's facets left out for the mouth, the deck before it drawn as the water
  under it): a rock footing there (`valhallaprop` 256, hub-props.ts `helRockFoot`:
  a core, leaning buttresses, fallen blocks down into the lake; laid FOOT_OUT 24 px
  out of the face, on the deck, with the portal's rotation; not solid). The peak's
  and the spurs' foot stands in scree (`valhalla_crater.py` TALUS: ledges of 9 px
  up to 38 px over the lake, 62 px round, uneven, SEED + 2870; none within 86 px
  of a passage's axis: under the low decks at most), the spurs' sides bulge
  unevenly (SPUR_BULGE). A kart fallen on the scree is off the road: carried back.
- No way to be stuck at the bottom (a player's bug: the scree and the wall's foot
  are dry ground nothing drives back up from). `crater_pit` (`valhalla_crater.py`,
  `crater`'s `gulf`) writes features.json's `pit` for the circuit: a mask of PIT_CELL
  8 px cells over its square, the ground PIT_FALL 0.04 of the way down the fall to
  the lake and beyond (from there the fall is too steep to climb, `crater_slopes`;
  at 0.35 a kart stood on it under the last ramp, neither put back nor able to
  drive up), the lake, the scree, the lone rocks, the wall's foot; never the road,
  the decks, the rock before the portals nor the tunnels' bands; grown by 2 cells
  (the slivers of ground along the decks' edges, the decks' sides beyond their
  railings) but within PIT_LANE 62 px of a passage's axis or PIT_ROAD 12 px of the
  road's edge; the road's edge and the grid PIT_CLEAR 4 px clear of it at least
  (asserted). Checked in the game on its 8 px cells: none of dry ground out of the
  mask from which the road can't be driven back to (0 of 25 600), none of the mask
  within 46 px of the racing line, none on the gate's road. In the engine (`hub-features.ts` `pitAt`, a live group's mask): the
  hub takes a kart on the ground there (not in a tunnel's tube) as fallen in the
  water: driving about, back on its last safe place after the usual second (kept
  SAFE_CLEAR 24 px off the gulf, with its height: its floor where the tunnels cross);
  in a race, `HubRaceHost.isWater` says so too: back on the line before its next
  checkpoint, AI karts as well.
- Last leftovers. A turquoise streak down the cliff under a bridge's end: the
  track's decal (its border's rune blocks) drawn down the sheer facet between the
  bank and the deck's points, which reach round the abutment's corners: the decal's
  ground (`detour_road`'s second mask) stops DECK_TRIM 14 px before each deck and
  DECK_BESIDE 22 px from any of its points; the planks DECK_ONTO 12 to 20 px onto
  the bank cover the bare rock. Driving about, the last safe place is never taken on
  a bridge (`hub.service.ts`, ATTR_BRIDGE): a fall from one puts the kart back on
  the ground before it, or in the tunnel just left, at its height. The carved runes
  glow faintly at night (`circuits.py` `rune_spots`: a spot of the glow map for each
  16 px square of the decal holding RUNE_LIT pixels of the runes' colour, 78 today,
  strength 0.3 for a brazier's 1.0, spread 0.8 cell; in the crater's own light box).
  The mist lighter near the track (`valhalla_decor.py` MIST: 190 to 360 px from the
  centreline, 180 to 300 %: 12 sheets for 28, on the lake).
- After 0.1.15 (a player's bug: put back while still on the cliff's top). The `pit`
  mask was drawn from the crater's numbers alone, grown by two cells, while the
  island's ground has a point every 16 px: the fall's top is where those points put
  it. `crater_pit` now reads the island's heights as exported: but the lake's bottom
  itself (water, scree, rocks, and the decks' sides beyond their railings, over the
  void: `bottom`), a cell is in the gulf only where the ground is PIT_DROP 10 px
  under the track at its middle and PIT_BRINK 6 px at its highest corner; the
  track's height there the lowest within PIT_NEAR 60 px more than its nearest point
  (on a slope the track further down is no higher). Swept along the racing line,
  walking across both ways while the ground stays within 6 px of the track's height
  (to the railings on a deck): 847 cells of the mask reached before, 5 after, all
  beside a bridge's end. Driving
  about, the last safe place is not taken in an `open` tunnel nor SAFE_PORTAL 60 px
  out of its portals either (`TunnelTerrain.openNear`): a fall from a bridge behind
  a tunnel puts the kart back on the bank before the passage's first bridge. The
  track's stone and the planks meet at the eight bridges' ends: the decal stops by
  the island's own squares with a deck's point at a corner (`detour_courses`'
  `_DECKS`, DECK_CELL, DECK_EDGE: the sheer facets are all in them), in place of a
  margin round the decks, and the planks reach DECK_ONTO 20 to 26 px onto the bank.
- After 0.1.17. A strip of bare rock showed between the stone and the planks at the
  bridges' bank ends (1 to 18 px: the squares stand out of the deck as the island's
  grid has them): the planks now reach past the last of those squares across the
  lane (`bank_reach`: DECK_SEAL 42 px each side of the axis, PLANKS_OVER 2 px more),
  33 to 45 px onto the bank, their spans still within DECK_FIT; the line, the decks
  and the stone unchanged. In free driving, a fall from a bridge behind a tunnel put
  the kart back on the bank before the passage's first bridge: the last safe place
  on a passage (a bridge, an `open` tunnel, SAFE_PORTAL round its portals) is now
  its axis abreast of the kart (hub-tunnels.ts `passageAxis`, PASSAGE_REACH 240 px
  past the portals, PASSAGE_HALF 40 px off it), facing along it the kart's way, at
  the kart's height: back in the tunnel or on the deck it fell from. In a race the
  fall already put it back on its level (checked again: the high bridge at 154 px,
  the low one at 66 px).
- `divider`: a low wall of rune blocks (`valhalla_decor.py`, solid) between the last
  ramp and the grid's straight, 45 px apart side by side there; a wall of the race's
  grounds too (`circuit_races.py` DIVIDER_HALF: no checkpoint's line drawn across).

Today: the high passage's bridges (10 674, 4 955) 90 px and (10 639, 4 507) 204 px
(3 and 5 spans, 134 px over the water), its tunnel (10 671, 4 909) to (10 648, 4 612),
298 px, 8 sections; the low passage's bridges (10 473, 4 834) 100 px and (10 837,
4 687) 82 px (3 and 3 spans, 46 px over the water), its tunnel (10 522, 4 815) to
(10 798, 4 704), 298 px, 8 sections. `check_island.py`: the spans among the bridges
(VARIANT_BRIDGES: level, no step), the decks left out of the bridges' height over
their water, each tunnel's cover over its own floor. Watched in the game: 7 AI karts,
2 laps (102 to 113 s), no kart carried back, every pass of the crossing on its own
floor (154 and 66 px); a fall from the low bridge and from the high one put back on
their own level; a checkpoint missed (the south bridge's driven through, the west
one's due) carried back to the way down. To see (rotation: 0 south, 90 east):
(11 078, 4 375) 8 the grid; (11 102, 5 030) 350 the corner on the wall; (10 687,
5 110) 184 the first high bridge; (10 676, 4 975) 184 the high tunnel; (10 644,
4 560) 184 the second high bridge; (10 634, 4 310) 250 the north side, the way down;
(10 166, 4 720) 0 the west side; (10 284, 4 912) 112 the low bridge, its portal under
the high bridge; (10 404, 4 863) 112 the low tunnel; (10 834, 4 690) 112 the east low
bridge; (10 963, 4 610) 188 the last ramp and its low wall.

Not handled: the race's objects are flat (a thrown one, a banana at the crossing,
reads the player's floor and hits on either level); the diff from the drawing: the
low passage runs 22° north of east (not due east: its east end needs the room north
of the grid's straight, and 72° between the two axes keeps each tunnel's portals
clear of the other's), and the last ramp runs beside the grid's straight, a low wall
between them (the drawing has it against the peak, the lake between: 215 px from the
peak's foot to the straight's edge hold a bridge and a road only that way).

### Valhalla's crater dressed (`valhalla_decor.py`)

`export` calls `dress_crater` right after `lay_detour` (SEED + 2810), with two new
types, last of PROP_TYPES:

- `valhallaprop` (hub-props.ts `valhallaPropParts`, 8 variants in one model;
  SOLID_VARIANTS; check_island.py ON_ROAD_VARIANTS and WET_VARIANTS): 1 a low wall's
  section of three stone blocks, runes glowing blue on both faces (16 model units,
  solid), 2 the same, bare (one in WALL_BARE 3), 4 a brazier burning green, 8 a post
  carved in a dragon's head, 16 a banner on its mast, 32 a dead tree white with
  frost, its roots out, 64 a fallen warrior's spirit (glowing, floating: not solid),
  128 a span of its lap's wooden bridges (`valhalla_detour.py`);
- `helmist`: low wide sheets of pale green mist, translucent, drawn with the falls'
  mist's material (no new shader), lying on the ledges and on the lake under the
  cliffs.

The hall of the fallen's own hall (`longhall` 1, 165 %) stands on the peak's level
top, its doors toward the start, two braziers and two dragon posts at its doors,
banners at its corners, runestones (`nordprop` 1) and two dead trees round its rim. The low walls (WALL_OUT 60 px from
the centerline) stand where the track's edge falls to the lake: round the outer side
of the two notches' corners and WALL_LEAD (96) px of their straights, and in runs of
WALL_RUN (4) sections every WALL_EVERY (300) px along the other edges over the pit;
the inner side of the other corners is left open (a real drop). Braziers every
BRAZIER_EVERY (290) px, one side then the other; dragon posts at the start, at the
gate's two forecourts and on the ledge's side of each corner; banners and runestones
along the ledge; dead trees on the ledges and the terraces; spirits over the lake.
Nothing within SITE_KEEP (150) px of the start, on the spur road, on the
anti-gravity section, nor within DETOUR_KEEP (78) px of the lap's two passages (the
mist MIST_KEEP 120 px further: a sheet of it before a tunnel's mouth was a pale wall
seen from inside); nothing laid from the lap's points over the passages (their
bridges, their tunnels: the peak's top is the hall's). A pair of dragon posts at
each bridge's end on the ground's side, a green glow before each of the four
portals, the `divider`'s low wall between the last ramp and the grid's straight.
Dressed along the island's lap (`track_px`). Today: 1 hall, 9 braziers, 13 posts,
9 banners, 7 runestones, 46 trees, 8 spirits, 18 + 12 wall sections, 28 mists, 57
lights.

Their light on the ground at night is one box of the glow map (`light_layer`, the
21st light, check_island.py GLOW_LIGHTS; as Forêt Potage's lamps: LIGHT_MAX 1.0): a
green pool under each brazier, a wider one before the hall's doors and before each
portal, the anti-gravity section's neon (`tina_ring.py` `zone_spots`: in its own
colour, the runes' pale blue, along its low edge alone: the rock is on the other).

In the game, over the crater's biome: an aurora every night, green, whatever the
weather (`hub-weather.ts` BIOME_AURORA: the sky's own curtains, `hub-sky.ts`, nothing
new drawn).

Today: 1 hall, 28 wall sections, 13 braziers (16 lights with the hall's and the
gate's two, and the anti-gravity section's 41 neon spots), 12 dragon posts, 16
banners, 10 runestones, 46 dead trees, 6 spirits, 43 mist patches: 131
`valhallaprop` (the bridges' 10 spans among them), 43 `helmist`. To see: (10 693,
5 122) rotation 180, (10 900, 4 330) rotation 200; at night `H.clock.force(23)`.

### Frost Peak's station on the pass (`frost_pass.py`)

Frost Peak's track is laid into the island on the slope south of the pass (see
"Circuits laid into the island"); its former site (16 343, 4 710) is on the pass, in a
shallow bowl on the road to Patinoire Glacier. `dress_frost_peak` dresses it as an
original high-altitude station. The export calls it after Valhalla (SEED + 2038;
plants under its pieces removed):

- the snow: the bowl and the station turned to the `snow` biome (SNOWFIELD; roads,
  bridges, water and circuits keep theirs), pines in it turned to `snowpine`;
- relief: a terrace for the station, a butte under the observatory (+12 px), a pad
  under the mast, at most MAX_RELIEF, never near roads (ROAD_GAP), trails (TRAIL_GAP),
  water or circuits;
- `frostpeak` (PARTS, SOLID_VARIANTS, a landmark): 1 the observatory, half 17 x 17
  (station house, domed tower, windows lit at night); 2 the weather mast, radius 3.8;
- `frostprop` (one variant each): 1 snowdrifts (no solid), 2 snow poles (no solid), 4
  lanterns (lit at night), 8 pennant lines (driven under; solid `[0.6, 0.6, 12]`), 16
  instrument shelters;
- two snowed chalets and a stone refuge (`chalet` 1 and 3), `snowpine` clumps;
- footings: `frostpeak` in FOOTING_VARIANTS, both variants in PLINTHS.

Its lanterns and lit windows warm the snow at night (`station_light`: the lanterns,
the observatory, the lodges within LODGE_REACH).

Today: the observatory (16 303, 4 220), the mast (16 533, 4 230); snow over 2 737
cells; relief -48 to +33 px; 6 plants removed; 2 `frostpeak`, 40 `frostprop` (23
drifts, 6 poles, 4 lanterns, 5 pennant lines, 2 shelters), 3 chalets, 18 snowed firs.

### The snow round Frost Peak and Patinoire Glacier (`snow_fringe.py`)

Frost Peak's square (its snow spilt round it, `spill`) and Patinoire Glacier's square
used to stop in hard white squares and blobs on the brown rock (on the map and on the
ground). `snow_fringe` (SEED + 2130; after the roads are evened and the sites listed,
before `clear_arches` and `clear_run`) makes the edge natural:

- the snow, within ZONE (60) cells of the cores (Frost Peak's square; the arena's disc
  up to its rim's crest + 16 px, the decal's; its square's corners free): a score from
  the signed distance to the snow as it was (full INSIDE 12 cells in, none OUTSIDE 14
  out), the edge moved in and out by two smooth noises (WARP: 22 cells over 18-cell
  features, 8 over 6), broken into patches (névés: noises of 3 and 7 cells), plus the
  relief: more in the hollows (the ground under its 5-cell blur) and on the flats, less
  on the steep slopes (8 to 22 px per cell). Beside a core the snow is kept over a band
  2 to 14 cells wide (a noise: no even band along a square's side); the last ZONE_FADE
  cells eased back to the snow as it was. Never the water (the snow biome's water is
  ice: `Island.isIce` unchanged), the sea, lava, bridges, other circuits nor holes; new
  snow only on `rock`, `taiga`; the snow taken off gives back the nearest bare point's
  biome. The island's pines on the new snow become `snowpine`;
- the firs (`snowpine`, Frost Peak's forest's type): DENSITY 200 per million px² (its
  forest: ~220 over its square) within 160 px of a core, thinning out to none at 760,
  in groves (a 12-cell noise, x(1 + 1.6 n)), on a jittered 44 px grid drawn by position
  (`local_uniform`); never steeper than 17 px per cell, within 34 px of a road's,
  trail's or track's edge, 20 px of water, 260 px of a site, 70 px of a building, 20 px
  of another plant, nor in a circuit's square. `clear_run` then removes any through
  Frost Peak's nets and vaults (none of them today).

Today: 6 327 points snowed, 1 643 bared, 13 pines snowed, 641 firs added (`snowpine`
572 -> 1 226, under MAX_PER_TYPE). Within 400 px of Frost Peak's square, 125 firs per
million px² (2 before), of the arena's 90 (1 before). To see: x 17 520, y 6 200,
rotation 270 (Frost Peak's east side); x 18 650, y 6 930, rotation 160 (south of the
arena).

### Neon Harbour's container port (`neon_harbour.py`)

Neon Harbour's track is laid into the island north-west of here (see "Circuits laid
into the island"); its former site (HARBOUR_PORT, 3 297, 10 854: the end of the road
from the south, by the bay west of Retro City) keeps its container port.
`dress_harbour` lays it (an original design). The export calls it after Frost Peak
(SEED + 2037; plants under its pieces removed; no relief changed). Its pieces are laid
in the shore's frame: the waterline traced from QUAY[0] to QUAY[1] px south of the
site (smoothed, QUAY_SMOOTH). Nothing on a road, trail, the city's streets
(STREET_HALF) or its buildings and furniture (KEEP_AROUND): a piece finds room round
them (JITTER) or is left out.

- `portcrane` (PARTS, SOLID_VARIANTS, a landmark): 1 the gantry crane (four legs the
  kart drives between: PORT_CRANE_LEGS; boom, cab, trolley, lights at night); 2 the
  container ship, half 10.5 x 50, on the water; 4 the warehouse, half 21 x 14 (roller
  doors, a neon sign).
- `portprop` (one variant each): 1, 2, 4 container stacks, 8 bollards, 16 floodlight
  masts, 32 net racks, 64 / 128 red / green buoys, 256 tugs (on the water), 512 quay
  sections (24 along x, flat, solid 0, a floor).
- Layout: the quay's sections along the waterline, bollards on their edge (BOLLARD_IN),
  floodlights behind; two cranes north of the site (CRANES) over the ship moored
  alongside (SHIP); the container yard behind them (YARD); warehouses with crates and
  barrels at their doors; south of the site a `pier`, tugs, net racks (NETS_SHIFT); the
  channel's buoys in pairs off the ship.
- `portcrane` 1 and 4 in FOOTING_VARIANTS and PLINTHS; both types in check_island.py's
  WET_OK.

Its floodlight masts light the quay at night (`mast_light`: sodium pools at their
feet).

Today: the cranes at (3 075, 10 581) and (3 105, 10 682), the ship at (3 014, 10 656);
6 `portcrane` (2 cranes, 1 ship, 3 warehouses), 68 `portprop` (18 quay sections, 23
stacks, 7 bollards, 7 floodlights, 3 net racks, 6 buoys, 4 tugs), 4 `pier`, 3 `crate`,
7 `barrel`; 2 plants removed.

### Neon Harbour's security fence (`harbour_fence.py`)

Neon Harbour's circuit is closed off by a chain-link fence topped with barbed wire,
with a single way in. `fence_harbour` runs last of the dressings (after
`dress_city_park`, before the glow map and the arches; SEED + 2063, nothing drawn: the
fence is regular).

- The line: INSET (12) px inside the circuit square's sides (corners (1 344, 8 192)
  and (2 880, 9 728)): its north, east and south sides, sampled every STEP px. A sample
  on the water (sea, canal, bridge) or within ROAD_CLEAR (10) px of a road is left open.
  No fence on the sea's side nor along the canal: it stops at the quay's edge.
- The sections: each straight run cut into equal sections of about SECTION_PX (24 px),
  stretched to fit, their barbed arms out of the square. `harbourfence`
  (`harbourFence` in hub-props.ts): posts on concrete feet, rails, the mesh, barbed
  wire on leaning arms; ~12 px high. Solid [8, 1] (SOLID_PROPS).

Today: 133 sections in 4 runs (3 228 px), 2 ends at the water, one opening centred on
(2 868, 9 561), 94 px wide, where the spur road comes in.

### Circuit Tina's venue (`tina_ring.py`)

Circuit Tina's track is laid into the island (see "Circuits laid into the island"); the
old practice ring is gone (the module keeps its name). `dress_tina(fin, props,
prop_types, cell, site, track, track_half, start, trails, scale_k, seed)` (SEED + 2040)
dresses the track's start straight (`d` the driving direction, `n` outward; offsets in
px from the start line) and keeps a few signs at the former site, the crossroads
(7 455, 12 698):

- the grandstand (`tinastand` 1, STAND, scale 140) outside the straight, 330 px past
  the line; the pits (`tinastand` 4, PITS) in the infield 170 px past it; the podium
  (`tinaprop` 32) beside them; the timing tower (`tinastand` 2, TOWER) 40 px before the
  line; chequered flags (FLAGS) 90 px before it; billboards (BOARDS); floodlight masts
  (LIGHTS: 10 round the track, turned toward it);
- the pieces stay inside the circuit's square, TRACK_KEEP px off the track; the long
  ones checked as boxes. The circuit's own flags and tyres under them are removed
  (SMALL_BITS), its walled stands kept (KEPT_BIG);
- at the crossroads (REACH 700 px): flags, tyre walls and billboards by the roads.

`tinaprop` 1 (the old track sections) and `tinastand` 8 (the gantry) are no longer laid
(models kept). The masts are stadium floodlights (hub-props.ts TINA_FLOOD: ~80 px
high, a head of 4 x 2 glowing lamps, a glowing strip on its top seen from behind). At
night they light the track (`flood_light`: two cold white pools per mast toward the
track, FLOOD_POOLS: 80 and 190 px out, 3.6 and 5.2 cells wide), and the anti-gravity
sections' cyan neon washes the ground along both edges of their road (`zone_spots`,
ZONE_GLOW: 10 px out of the road's edge, every 40 px; the sections from
`circuit_features`). The engine draws their neon lines brighter and steadier at night
(`AntiGravityView.setNight`: colour x1.8, the pulse's low share 0.85; the races keep
0).

Today: start (6 863, 11 999) heading 180°; 4 billboards, 1 flag, 10 floodlights along
the track; 6 billboards, 2 flags, 1 tyre wall at the crossroads; 5 of the circuit's
flags and tyres removed under the venue.

### Toit Néon's tower and its neon block (`neon_rooftop.py`)

Toit Néon (an arena: a car park on a rooftop at night) is laid into the island east of
its block, raised on its building (see "Circuits laid into the island"). Its former site
(4 301, 10 445) is on Retro City's north-east edge; its arch stands on the road 99 px
east, at (4 392, 10 481) (`island1_map.py` SITES_ON_ROAD; the dressing is anchored on
the site, its arch kept clear: `dress_rooftop(..., arch=)`). `dress_rooftop` lays a
little neon block round the arena's tower. The export calls it after `dress_tina`
(SEED + 2043; plants under its pieces removed):

- no relief changed (the city is flat; the big pieces in FOOTING_VARIANTS and
  PLINTHS). Nothing on a road (ROAD_KEEP), trail, the streets (`street_mask`), the arch
  (SITE_KEEP) or props there (KEEP_AROUND): each piece is searched in rings (SEARCH) or
  left out;
- `rooftower` (PARTS, SOLID_VARIANTS, a landmark): 1 the arena's tower, half 25 x 22
  (to 96, neon strips, a fire escape, the « TOIT NEON » sign; antenna to ~122); 2 a
  lower block, half 24.5 x 16 (a HOTEL sign);
- `roofprop` (one variant each): 1 a neon sign, 2 and 4 parked cars, 8 a concrete
  barrier, 16 AC units, 32 a neon lamp post;
- layout (px off the site): the tower in the lot north (TOWER), two blocks west
  (BLOCKS), AC units against them, cars along the road (CARS) behind barriers, lamps
  and signs round the site (SITE_LAMPS, SITE_SIGNS) and by the roads (ROAD_SIGNS).

At night the tower's neon washes the ground round its foot (`tower_light`,
NEON_SPLASHES: pink in front, cyan behind).

Today: the tower (4 274, 10 272), the blocks (4 124, 10 422), (4 124, 10 272); 3
`rooftower`, 26 `roofprop` (6 signs, 5 cars, 6 barriers, 6 AC units, 3 lamps); 5
plants removed.

### Station orbitale's space centre (`orbital_base.py`)

Station orbitale is raced in orbit (not on the island); its site (25 231, 16 589), at
the desert road's end east of the alien crater, holds its launch base
(`race_buildings.py`). `dress_orbital` dresses the desert round it as a space centre.
The export calls it after `dress_rooftop` (SEED + 2044; plants under its pieces
removed):

- no relief changed: big pieces only where the ground spans at most SLOPE_MAX px under
  them (the footings level the rest: FOOTINGS, FOOTING_VARIANTS, PLINTHS). Nothing on a
  road (ROAD_KEEP), trail (TRAIL_KEEP), the arch (SITE_KEEP) or props there
  (KEEP_AROUND): searched in rings (SEARCH) or left out;
- `orbitpad` (PARTS, SOLID_VARIANTS; variant 1 alone a landmark, LANDMARK_VARIANTS):
  1 the launch pad, half 30 (a rocket to 129, a service tower to ~145); 2 the control
  centre, half 26 x 14; 4 propellant tanks, half 16 x 9; 8 the bunker, half 11 x 8; 16
  a beacon; 32 a fence section (16 long, solid 8.4 x 0.4);
- the pad's fence: a square FENCE px out, FENCE_SECTIONS a side, its opening
  (FENCE_GATE) on the service trail's side; none without a service trail;
- the service trail: trails.py's search (`_graph`, MAX_GRADE) from SERVICE_RUN px
  outside the opening to the nearest road at least SERVICE_SITE px from the site, in to
  the pad (SERVICE_END); appended last to the trails;
- the red lights blink at night (`move` BLINK, `hub-props.ts` PART_VERTEX,
  BLINK_PERIOD);
- `orbitdish` (SPINNING, `upright`, `day`, ORBIT_DISH_TURN s): a dish turning slowly,
  day and night (solid radius 6);
- layout (px off the site): PAD, CONTROL, TANKS, BUNKER, DISHES, PAD_BEACONS,
  ROAD_BEACONS, SITE_BEACONS.

Today: the pad (25 661, 16 678), the control centre (25 391, 16 358), the tanks
(25 591, 16 888) and (25 751, 16 438), the bunker (25 481, 16 838); 16 `orbitpad` (1
pad, 1 control centre, 2 tanks, 1 bunker, 11 beacons) and 26 fence sections, 4
`orbitdish`; no plant removed; the service trail 698 px.

### Visite Urbaine's sightseeing quarter (`urban_tour.py`)

Visite Urbaine is a street circuit (not laid into the island); its site (4 588,
13 517) is on Retro City's south-east edge; its arch stands on the road 74 px
north-east, at (4 652, 13 482) (SITES_ON_ROAD; `dress_urban_tour(..., arch=)`).
`dress_urban_tour` turns the city's empty lots round the site's own lot into a
sightseeing quarter. The export calls it after `dress_orbital` (SEED + 2047; plants
under its squares removed):

- the squares (SQUARES, lots of CITY_LOT): each paved (`tourplace` 16, a floor) only if
  nothing is under it (no street texel, sampled every PAVING_STEP px; no road, trail,
  water, prop, nor the arch). The pieces stand at fixed offsets (BENCHES, CAFE_TABLES,
  LIGHTS, BOARDS), left out if blocked;
- `tourplace` (PARTS, SOLID_VARIANTS; variant 1 alone a landmark): 1 the clock tower
  (~104 high, clock faces lit at night), 2 the fountain, 4 the bandstand, 8 the
  open-top tour bus, 16 a square's paving;
- `tourprop`: 1 an information board, 2 and 4 café tables under a parasol, 8 a string
  of lights; benches are the city's `streetprop` 1;
- the site's boards (SITE_BOARDS: spots tried in turn).

At night the squares' lights wash their paving (`square_light`: STRING_SPLASHES,
BULB_WARM, CENTRE_LIGHTS).

Today: the squares (4 425, 13 425) clock tower, (4 425, 13 575) fountain, (4 425,
13 725) bandstand, (4 575, 13 725) tour bus; 8 `tourplace`, 15 `tourprop` (5 boards,
6 café tables, 4 strings of lights), 7 benches; 8 plants removed.

### Soirée de Gala's French garden (`gala_gardens.py`)

> Depuis le circuit intégré (`gala_palace.py`, ci-dessus), ce jardin et le palais
> `galapalace` sont retirés à l'export ; le domaine les remplace. Gardé pour mémoire
> (le hasard des autres décors en dépend toujours).

Soirée de Gala is an indoor race; its site (8 888, 15 360) is on the meadow road
south-east of Circuit Tina, its building the palace (`galapalace`,
`race_buildings.py`: (8 962, 15 245), rot 147). `dress_gala_gardens` lays a French
formal garden round it, in the palace's frame (u along its front, v toward the road).
The export calls it last of the dressed sites, after the streams: the streams' search
for their sources walks round every prop, so a garden laid earlier would move them.
SEED + 2056; the ground is unchanged; only the plants and small things under the
garden (CLEARED) are removed; nothing in the arch's passage (`arches.py`).

- The forecourt: gravel, the drive paved to the road's edge, lantern posts, 2 statues,
  urns, yew cones; a gravel terrace round the palace.
- Either side (SIDE_GAP, SIDE_WIDTH): a parterre of four hedged compartments round a
  cross of walks (CROSS), a round pool with its jet, lanterns, urns, yew cones
  (ROW_STEP).
- Behind: a gravel avenue (AVENUE_HALF), two long broderie compartments (BACK_LEN x
  BACK_HALF), the town's fountain (`tourplace` 2 at 125 %) ringed by statues, orange
  trees in planters, a big statue at the end.
- The ground: its own decals (fin["gala_decals"], `bare`, `soft`): one 819 px painting
  (1.625 px a texel) cut into 2 x 2 tiles of 256 texels, overlapping by 8 texels, their
  fade DECAL_FADE (2) px. Gravel, slabs, striped lawn, box scrolls (`_broderie`). No
  paint on a road (ROAD_PAINT) nor the water.
- A piece is left out if its spot is not free (ROAD_KEEP, water, SITE_KEEP, a trail,
  the palace, a prop or another piece: REACH).
- `galaprop` (the last prop type; PARTS, SOLID_VARIANTS): 1 a marble statue, 2 a yew
  cone (solid 1.4: its trunk), 4 an orange tree in its Versailles planter, 8 a lantern
  post, 16 a round pool (its rim solid), 32 a stone urn.

At night the lanterns warm the gravel (`gala_light`: LANTERN_GOLD, LANTERN_POWER 1.2,
spread 1.8 cells; the last box on the glow map).

Today: 104 hedge sections, 36 yew cones, 20 lanterns, 11 statues, 6 orange trees, 6
urns, 2 pools, the fountain; 7 plants removed.

### The south-west's Mars (`mars_base.py`)

A player found the biome `wasteland` (the dry reddish land south of Usine de robots,
x 2 600–8 600, y 15 400–18 700: 160 props, 1 to 8 per 512 px tile) rather empty. It
gets a Mars outpost, original, in the island's low-poly toon way: five places (sites
of kind `place`, `unsigned`, `quiet`, appended last to island.json's; their notebook
pages, carnet-catalog.ts, region `sud`):

- « Base Tharsis » (5 250, 16 820): a review in game found it « low, sparse, hard to
  read », hidden from the trail behind a knoll. Now gathered round a tall command
  dome (`HUB`, 120 %: ~47 px high, its glass lookout lit, its airlock facing the trail,
  its door framed in lights), three habitat domes round it (west, east, south), each
  joined to it by a pressurised tube (`tubes`: indexes of the place's pieces; each
  tube scaled to the gap between the walls, `WALL`, ~100 %: ~60 px long; orange
  collars at its ends), a radio tower north-west of it (`TOWER`, 110 %: ~120 px, its
  red lights blinking, a landmark), the base's rover parked by the airlock (`BUGGY`),
  crates and barrels (kart-sized), two greenhouses (their panes lit at night, a pink
  grow light along the ridge), five rows of solar panels, three light masts. Its yard
  is set down to `level` (85 px, the high ground's top ~100: the trail climbing past
  sees the base whole), closed between the pieces (`YARD_CLOSE`: no knoll left among
  them), a bank behind it; the knoll north-west of it lowered (`BUTTE`: its top pulled
  toward 84 px). The trail to the lookout (trails.py) now passes ~100 px north of the
  airlock, at the tower's foot; seen from it coming from the road (5 486, 16 610,
  looking south-west);
- « Aire d'atterrissage » (5 900, 17 330): two landing pads (floors: FLOOR_PROPS, no
  solid, no grass through them), a rocket standing on one, a landing module on the
  other, two masts;
- « La Grande Oreille » (6 650, 17 250), on the wasteland's highest ground: the giant
  dish on its lattice tower (the kart drives between its legs), its red light;
- « Rover ensablé » (3 760, 16 560): the six-wheeled rover half sunk in a drift;
- « Cratère de l'Étoile filante » (4 700, 17 650): a crater dug into the relief
  (`CRATER`: 125 px radius, 24 px deep, its rim raised), the meteorite in its middle,
  its cracks glowing (`bright`).

The pieces: `marsbase`, the one new decor type (PARTS, `marsBaseParts` in
hub-props.ts; SOLID_VARIANTS; the dish, the rocket, the command dome and the radio
tower landmarks, LANDMARK_VARIANTS 8 | 64 | 2048 | 4096): 1 dome, 2 tube, 4
greenhouse, 8 dish, 16 rover, 32 landing module, 64 rocket, 128 pad, 256 solar row,
512 meteorite, 1024 light mast (its red light blinking at night, BLINK, as the domes',
the dish's and the rocket's), 2048 command dome, 4096 radio tower (the kart drives
between its legs), 8192 parked rover. Each place's pieces stand on one level (the
median under them, or its `level`, `FLAT_RINGS` blending it in; the crater left as
dug); the natural props under them removed (NATURAL, CLEAR). The trail to the lookout
over the sea (`trails.py`, laid after) is kept clear (TRAIL: its route as it is).

The relief and the decor: 9 small craters (`SMALL_CRATERS`, SEED + 5200) off the
roads, the water, the sea, the trail and the pieces; the natural decor (SEED + 5201)
from existing types in the emptiest 512 px tiles first: 7 clusters of fairy chimneys
(`hoodoo`), dusty rust or grey rocks and boulders (hue 5 or 0, PROP_TINTS), rust pebbles; a few on the
craters' rims. The wildlife (`lay_fauna`, in the export after Gorge rouage's sky,
SEED + 5202, + 5203 their turns): `marsbot` (9, a little explorer robot driving its
loop, slowing to scan with its head, eyes and antenna lit; half near the places),
`jerboa` (12, bursts of hops, a rest sitting up), and 8 scorpions and 6 lizards more
(wildlife.py's types). check_island.py calls `check` (`mars base`): every piece there,
none on a road or in the water, even ground under them (1.3 px at most today), each
place reached driving from a road, each species there.

Their light at night (`light`, export, after Gorge rouage's lanterns: a box of its
own on the glow map, below the others; no new uniform, the ground's shader reads the
glow map as for every other light): the greenhouses' pale green-white splash, the
masts' cold white-blue, the meteorite's red-orange, the command dome's warm white
(LIGHTS: colour, strength, spread per variant).

Today: 39 pieces (32 `marsbase`, 7 crates and barrels), 10 craters, 114 decor
props, 35 animals; the wasteland 160 props before, 340 after; only the regions r1–r4 x
7–9 changed.

### Tharsis' relief and dust devils (`mars_relief.py`)

The red ground between the outpost's places was still empty. `place_mars_relief`
(place_props, right after `place_mars_base`; no new place nor site):

- hills raised in the heights (SEED + 6600): HILLS' mesas (2, top radius 95–140 px,
  34–46 px high, stretched 1.2–1.6) and buttes (4 wanted, 46–70 px, 42–58 px high), a
  noisy outline (3 lobes), a CLIFF of 22 px down to CLIFF_FOOT of the height, a
  concave talus TALUS × the height wide eased into the ground's own; each on its level
  (the median round its foot), only where the ground under it is even (HILL_UNEVEN)
  and HILL_CLEAR off the roads, the trail, the water, the sea, the pieces, the sites,
  the craters (mars_base.py now leaves its own in `fin["mars_craters"]`) and each
  other. Their striped flanks are the red canyon's bands by height and its strata on
  steep facets (hub-ground.ts): nothing new in the ground's shader. Their ground down
  to KEEP_TALUS of the talus goes into `fin["keep"]`: soft_steps.py rounded the cliffs
  into humps otherwise;
- CRATERS fresh small craters (SEED + 6601: 5, radius 36–62 px), mars_base.py's `_dig`;
- the natural props on a hill's cliff or top or in a fresh crater taken away; at each
  hill's foot (SEED + 6602) SCREE (rocks, boulders, pebbles, hue 5) in 1–2 fans down
  the talus, a cluster of CHIMNEYS (`hoodoo`, their overhanging caprocks the mushroom
  rocks); EJECTA round the craters' rims;
- DEVILS dust devils (SEED + 6603: `dustdevil`, the only new type; hub-props.ts
  `dustDevil`, 118 triangles, `dustDevilMaterial`: translucent, turning, twisted,
  swaying, falling away now and then, wandering round an ellipse of DEVIL_LOOP model
  units (= DUST_DEVIL.loop, KEEP IN STEP) round its prop; its bounding sphere round
  the whole loop). Each loop checked whole (DEVIL_POINTS): on the red ground, off the
  roads, the water, the sea, the pieces and the hills, the ground along it within
  DEVIL_GROUND of its centre's (the foot neither floating nor buried).

`check` (check_island.py, « tharsis »): 4 to 8 dust devils, each loop on the red ground,
off the roads and the water. Today: 2 mesas, 3 buttes, 5 fresh craters, 114 scree,
chimney and ejecta props, 6 dust devils (708 triangles in all); the red ground 340
props before, 460 after.

### The south-west's Mars' red ground (`mars_ground.py`)

The wasteland's beige-olive ground and its grass tufts looked nothing like Mars. Its
south-west (around the outpost) is given to the existing red canyon biome
(`redcanyon`): no new biome, no new ground uniform. What the biome brings: the
canyon's red-orange dusty ground and sand ripples (hub-ground.ts), its sparse dry
tufts (hub-grass.ts), rust pebbles and bones (ground_details.py), the desert's skies
and blowing sand (hub-weather-catalog.ts, hub-weather.ts), scorpions and lizards
(wildlife.py), no PROP_RULES plants (no bush, no dead tree); not the canyon's terraces
(desert_biomes.py works on its own mask, in the desert's east).

The zone (`mars_zone`, SEED + 5300 for the edge's noise): the wasteland's cells more
than `MARGIN` (190 px, noisy) from the other land biomes (a beige wasteland band left
against the meadows, the city and the swamp; none against the beach), west of `EAST`
(x 7 300, noisy), off a noisy disc of 430 px round « Usine de robots » (the factory
keeps its wasteland and its road's end); the largest piece, holes filled. Light dunes
(SEED + 5301): asymmetric ripples ~5 px high, 330 px apart, faded within 160 px of the
zone's edge and near roads, water, bridges, circuits and taken cells. It runs after the
crystal waste and before the plants and mars_base.py (whose pieces flatten and craters
dig over the dunes). mars_base.py places its decor and animals on `mars_land` (the
wasteland plus the red ground: the wasteland as it was, so its draws are unchanged);
its rocks and boulders are now a dusty rust (hue 5, PROP_TINTS) or grey, its pebbles the
canyon's rust (hue 5). place_names.py names the red area « Plaine de Tharsis »
(`OWN_AREAS`: its root still drawn from the wasteland's list in the old « Friches »'
turn, so every other name stays). check_island.py (`mars base`, `mars ground`): every
place on the red ground, at least 15 000 cells, no green plant on it, the factory off it.

Today: 27 152 cells, x 2 640–7 312, y 15 696–18 688; the leftover wasteland band 7 673
cells (too small to be named an area).

## Small things and wildlife

### Small things on the ground (`ground_details.py`)

`place_props` calls `place_details` after the city's streets (SEED + 2000): jittered
grids per biome (DETAILS: type, spacing, keep probability, scales, tints), off the
roads (ROAD_CLEAR), water, lava, bridges, circuits, sites and `taken` cells, never on a
tree's or rock's cell. Types: `pebbles` (beaches, mountains, volcano, desert, wasteland,
and RIVER_DETAILS within RIVER_REACH cells of fresh water), `deadwood` (forests, taiga,
swamp, jungle), `log` (a felled tree, solid [12.5, 3], LOG_CLEAR cells from any trunk),
`bones` (desert, wasteland, volcano), plus `fern` (forests, jungle, swamp, more by the
water). Forest edges get more (up to x(1 + EDGE_BOOST) within EDGE_REACH cells of
another biome). The 6th number picks the tint (DETAIL_TINTS in `hub-props.ts`). The
engine draws them within DETAIL_RANGE (0.45) of the profile's prop range. Today 5 542
(pebbles 2 333, deadwood 1 569, fern 1 282, log 272, bones 86).

Engine side (`hub-props.ts`):

- Each prop type is one `InstancedMesh`, from FIRST_CAPACITY (64) instances, growing by
  powers of 2 up to MAX_PER_TYPE (`propCapacity`). An empty mesh is hidden; a mesh is
  frustum-culled by the sphere round its instances (each widened ×2, ×3 for SPINNING
  types; FAUNA types by their `reach`, `faunaRadius`); only the drawn instances are
  sent again (`sendFirst`). `compileAll` compiles every shader at load.
- Low props (model at most LOW_PROP_HEIGHT = 10 tall, not FLOOR_PROPS nor SEEN_AFAR)
  are drawn within the profile's `lowRange` share of the prop range (phone 0.6, tablet
  0.8, desktop and ultra 1: `propTypeRange`). A low type that must be seen afar goes in
  SEEN_AFAR; a new creature needs its `reach` in FAUNA (and may set its own `range`).
- Far models (`FAR_MODELS`): a poorer model, same size, colours and variants, drawn
  beyond FAR_MODEL_FROM (420 px) of the kart, in a second mesh per type (`propSlot`):
  hedges, crop rows, garden props, `woodland`, `nordprop`. The heavy landmarks use
  their own distance, LANDMARK_FAR_FROM (1200 px, `farModelFrom(type)`): `castle`,
  `tinastand`, `rooftower`, `tower2`, `tower`, `chalet`, `portcrane`, `longhall`,
  `orbitpad`. Beyond the prop range (`hub-landmarks.ts`,
  `hasFarModel(type)`) they are always in their poorer model. Adding one: an entry in
  FAR_MODELS (a model, its PARTS if any).
- The far landmarks are culled one by one each frame (`cull`, `landmarkSphere`); their
  instances are written again only when one enters or leaves the view.

### Wildlife (`fauna.py`)

`place_props` calls `place_fauna` after the banks (SEED + 2011). Purely decorative: no
solids, no AI. Each model holds a group moved entirely in its vertex shader
(`hub-props.ts` FAUNA, `faunaMaterial`: `hubFauna` per vertex, the wind's phase as
time, a seed from the instance's position):

- `birds`: a flock of 3 to 5 circling 60 to 90 units high, beating then gliding; over
  the woods, jungle, swamp and orchards (BIRD_BIOMES), the lakes (LAKE_REACH cells from
  shore) and the coast (gulls, COAST_REACH). Hue: gull, dark, brown.
- `butterflies`: a swarm of four over the meadows, orchards and forests, more by the
  flowers (FLOWER_BOOST); five hues.
- `fish`: two fish leaping in turn out of calm lakes and rivers (FISH_REACH cells from
  land, flatter than CALM_SLOPE), an arc every ~9 s; silver or golden.
- `crabs`: on the beaches by the sea, stepping sideways; red, orange, sandy.

Birds and butterflies fold away at night. No weather on them (NO_BIOME); drawn within
FAUNA_RANGE (0.55) of the prop range. check_island lets birds and fish stand over the
water (WET_OK) and birds over the roads (ON_ROAD_OK). Today 394: 109 flocks, 194
swarms, 60 fish pairs, 31 crabs.

### Animals in their biomes (`wildlife.py`)

The export calls `place_wildlife` once every road, site, water and prop is where it
stays (after the fords and the shallows, just before the regions are written; SEED +
2880, its own random numbers: nothing else moves). 16 types at the end of PROP_TYPES,
purely decorative as the rest of the wildlife (no solid, no AI), each a FAUNA type
whose model, motion and notebook track sit side by side in `hub-wildlife.ts`
(`WILDLIFE`, `WILD_TRACKS`):

- on a tree, the prop at the tree's own place, scale and turn (RIDERS; trees of 85 to
  135 % only; `rides` in FAUNA: the creature sways with its tree, the same
  `hubWindOffset` at its height): `squirrel` (an oak's trunk, up and down in a
  spiral), `monkey` (a jungle tree: one climbing, one swinging under the leaves),
  `parrot` (a jungle tree's top, a loop round it now and then; by day; hue: red, blue,
  green), `owl` (a pine's top, at night, its eyes lit; a white one, hue 2, on the
  snowed firs);
- on the water (WET_OK in check_island): `crocodile` (the swamp's ponds and the
  jungle's calm rivers, CROCODILE_REACH cells from the bank; half under, gliding
  round, jaws opening), `frog` (on a water lily: the prop at a `lilypads` prop's
  place, the frog on its leaf without a flower), `flamingo` (three wading in the calm
  fresh shallows, necks dipping: ponds, marshes, lake shores, the rivers by their
  fords, FLAMINGOS by biome; FLAMINGO_SEA groups at most off the beaches), `penguin` (three waddling
  in a line on the frozen lakes);
- on the ground (WALKERS: biome -> keep probability, the steepest ground allowed;
  `along`: turned along the slope's contour, which their model's x follows, so a
  runner or a herd stays level at its prop's height): `scorpion` (desert, red canyon;
  sideways steps, tail up), `lizard` (red canyon, wasteland, volcano, crystal waste;
  still, then a dash), `reindeer` (a herd of three in a row, the taiga and, on a finer grid, the snow's
  gentle ground, REINDEER_SNOW; grazing,
  heads up in turn), `hare` (snow, taiga; bounding along the slope, sitting up),
  `ibex` (rock; two hops and a half turn), `fox` (forest, meadow, sakura; trotting
  round a long loop), `turtle` (beaches, TURTLE_REACH cells from the sea);
- in the air: `bat` (four over the volcano, the mushroom forest, the wastes; at night).

Nothing within ROAD_CLEAR of a road's or trail's ribbon, TRACK_REACH cells of a
circuit's square, SITE_CLEAR of a site, BUILT_CLEAR of anything built (every prop but
the plants and stones, TRUNKS, kept off by TRUNK_CLEAR only, and the soft ones, SOFT),
APART from another animal. A new species: its type at the end of PROP_TYPES, its
placement here, its entry in `WILDLIFE` and `WILD_TRACKS` (`hub-wildlife.ts`), its
species and picto in the notebook (`carnet-catalog.ts`, `carnet-picto.component.ts`).
The small ones are drawn within 35 % of the prop range (`range` in FAUNA).

Sizes, one rule: the kart is drawn about 3.5 px high (a seated adult, so 3.5 px a
metre) and a prop's scale of 100 draws a model unit as 1.5 px. The scales in
`wildlife.py` follow it (a reindeer's withers 1.3 karts high, scale 49 to 56; an
ibex's 0.9; a fox's back half a kart; a flamingo 1.3; a penguin 0.8; a crocodile
3.5 m long; the small ones a little bigger than life). The ones living on a tree or
a lily take their host's scale, so their model is drawn at a fixed world size
whatever it is (`WILD_SIZES` in `hub-wildlife.ts`, `hubSize` in their motion).

Today 679 (17 kB of props): squirrel 93, frog 80, owl 60 (16 white), scorpion 57,
lizard 55, monkey 42, parrot 41, turtle 39, bat 35, flamingo 35 (33 in fresh water),
ibex 32, fox 30, crocodile 28, reindeer 23 (8 herds in the snow), hare 17, penguin 12. Their 16 models: 2 113 triangles in all (399 at
most, the reindeer herd), one draw call each when one is near.

## Engine and runtime data

### Runtime data (`--export`)

    .venv/bin/python tools/hub/island1_map.py --export   # -> src/assets/hub/island1/

Deterministic (SEED): rerun it to regenerate everything (preview included). Point
(i, j) of the grid is at map px (x = i * 16, y = j * 16), x east, y south.

- `island.json`: `format` 2, `id`, `name`, `cell` 16, `cols` 1792, `rows` 1280,
  `region` 128 cells, `regionCols` 14 x `regionRows` 10, `heightUnit` 0.1 px; `biomes`
  (index = the points' biome byte: id, name, colour, `ground` speed factor);
  `roadColor`, `roadGround`, `bridgeColor`, `lavaColor`, `waterColor`, `iceColor`;
  `sites` (id, name, `kind` race / arena / village, x, y px, `h` px, `entry` "pad" for
  a teleport pad); `spawn` (x, y, `direction`: 0 = +y south, 90 = +x east; x += sin,
  y += cos); `roads` (the island's, then the circuits' closed loops, the trails and the
  tunnel's approaches; int px), `roadHalves` (26 for a road, wider for a circuit, 13 for
  a trail), `roadStyles`, `trailColor`; `decals` and `decalPages`; `glow` (`image`
  glow.png, `boxes`, `tiles`); `tunnels`; `platforms` (the props driven onto: see "Props driven onto"); `decks` (the roadways along curved lines: see "Decks along curved lines"); `waterTints` (the lakes of another tint: Valhalla's crater's, its box and colour); `rivers`; `propTypes`; `minimap`,
  `minimapScale` (32); `mapTiles` (map/index.json); `shore` (shore.png), `shoreStride`, `shoreScale`.
- `r{rx}-{ry}.bin`: the points i in [rx*128, rx*128 + 128], j in [ry*128, ry*128 + 128]
  inclusive (129 x 129: the last row / column is the next region's first; clamped at
  the island's edge), little-endian, row-major (j outer): `Int16` heights (units of
  0.1 px), `Uint8` flags, `Uint8` biomes, `Int8` the smooth shore (the water mask
  blurred: 0 on the waterline, > 0 in the water, < 0 on land; the engine cuts the shore
  facets there): 5 bytes a point, 83 205 bytes a region. Biome byte: an index in
  `biomes` (255 = none). Flags: 16 water (falls in), 32 road, 64 bridge (drivable
  deck), 128 lava (falls in); bits 0-3 the tunnel's (1 tube, 2 portal strips). Format 1
  (4 bytes a point, the biome in the flags' low 4 bits) is still read by `decodeRegion`
  (`island.ts`), `far_terrain.py` and `check_island.py`. In memory the engine keeps a
  16-bit word per point: the biome in the low byte (`ATTR_BIOME` 0xff), the flags in
  the high byte (`ATTR_WATER` 0x1000...).
  Water + bridge (16 + 64) is a deck over the water: the kart rolls on its height; the
  chunks draw the water under it; the bridge itself is a prop. Water points carry the
  water's surface (sea 0, lakes flat, rivers going down, always below their banks: the
  land within 4 cells of the water at least 2.5 px over it, 1.5 by the sea); lava
  points the lava's surface; bridge points the deck. Frozen water has the `snow` biome:
  water + snow = ice.
- `r{rx}-{ry}.props.json`: `[type, x, y, scale, rot]` and an optional 6th number (hue /
  variant bits); type = index in `propTypes`, x / y int px, scale in hundredths, rot
  degrees.
- `landmarks.json`: the props standing out on the horizon (LANDMARK_TYPES, LANDMARK_VARIANTS),
  `[type, x, y, scale, rot, hue, z, biome]` (z the ground's height px); the engine
  draws them beyond the props' range (`hub-landmarks.ts`). Today 336 (36 types).
- `glow.png`: the night glow map (21 lights today), `shore.png`, `decals-<k>.png`.
- `minimap.png`: 1 px per 32 map px (896 x 640): biomes, hillshade, water, roads.
- `map/`: the big map (M), written by `painted_map.py` (not by the export; ~1.5 min): the
  island painted as seen from the sky, its relief, biomes, waters, decals, roads and its real
  props (the game's models, `map_models.mjs`: node, esbuild) under one sun, their shadows.
  The places the game builds itself (the fair, the dam, Ixcalune...: `*-view.ts`, not props)
  are raised there as in the game by `map_places.ts`: a new one goes in its `places` list, else
  it is missing from the map.
  Cut in 512 px squares at 4 levels, 32, 16, 8 and 4 map px per pixel
  (`<level>/<column>-<row>.webp`, the plain sea's left out); `index.json`: the squares there
  are, and the zones (`map_zones.py`: the notebook's regions from the biomes, where their
  names go, `borders` between them, `edges` between a region's biomes). `--zones`: the zones
  alone; `--box x0 y0 x1 y1 --out f.png`: a trial of a part (cells).
- `far.bin`: written by `far_terrain.py` (not by the export): `Int32` cols, rows, step;
  `Int16` heights; `Uint8` flags; `Uint8` biomes, a point every 8 cells. A raised
  arena's tower (`roof` with a `door`) is flattened out of it (`flatten_towers`, from
  `circuits.raised_towers`; `island.json` `towers` does the same for the chunks'
  coarse levels).

Adding a biome: `BIOMES` (append it: its place is its index), `BIOME_LABELS`, `GROUND`
and its seeds / rules in `island1_map.py` (its props: `ground_details.py` DETAILS...);
in the engine, optional looks by id: `LOOKS` (`hub-ground.ts`), `GRASS_BIOMES`
(`hub-grass.ts`), `BIOME_WEATHERS` (`weather/hub-weather-catalog.ts`), `BIOME_DRIFT` /
`BIOME_SPORES` / `BIOME_STARDUST` (`weather/hub-weather.ts`). The shaders' biome slots
follow `biomes` (`setHubBiomeCount`, `hub-light.ts`); each slot costs a uniform vector
per array, so keep the island under ~30 biomes for phones. A `GRASS_BIOMES` entry may also
give a `speck` colour and a `speckShare`: that share of its clumps (the last of their
tints) turns to it, their tips most (`uGrassSpeck`). The sakura hills' grass is pink
(foot `#c06688`, tips `#ffc8dc`), a clump in five pale as fallen petals, density 0.8
and patchy 0.62 (about 2.2 times as thick as before on average: ~7 700 clumps around
the kart at (3 000, 5 500) on a computer instead of ~3 300; never above a meadow's,
so the phones' budget is unchanged).

Roads are ~3 points wide (ROAD_HALF 1.75 cells from the centreline), flat across,
smoothed along, never steeper than ROAD_GRADE (30 %: cut through the passes, raised to
meet the sites' plateaus).

### The places' names (`place_names.py`)

    .venv/bin/python tools/hub/place_names.py [island dir] [--ts FILE]

The big map's points of interest and the notebook's points, each with a name of its
own: written to `src/app/engine/hub/carnet/island-places.ts` (committed, already in
the lint's shape). `island1_map.py --export` calls it last, when it exports to
`src/assets/hub/island1`; it reads the export back (island.json, landmarks.json, the
regions' props, flags and biomes), so it can also be run alone.

- The places: the landmarks of a kind grouped (`LANDMARKS`: lighthouses, castle (one
  piece: a watchtower), caravanserais, colossi, longhalls, cable car stations, forges,
  canyon arches, obelisks (ruins), windmills, Frost Peak's summit, rock arch, port
  cranes, bridges, chalets (hamlets)), those within `NEAR_SITE` (600 px) of a race
  site left out but the lighthouses; the buildings' clusters (`BUILDINGS`: fishing
  villages from 3 huts, farms (barns), villages from 5 houses (a city one: a district;
  near a farm only from `VILLAGE_ALONE` 8), the desert camp, the tiki village, water
  mills, wrecks, the avalanche galleries' pass); the oases (desert ponds of 40 to 260
  cells); `LAKES`; the big biome areas (`AREAS`, from `AREA_MIN` 9 000 cells, named at
  their deepest point) and the volcano; the mountain roads' highest points over 380 px
  in rock or snow (passes); the tunnels. 88 today.
- Their rank (`TYPES`): 1 always on the map (lighthouses, castle, volcano, summit),
  2 from a medium zoom (villages, ports, oases, lakes, areas...), 3 zoomed in (farms,
  mills, bridges, wrecks, ruins, pass, tunnel). The map's sites are rank 1.
- Their names: a template per kind ("Phare {de}", "Ferme {de}", the village's root
  alone; "de" elided: du, des, d') around a made-up root from the biome's list
  (`ROOTS`: countryside, woods, sakura, north, mountain, jungle, desert, swamp, coast,
  city; the lighthouses always the coast's), the lists shuffled once by
  `np.random.default_rng(SEED + 2100)`, a root never used twice (a list used up: the
  next one's), every name unique and none a site's (asserted). A cable car's stations
  are two places, never grouped (`ENDS`): one root drawn for the line (its middle's
  biome), "Gare basse de …" for the lower one (ground height, a station left out
  beside a site counted), "Gare du sommet de …" for the upper one. Wrecks are named after ships (`SHIPS`),
  Frost Peak's summit keeps its circuit's name (`FIXED`). No real game's names.
- The notebook (`carnet-catalog.ts`) names its points by the nearest place of the
  given type (`islandPlaceNear`): the lighthouses' stamps, its places' "on the map"
  names, the ruined castle's title.
- The areas' extents, for the HUD (`ISLAND_AREAS`, `ISLAND_AREA_GRID`): each named
  area's connected biome cells as squares of a coarse grid (`AREA_GRID` 256 px), its
  rows' runs in one string ("row:from-to from-to|..."; ~3 KB for the 10 areas). The
  HUD (`area-names.ts`, hub.service.ts `zoneName`) shows the area's name when the
  kart stands on the area's biome inside its squares (« Plaine de Tharsis », « Canyon
  d'Imzourène »...), else its biome's (« Prairie », Gorge rouage: no area of its own,
  `AREA_SITES`); the edge as fine as the biomes', the squares only telling two areas
  of one biome apart. No shader uniform; also the other players' place in the online
  party's screen.

### The decals' atlas (`decal_atlas.py`)

The ground decals' images (circuits, fields, paths, streets, gardens) are packed by
`export` into atlas pages, `decals-<k>.png` (`island.json` `decalPages`: [{image,
width, height}]); each decal keeps its rectangle there (`page`, `rect`: x, y, width,
height texels), with its map place, size and fade. The images are copied byte for byte.

- Pages: ATLAS_MAX 4096 texels a side at most (every WebGL 2 phone takes it), cut down
  to what they hold (no square nor power of two needed). The phone and tablet
  profiles (hub-profile.ts `decalScale` 0.5) load `decals-<k>-half.png` instead, each
  page at half its size, its rectangles and sizes halved with it (a quarter of the
  graphics memory: Gorge rouage's setts 1 792² -> 896² texels; the whole pages never
  decoded there, 170 MB at once); the other profiles load them whole. A page painted
  over by hand or by a place's tool: run `decal_atlas.py` again (`check_island.py`
  tells). Packing: biggest first, each
  at the lowest place along the page's skyline, then leftmost, on an ATLAS_ALIGN (64)
  grid; a new page when full.
- No bleeding: each image starts on the 64 grid, padded to a multiple of 64 by its last
  row and column (mipmaps up to level 6 don't mix two decals). The shader
  (`hub-decals.ts`) clamps its reads inside the rectangle and samples with
  `textureGrad`, the gradients its own image would have.
- Limits: MAX_DECALS 32 and MAX_DECAL_PAGES 4 (a sampler each), in `decal_atlas.py` and
  `hub-decals.ts`; `export` refuses more and `check_island.py` checks them. The ground's
  fragment shader reads its noise, the glow map and its index and the pages: 7 of the
  16 texture units every WebGL 2 device has.
- Budgets: FIELD_DECALS 2, GARDEN_DECALS 1, STREET_DECALS 1 in island1_map.py.
- `export` removes the older single images (`circuit-*.png`, `fields-*.png`,
  `paths-*.png`, `streets-*.png`) and older pages before writing.

Today: 21 decals in 2 pages (4096 x 3840 and 4096 x 4096), 93 % filled.

### The glow map (`glow_atlas`)

One glow map for the island: each light's box laid on the whole map (where boxes
overlap, the first light wins), cut in tiles of GLOW_TILE (32) cells, the lit tiles
side by side in `glow.png` (sRGB, slot 0 black, a GLOW_GUTTER (1) px border so the
filtering blends across tiles). `island.json` `glow` = {image, boxes (per light, for
the record), tiles: {size, columns, rows, across, gutter, index (per tile: its slot,
0 dark)}}. The shader (`hub-light.ts` hubGlowAt) reads the tile's slot in a small
index texture, then its light: two reads per fragment whatever the number of lights.
The engine adds it to every facet's light (HUB_GLOW: ground, roads, props, grass,
water), x0.2 by day up to x1.15 at night.

The 17 lights (check_island.py GLOW_LIGHTS), in the order they are added: the
mushrooms, the crystals, the swamp (`place_props`), then at export Forêt Potage's fire
(`hearth_light`), Frost Peak's station (`station_light`), Neon Harbour's masts
(`mast_light`), Circuit Tina's floodlights and anti-gravity neon (`flood_light`), Toit Néon's block's
tower (`tower_light`), its arena's lamps (`circuits.night_glow`) and its immense
tower's foot (`spire_light`), Valhalla's braziers
(`brazier_light`), Visite Urbaine's squares (`square_light`), the three watchtowers'
fires and the sakura temple's lanterns (`hill_lights`), the gala's lanterns
(`gala_light`). Most use `splash_light(spots, cell, exposure, strongest, pad)`
(`neon_rooftop.py`): gaussian splashes at px spots, the box round them `pad` cells
wider. Today: `glow.png` 612 x 612, 321 of 2 240 tiles lit.

### Road junctions (engine: `hub-junctions.ts`)

Nothing in the data. `RoadJunctions` (built by chunks.ts from the roads' 12 px samples,
the trails left out) finds where roads meet: two centrelines within the narrower half
(`MEET`) at least 20° apart (`MIN_ANGLE`: a merge gets none), or a road's end within
the two halves of another. Each meeting gets a disc of radius `1.5 x half / sin(angle)`
(at most 2.2 halves), the overlapping ones merged. chunks.ts draws it in the road's
colour (2 rings of 20 segments) in the ribbons' mesh, `JUNCTION_LIFT` 0.5 px over the
ribbons, laid on the ground (4 rings); none touching water, lava or a bridge, none in
the city biome (the street decal paints up to the roads there). A trail's samples
inside a road (`covered`) are left out but the last, laid on the ground under the
road's ribbon. A ribbon's rim vertex lying on another road (within its half less 2 px)
takes the core's colour, so joined roads read as one surface. Today 34 junctions on
island n°1 (the village's at 10 895, 11 469 first).

### Floors (`island.ts` FLOOR_PROPS)

The props the kart drives on, drawn flat (`floorEntries`), by type and variant (0:
every variant), in SOLID_PROPS' shapes: `tinaprop` 1, `portprop` 512 (the quay's
apron), `caravanserai` (its courtyard and gate), `castle` 1 (the courtyard), `dojowall` 8
(the temple's steps), `forge` (its slab), `tourplace` 16 (a square's paving). Scaled and turned with the prop,
grown by FLOOR_MARGIN (4 px), bucketed per region like the solids. `hub-grass.ts` grows
no clump where `Island.floorAt` is true (checked when a grass tile is built). A new flat
prop: add its floor there.

### Props driven onto (`platforms.py`, engine: `hub-platforms.ts`)

A player's idea: drive onto some props instead of being stopped by their solid. The
relief is a height field (one height per point), so a prop's top is a ground of its
own over the island's, as a tunnel's floor is one under it. island.json's `platforms`
lists them (18 today: 14 strips, 4 surfaces of 4 041 points).

- **A strip**: straight from `a` to `b` (x, y, height: map px), `half` its driven
  width, `rims` the width of its rim left and right of a → b (0: an open side).
  Optional: `boost` (a speed factor and its time, ms: given as the kart drives onto
  it; the engine draws chevrons running a → b on it), `launch` (px per tick: the kart
  leaving its end b in the air takes off with this vertical speed, whatever its engine
  class).
- **A surface**: the prop's own shape, its heights (px) on a grid of 6 px from
  (`x`, `y`), `cols` a row, null where the prop is not; read between its points.
- **Described with the model**: `PLATFORM_PROPS` (hub-platforms.ts, from which the
  models in hub-props.ts are drawn) and platforms.py's `PLATFORM_PROPS` hold the same
  shapes in the model's frame (model units), by type and variant (0: every variant):
  strips, a `lens` (a disc's profile from its rim to its axis, lying tilted) or a
  `ridge` (a profile across the model's x, along its y); hub-platforms.spec.ts reads
  the tool's JSON and compares. The tool turns each prop's strips into map strips (its
  place, scale, turn; a sloped prop's grade and lift from its hue, as PropPlacer draws
  it) and samples its shapes on a grid, the pieces that touch on one (a half tunnel's
  segments: the highest). A new prop to drive on: its shapes in both, its model drawn
  from them.
- **The engine** (`TunnelTerrain`, hub-tunnels.ts: the ground asked at the kart's
  height, `attend`, as for the crossing tunnels): of the island's ground and the
  platforms at (x, y), the kart is on the highest it can step onto (PLATFORM_STEP,
  6 px over it at most; a platform under the island's ground does not count). On a
  platform, its lane is a road whatever is under it (the prop's solid, water); a
  strip's rims are walls; off an open side, an end or a surface's edge the ground is
  the island's far below, so the kart takes off and falls. Under one, the island as
  it is, but a platform less than PLATFORM_HEADROOM (14 px) over the ground is a wall
  (a hull's rim just over the sand). Where a surface is under the relief (a rock
  buried in its slope), the props' solids there do not count (`Island.ground`'s
  `solids`). `H.teleport` puts the kart on the island's ground. No shader, no
  per-frame cost: a box test per platform when the ground is asked.
- **The alien ship** (`alienship`, x 19 210, y 14 540, turned 112): its hull itself
  (a lens: its plates and its cupola, no gangway on it any more). The kart drives onto
  it from the sand where its sunk front comes out of it (the nose's side, west-south-
  west, and round it on both sides as far as the rim is within a step of the sand),
  up it, over the cupola, and takes off from its raised back (45 px up) or its sides;
  its vanes lie low on the hull, the heaps of sand before its nose are low. Its solid
  (`ALIEN_SHIP_HULL`) is its belly and its sides only: a kart on the ground is stopped
  under it, drives under its raised back. 260 px round it are cleared of the crash's
  debris and rocks. In game (2026-12-12, keys held): on by the nose at x 19 141,
  y 14 568, off the back at x 19 305, y 14 502, landing 100 px on; on by the north
  side at x 19 168, y 14 436, off the south side.
- **The jump at the crater's entrance** (`launchramp`, the last of PROP_TYPES;
  `LAUNCH_RAMPS`: x 18 152, y 14 388, turned 82, toward the ship 1 069 px away): the
  gangway that was on the ship, on its trestles: two strips, 39 px wide between two
  rails studded with lights, from the sand (its foot sunk in it) to a lip 72 px up
  (x 18 247, y 14 401), chevrons running up it; a boost (×1.5) at its foot and at its
  knee, a launch of 1.2 px per tick. The tool places it (`place_ramp`: at its spot or
  within 48 px, off the roads and the water, on the evenest ground) and turns it
  toward its target. The kart flies over the crater's rim and lands in the bowl,
  facing the ship's nose: in game 274 px at 50cc (landing x 18 520, y 14 440, 697 px
  from the ship), 398 px at 150cc (x 18 641, y 14 457, 575 px), 700 px at 200cc
  (x 18 944, y 14 499, 269 px: it rolls on onto the hull), 2.6 to 2.9 s in the air,
  32 px over the lip. Its corridor (from the lip to the farthest landing of any speed
  up to 4.6 px per tick and 180 px beyond, widening; the run-up before the foot) is
  cleared (13 props removed with the ship's surroundings). The kart drives under its
  high end.
- **The half tunnels' rock** (`cliffgallery` 1, 9: a ridge, the vault's outside as it
  was drawn before; no ledge, no ramp): not a wall any more for a kart coming onto it
  from the mountain where the slope meets it, or landing on it: it rolls over it and
  drops back onto the road at its ends, or down its lip. From the road, and where its
  back stands over the slope, it stops the kart as before (its solid, its drawn
  face). In game: under the first one as before; onto the third one from the cliff
  above (x 18 501, y 5 409), over it and off its lip.
- **The desert's stepped temples** (`ruinsteps`, x 14 952, y 13 688; x 21 128,
  y 12 392; x 18 440, y 19 080): four tiers of 5.7 px each (under PLATFORM_STEP at
  their scale, 130), a strip each: the kart climbs them from any side up to the bare
  top (22 px) and drives off.
- `check_island.py` (`platform_faults`): every strip in the island, no empty surface,
  the jump of its own there; every jump simulated at every speed from 0.2 to 4.6 px
  per tick (`simulate`, the engine's rules): no landing in water, lava, on a bridge
  or out of the island; nothing but animals in its corridor, nothing removable round
  the ship.

### Decks along curved lines (`decks.py`, engine: `hub-platforms.ts`, `hub-decks.ts`)

A deck is a roadway of its own along any curved line, climbing or going down, over the
void, the water or dry ground at any height: a viaduct on trestles, hairpins on stilts,
a stone bridge on arches. The relief has one height per point, a point every 16 px, so
a deck is one more ground over it, like a platform; island.json's `decks` lists them.
Step 3 of Gorge rouage (see "Gorge rouage"): the mechanism, and two decks to try it.

- **Described off line** (`DECKS` in decks.py): `line`, its centre line's control
  points, each inner one rounded by an arc of its own radius (a hairpin: two right
  angles and their radius); `profile`, its long section as (distance, height) pairs
  ("ground": the ground's height at that end), eased over 120 px so that the grade
  never breaks (a kart takes off where the ground falls away faster in a tick than
  0.07 px: racer.service.ts); `half` its driven width, `bank` its cross slope, `style`
  (`trestle` or `stone`), `open` its stretches without a guard rail.
- **Laid on the island as exported** (`lay_decks`, after `lay_platforms`, `SEED + 3100`):
  a point every 16 px (x, y, height), the rails' stretches, and the piers: one every
  96 px where the deck is 10 px over the ground, moved up to 32 px along the line and
  each foot up to 48 px across it, off the roads and the deep water, out of the
  shallow water when it can, never through a deck under it; each foot at its own
  ground (a trestle's legs lean out 1 in 10). The plants and rocks under a deck less
  than 150 px over the ground are removed, nothing else moves. (`WAYS`: a
  provisional way staked out on the plateau, a `gardenprop` 16 every WAY_STEP px; none
  since step 7 of Gorge rouage.)
- **The kart's ground** (hub-platforms.ts `PlatformSet`, hub-tunnels.ts
  `TunnelTerrain`: the interface the tunnels and the platforms already have, so a
  race's karts and objects use it as they do Valhalla's crossing tunnels, `attend`,
  `at`): the deck's line is cut in spans of 8 segments, each with its box. A segment's
  ground is the quadrilateral between the mitres at its two points: the segments tile
  the deck without gap nor overlap whatever its curve, and the height is continuous on
  the inside of a hairpin as on its outside (a smooth curve through the points'
  heights along the line, plus the bank across). Its rails are walls (8 px beyond its
  half width); an open side lets the kart fall onto what lies under it (the ground,
  the water, another deck). Under a deck the island is as it is, but for its piers
  (`pier`: a wall 10 px thick from foot to foot, for a kart under that deck only) and
  the last px of an abutment too low to pass (PLATFORM_HEADROOM, as under any
  platform). Two decks, or two turns of one, may lie one over the other: each kart is
  on the one it came by (the highest it can step onto at its height).
- **Its styles**: `trestle`, `iron` (the same bents and rails in dark iron, planks on
  top: Gorge rouage's north-west viaduct), `stone`, `suspended` (a rope bridge, see
  below) and `helix` (a spiral ramp, see below); `span` sets a deck's piers closer than 96 px (the stone bridge's: 60).
- **A rope bridge** (`suspended`): no pier between its two ends, but a portal at each
  (`_portals`, island.json's `piers`: its end, the posts' top PORTAL 34 px over the
  deck, its two posts PORTAL_OUT 5 px beyond its rims on the ground). `sag` droops it
  at mid-span, `sag × (4u(1-u))²` under its profile (u: its share of the way): none
  and level at its ends (no break of slope where the kart drives on), the kart rolls
  on the droop. Its posts are piers' legs to the engine (hub-platforms.ts `pier`, a
  6 px disc, higher than any kart beside them: a wall on the ground, the way between
  them free; the platforms' box grown round them); its rope rails are rims (walls) as
  any deck's. No MAX_SPAN for it (`SUSPENDED`).
- **Its limits**: the inner edge's radius must stay over 40 px (centre line: half its
  width + 40; checked), its grade under 16 % (checked; a road of the island takes 30 %
  but a deck is driven at speed), two decks one over the other 40 px apart at least
  (so that the kart under is never taken for the one above: PLATFORM_STEP is 6 px);
  a deck ends on the ground or on another deck's end, 2 px off at most; the rails are
  not jumped (a rim is a wall at any height the kart can reach by hopping).
- **Drawn** by hub-decks.ts: one merged mesh a deck (vertex colours, the hub's light,
  no texture, no shader of its own), so one draw call, and a twin of the same geometry
  in the far pass while part of the deck is beyond the near one's reach (3 008 px on a
  PC). `trestle`: planks, a hand rail, a board and posts, a bent at each pier (two
  legs, a cap, girts and cross braces every 44 px down to the higher foot). `stone`:
  slabs, parapets, an arch between two piers (its rise 0.45 of the span), the piers'
  shafts. `suspended`: loose planks (4 a segment, a gap between them, each a hair
  askew and of its own length: ±0.35 px, the ground as driven unchanged) on two
  stringers, two rope hand rails a side (6 and 12 px), two carrying cables from the
  portals' tops (34 px) down to 16 px over the planks at mid-span, drawn in from the
  posts to over the hand rails, a hanger at each point; each portal's two posts, its
  lintel and a bar under it (27 and 34 px over the deck: far over the kart), its
  cables' backstays down to a stake 26 px behind it. It sways, seen only (`SWAY`:
  1 px across its way at mid-span, a 3.2 s period, a quarter px of heave; its
  vertices moved each frame by their share of the way, sin(πu), while it is in the
  near pass; the kart's ground stays still). No shadow (the hub has none). The grass
  does not grow under a deck lying less than 14 px over the ground (`Island.floorAt`).
- **Laid** (Gorge rouage): `gorge-lacets`, the plan's descent from the east plateau's
  rim (20 675, 17 150) to the low terrace (20 692, 18 094): 1 781 px, 271 to 50 px,
  13.5 % at most (the plan's 10 % was for a wall of 160 px; it is 220), two bends of
  124 and 130 px and a hairpin of 113 px (inner edge 61 px) over the tributary and the
  fall under the hairpin, banked 4 to 5 %, 16 bents up to 143 px high, no foot in the
  water, two stretches of 96 px without a rail on its inner side (the future
  shortcut's ends: a kart falls there); `gorge-viaduc-ne`, the plan's north-east
  viaduct in stone (to look at the second style), 410 px at y 16 960 (23 px north of
  the plan: the rim there), 160 px over the east arm's torrent, 2 piers. 5 480
  triangles (4 940 + 540), 2 draw calls, +5.4 KB in island.json, no new prop type.
- **Laid** (the north mountain): `cimes-passerelle`, the « Pont suspendu des Cimes »,
  a rope bridge from the Tour de guet des Cimes' levelled shoulder (20 614, 3 812),
  where its trail ends, west to the spur facing the snowed massif (20 340, 3 694):
  298 px, 40 px wide (`half` 20, rims 6), 496 to 479 px, a droop of 6 px, up to 57 px
  over the hollow its trail climbs out of (the trail winds under it, 15 px off its
  axis at the nearest, ~50 px below), 11.6 % at most. Two portals, a snowed pine, a
  boulder and a crate removed under it and round its posts. 2 240 triangles, 1 draw
  call, no new prop type. A place of the notebook (`pont-suspendu-cimes`). The natural
  ravines of the north mountain are shallow (60 px at most across 120 to 300 px,
  searched along its trails and over its whole range): this one is the deepest with a
  place at one end and level ground at both.
- **A helix** (`helix`, Lava Works' spiral `lw-spirale`, lava_track.py): a spiral ramp of
  steel, its floors one over the other. Described by `helix` instead of `line`:
  `{"centre": (x, y), "radius": 150, "from": 0, "turns": 2.5, "way": 1}` (its centre
  line's radius, its start's angle in degrees, 0 east, 90 south; `way` 1: the angle
  growing, clockwise seen from above), with `profile` and `half` as any deck's, e.g.
  `{"id": "lava-spiral", "style": "helix", "half": 52.0, "helix": {...}, "profile":
  [(0, "ground"), (8, "ground"), (-200, 320.2), (-1, 320.2)]}`. Banked toward its
  centre by default (`HELIX_BANK` 5 %, eased in over 160 px from each end). No pier
  under its roadway: at 12 angles round it (`HELIX_STATIONS`, half a step off its
  ends: none where a kart drives on or off), a straight column 8 px square
  (`COLUMN`) 3 px beyond its outer rim and one as far inside its inner rim (83 and
  217 px from the centre for a radius of 150), from the ground up to its highest
  floor at that angle (island.json's `piers`: the station on that floor, its height,
  the left then right column's foot; a station whose column would stand on a road,
  the lava or deep water turned by up to 15 degrees, `COLUMN_TURN`, the nearest
  first: `lw-spirale`'s two over the ribbons' road), and a mast 24 px square at its centre, 30 px
  over its top (island.json's `mast`: x, y, top, ground, side). Its columns and mast
  stop a kart as a bent's legs do (hub-platforms.ts `pier`, a disc of half their side
  + 3 px: `postReach`); no MAX_SPAN; its floors DECK_CLEAR (40) px apart at least
  (its own crossing check: 88 px a turn is 9.3 % at a radius of 150). Drawn: steel
  plates, a low wall a side (7 px: yellow and black bands toward the way, a thin
  orange neon strip (2.5 px, `HELIX.neon`) along its top's inner edge, glowing at
  night, the rest of its top sloping down outward to the plates' underside, dark steel
  banded yellow and black every other pair of segments: a barrier's profile, the same
  three faces as a flat top and an upright outer side, so the same triangles), brackets from each column under each
  floor passing it, the columns banded at their feet, the mast with a red beacon:
  ~1 300 triangles a floor (a turn), columns included (3 260 for 2.5 turns). Leave
  its top level over its last ~200 px when a deck joins it there: that deck,
  tangent to it, lies over its last turn a long way, and would else be a few px
  over it (a wall, PLATFORM_HEADROOM; DECK_CLEAR).
- **A lip** (`lip`: "start" or "end"): that end of a deck left in the air, a jump.
  No level DECK_END beyond it (decks.py `deck_at`, hub-platforms.ts `onDeck`), its
  profile's last grade kept to the very end (`_eased`: not eased level): the kart
  leaves it with the vertical speed its grade gives it (racer.service.ts
  updateHeight: min(grade × speed, MAX_RISE)). Its flight (`lip_landing`:
  platforms.py `simulate`, its `floor` the decks' and the ground's) is checked at
  every speed of FLIGHT_SPEEDS and at LIP_FULL (1.4 and 1.6 px a tick, 100cc and
  150cc; 2.74, 200cc's fastest driver, and 3.02, an AI pulled 10 % on behind the
  player): at full speed it lands on its `land` deck if named, else on a deck's lane
  or dry ground; at any speed never on a rail nor off the island (the lava, the
  water, the ground: fished out). Its reception may be a deck whose end is in the
  air too (`catch`: "start" or "end"; a lip must land on it at full speed). Both
  ends get 6 yellow and black bands across the roadway (12 triangles). E.g. `{"id":
  "lava-jump", "style": "iron", "half": 52.0, "line": [(3000, 3500), (3600, 3500)],
  "profile": [(0, "ground"), (8, "ground"), (-120, 148.0), (-1, 160.0)], "lip": "end",
  "land": "lava-landing"}` and `{"id": "lava-landing", ..., "line": [(3640, 3500),
  (4160, 3500)], "profile": [(0, 150.0), (-8, "ground"), (-1, "ground")], "catch":
  "start"}`: 10 % up to 160 px, 40 px of lava, landed at 1.4 px a tick 57 px beyond
  the lip, in the lava at 0.6. Laid: Lava Works' `lw-pont` and `lw-reception`.
- **Rings** (`rings`, a lip's: [(distance from the lip px across the map, radius px,
  "#rrggbb"), ...]): glowing rings over its flight. `lay_rings` centres each on the
  flight at RING_SPEED (1.5 px a tick) as boosted by the rings before it, square to
  the lip's way; exported as `rings`: [[x, y, z (the kart's middle there: RING_KART 5
  px over its wheels), radius, way (degrees, atan2(dy, dx)), colour], ...]. A kart's
  middle through one (platforms.py `ring_crossed`, hub-rings.ts `throughRing`: within
  its radius where it crosses its plane, either way) is boosted: its speed factor 1 +
  RING_STEP (1/6) for each ring of the same flight (1.17, 1.33, 1.5: the third a boost
  pad's; a stronger boost kept), RING_TIME 90 ticks (1 500 ms: past the landing), and
  RING_LIFT 0.1 px a tick more vertical speed; `simulate` takes `rings` (a flight
  faster than RING_TOP 2.0 taken as 2.0 boosted: never faster than 3.0 px a tick by
  the rings; the engine the same, hub-rings.ts `ringBonus` and RING_BOOST.top, which
  until now boosted a 200cc kart to 4.1 px a tick, onto the spiral and a checkpoint
  missed). `lip_faults` checks, besides: at full
  speed through all of them and on its `land`, and on its `land` with no ring too; at
  every speed from the slowest that reaches its `land` without the rings up to full
  speed, through those it meets, still on its `land` (never beyond); a reception
  (`catch`) must be reached without them. Engine (hub-rings.ts `HubRings`): one
  instanced mesh for all (a unit torus, 4 x 16 facets, 128 triangles a ring, striped
  bright and dim, its colour per instance), unlit neon, turning round its axis (0.6
  rad/s) and breathing (4 %), hidden beyond 5 000 px; `tick` per kart after its height
  (hub.service.ts `updateHeight`: the player and a race's karts), counting each ring
  once a flight (reset on landing), the ring flashing (320 ms, whiter, 30 % bigger);
  the player's speed effects (fov, lines, motion blur) triggered as a turbo's
  (`drift1`, the third `pad`). No sound of its own. Selftest: three rings on the test
  lip (all gone through at full speed, the flight longer), rings moved off the flight
  told.
- **Conveyor belts** (`belts`: [(from px, to px along, "left" or "right": the lane
  fast first, phase s)]): over each stretch two lanes side by side, each half the
  deck's width; one runs the deck's way, the kart on it carried faster (BELT_FAST
  1.25: its speed factor, a soft boost pad's), the other against it, the kart's top
  speed held down (BELT_SLOW 0.7, reached by the engine's over-speed decay: no sudden
  stop); they swap every BELT_CYCLE (6 s), told BELT_NOTICE (1 s) before. `lay_belts`
  exports `belts`: [{"from", "to" (points), "first" (1 left, 2 right), "cycle",
  "notice", "phase", "fast", "slow"}]; `belt_faults` (in `deck_faults`): on its line,
  BELT_MIN 120 px long at least, BELT_LIP_KEEP 240 px off a lip (its ramp), not over
  another, its cycle and factors sane. Engine (hub-lanes.ts `HubLanes`): the lane fast
  at t = (t - phase) / cycle's turn, even: `first`; the clock: the race's from its start
  (hub.service.ts `lanesClock`: every kart of a race together sees the same lanes),
  the island's on a ride (its hours gone by, in real seconds). A kart on the roadway
  (within 8 px of its height: not on the ground under the deck), not in the air, gets
  `racer.belt` eased toward its lane's factor (0.03 a tick; driver.service.ts: over 1
  its current speed multiplied, under 1 its top speed); `tick` for the player on a
  ride, for every kart of a race after `race.tick`. The AIs: from 160 px before the
  stretch on its deck, `ai.lane` (ai-driver.ts: their line's shift instead of their
  offset, unclamped) puts them in the middle of the lane fast 0.8 s ahead (moving over
  at the notice), their offset a little spread (8 px at most); their pace allows the
  belt's carry. Drawn: one mesh a stretch (one draw call), a strip a lane (a point of
  the deck's line each 16 px, 0.6 px over its roadway, polygon offset), a 32 x 16 px
  texture of two columns (fast: green chevrons, slow: red, on a dark grating, yellow
  and black bands at the edges), the fast lane's along its way, the slow one's against
  it, its offset run each frame (60 px a second): the chevrons point and run the
  lane's way; a swap, or a blink while it is told (every 125 ms), copies one of two UV
  sets made once. Selftest: a belt on the test lip's deck (laid on its points), one
  onto its ramp told.
- **Bare stretches** (`bare`: (from, to) px along, exported; a `to` past the end: to
  its end): no bent there, nor any MAX_SPAN: over what a bent would stand through
  (`lw-reception`'s last ~260 px over the spiral's lower floors, its end on the
  spiral's top floor).
- **The gauge** (`gauge_faults`, in `deck_faults`): no pier drawn through another
  deck's gauge, its roadway and rims across (each of its floors: `floors_at`) up to
  GAUGE (DECK_CLEAR, 40 px) over it: a bent's or a stone pier's frame between its
  legs from their feet to its cap (`_pier_frame`), a helix's column or a portal's post
  from its foot up. A kart may drive through a bent's braces, it reads as an obstacle
  (Lava Works' landing's last bent across the spiral's floors, the player's word).
  Selftest: a bent straddling the test helix's floors told, the same off it not.
- **Lava Works** (lava_track.py DECK_SPECS, `island_decks`: laid after DECKS):
  `lw-lacets`, `lw-pont`, `lw-reception`, `lw-spirale`, `lw-grilles`, ~16 100
  triangles, 5 draw calls (see lava_track.py's section).
- `check_island.py` (`deck_faults`): the ends level with the ground (2 px on the axis,
  6 across), with the deck they join (a lip's and a reception's excepted) or with the
  floor of a tunnel at whose mouth they end (island.json's `tunnels`; the ground
  through the deck not checked within MOUTH_NEAR 20 px of the mouth: the portal,
  narrower than the deck), the
  grade, the radius, the ground never more than 1.5 px through a deck, the piers'
  feet on the ground, none on a road, in deep water or through another deck, no
  stretch over 150 px without a pier (a rope bridge's span and a helix excepted), a
  helix's columns never under its roadway and its mast on the ground, 40 px of room
  over a road and over another deck, nothing standing through a deck, a lip's
  flight. `python tools/hub/decks.py [island dir] [--views DIR]` checks an exported
  island's decks alone and draws `etape3-dessus.png` and `etape3-profil.png`;
  `python tools/hub/decks.py --selftest [out.json]` lays the test decks (`TEST_*`: a
  helix and the rope bridge off its top onto a plateau, a helix too tight, 30 px a
  turn, a lip over a lava pool and its reception, a road's point under a column) on a
  made-up island
  (`test_island`) and checks that `deck_faults` passes the good ones and tells the
  tight helix (it crosses itself) and a reception too far.

### Windows lit at night (no tool: the models)

Houses, barns, shops, blocks, `tower2`, warehouses, windmills, water mills, chalets,
lighthouses, fishing huts and caravanserais have windows lit at night. `lamp()` /
`lampPanel()` in `hub-props.ts` mark a pane's vertices (red + `LAMP` + 2 × its id, its
day colour kept); `propModel` reads the marks, also in the variants' parts. The vertex
shader (`hub-light.ts` LAMP_VERTEX, every `litByHub` material) decodes them: with the
night (uNight 0.05 to 0.75, ~18:45 to 19:30) each pane, hashed from its id and its
prop's foot, lights up at its own moment in a warm glow, or stays dark (about a
third). No new type, material or draw call; nothing to export.

### Design notes: the engine (step 1)

Written before the hub's engine existed; kept for the reasons behind it.

- Kart physics reads the ground only through `TerrainProvider`
  (`engine/terrain/terrain-provider.ts`: ground, isWater, heightAt, ledges, grip).
  `CircuitService` answers from a circuit's images, `Island` (`engine/hub/island.ts`)
  from the island's tiles.
- Whole-map structures cannot scale to the island (`mapGrounds`, `waterMap`, `litMap`,
  the map texture, the racing line, a sky fixed at the map's centre). The hub uses
  tiles, a local origin per chunk mesh (float32), fog and a sky following the camera.
- Launching a race from the hub: the hub state lives in a root service; the hub's GPU
  data is disposed (never two renderers on mobile) and rebuilt on return.

### Design notes: the weather (step 4, from pk-project)

The hub's weather (`src/app/engine/hub/weather/`) comes from
`pk-project/src/app/modules/game/shared/weather/`. A weather is only numbers, day and
night presets blended by hour. pk-project is Y-up and lit; the hub is Z-up and unlit,
so the shader injection patches `MeshBasicMaterial`, and god rays and the night bloom
were dropped. The weathers of the nearby biomes are blended on the CPU at the kart's
position. Particles are CPU-updated `InstancedMesh`es, created lazily per biome and
scaled by the performance profile. Each biome's list and odds: `BIOME_WEATHERS` in
`hub-weather-catalog.ts`.

## Checks

### Checking the export (`check_island.py`)

    .venv/bin/python tools/hub/check_island.py [island dir] [--json]

Reports height spikes (none allowed), bridge decks more than 60 px over their water,
bridges not level or with a step (`bridge_decks`: every bridge's spans, the roads',
the swamp's boardwalks, the circuits' own, at one height within DECK_TILT px; the
ground the kart feels under each span and 6 px past the bridge's ends, its ramps,
within DECK_STEP px of the span's drawn deck, the shore's facets left out),
walls of water, props in the water (but WET_OK's) or on a road (but ON_ROAD_OK's and
ON_ROAD_VARIANTS'), props in an arch or through a pillar (`props_in_arches`), arches
off their road or a pillar on another road (`arch_faults`), plants and stones through
a circuit's solid pieces (`props_in_solids`, none allowed: frost_run.py
`run_crossings`, Frost Peak's nets, vault sections and portals), a moored ship's
footprint off the water or over another prop (`ship_aground`, none allowed: SHIPS,
Neon Harbour's `harbourship`), the regions' shared sides (`region_seams`, none
allowed: a region's last column and row of points are its neighbour's first, their
heights, flags, biomes and shore bytes the same on both sides), the land the game's
chunks leave undrawn (`chunk_gaps`, none allowed: the chunks tile the map from its
first point to its last, CHUNK cells a side but on its last column and last row, each
axis counted on its own, chunks.ts `chunkSpans`, read by the check; one count for both
axes left the last column's chunks a row short, a 16 px trench along their south side:
the "seam" at y = 9 216 from x = 27 648 to the east coast, and 7 more strips on the
east and south coasts), the ground's straight steps (`straight_steps`, a list, no
problem: STRAIGHT_STEP 4 px or more between two rows or columns of points, 3 times the
slope on both sides, along 12 cells or more of dry ground: a square's side laid on the
relief; 58 today, all meant: the castle's and the forges' terraces, the quays, the
raised arena, the sea's cliffs), floating props, the tunnel's
floor and portals, the decals' atlas, props of an unknown type and missing files, and
Gorge rouage's relief (`gorge.py` `check`: its plateau and its low level along the
plan's track, its dry beds' levels, its falls' steps, its west wall's face even within
0.5 px, its massif over the future tunnel, no point without a way out but in its
`pit`), the city's streets (`check_streets.py`: problems are any street in the water or
unjoined, any road unjoined, more than STREETS_SHORT_ALLOWED near misses), the roads'
bumps (`road_bumps`, `road_surface.py` `ribbon_gaps`: each road's ribbon off the ground
the kart rolls on in its lane; problems are any row over ROAD_BUMP 2.5 px, more than
ROAD_BUMPS_ALLOWED 30 rows over 1 px; the rows over the water, the bridges and their
ramps left out), the roads' slope breaks (`road_kinks`, `road_surface.py`
`ribbon_creases`: each ribbon row's sharpest bend between two neighbouring triangles
of the ribbon as the engine draws it, rims included, measured everywhere, the bridges,
their ramps and the water's side too: an edge across the road, a dihedral; a triangle
folded over (smaller than FOLD_AREA 2 px² seen from above or turned round: the inner
side of a turn tighter than the ribbon's half width) not measured, no slope; problems
are any row over ROAD_KINK 25° on every road, circuit's track and trail, but those
within KINK_EXCEPTIONS (x, y, radius, why: the shapes meant to stay, none today); the
rows on the island's own roads or by a bridge's deck reported apart), the rivers cut (`rivers_cut`, `cut_rivers`:
along each river's line in `island.json`, sampled every RIVER_STEP 8 px, water or a
bridge's deck within a point of it from its first water to its mouth; a dry run over
RIVER_GAP 48 px, or its line ending dry, is a cut: a river stopping elsewhere than at
the sea, a lake or other water, as under a circuit's square). Exits 1 when
something is beyond its tolerances (the night skill runs it after each round).
It also checks `features.json` (`circuit_features.py`: each trap or belt in its
circuit's square, none in the water; each anti-gravity section in its square, on dry
flat ground, no prop on its road or wall).

Today: 19 biomes, 43 199 props, 0 spikes, 0 high decks, 26 bridges (tilt 0.0 px,
step 0.1 px at most; 2.5 px tilt and 0.4 px step on the stone bridge at (10 431,
11 521) before its deck was levelled), 0 water walls, props_wet 5,
props_on_road 7 (old edge cases: rocks, ferns, fences and a few trees at a road's edge),
0 in arches, 0 arch faults, 0 in solids, 28 signposts (56 arrows, 0 destinations lost), 0 floating, 1 tunnel; streets: 0 in the water, 0 unjoined, 2 near misses
(Retro City's crossroads ~3 600, 11 950), 0 of 4 roads unjoined; road_bumps 25 rows
over 1 px, 1.4 px at most (574 and 15.4 px before `even_roads`); road_kinks 0 rows
over 25°, 0 exceptions (249 before `embank_roads` and the bends evened: the circuits'
tracks and the trails, 79° at most, road 29 at (16 956, 5 671), a fold; 294 and 45 on
the island's roads before the decks beside the abutments: road 0 (3 420, 11 483) 55°,
road 6 (13 439, 6 656) 51°, road 7 (21 687, 9 218) 48°, road 5 (11 295, 9 541)
46°...); rivers_cut 0 of 3
rivers (1 before `skirt`: the Ruisseau du port under Dédale Ninja's square, the only
one a circuit cut); heights 0..1 484 px. `fords`: no stretch of the three rivers over 800 px
without a ford where `ford_valid` allows one, each ford waded from bank to bank on
three lines a cell apart (no deep point, a bank the kart drives out by);
`narrow_deep`: no point of a narrow watercourse deep (0 of 3 087). `river_jumps`: the tremplins' pairs
(`river_jumps.py` check_pairs): each take-off ramp with a landing ramp facing it in line
(within 12 px, 3°), the crossing re-simulated on the exported heights: it must pass at
100cc's full speed and fall in slow.

### The world's scale (`world_scale.py`, `world_scale.json`)

One rule: 3.5 px a metre (an adult ~6 px, ~7 with a hat, a door 7 to 10 px, a storey ~9).
`apply` is the export's last step on the props: each kind (or variant) of
`world_scale.json` gets min(its scale, clamp(scale x `k`, `lo`, `hi`)), nothing moves and
no random number is drawn. `check` (check_island.py) refuses a prop over its `hi`.
`hub-scale.spec.ts` holds the sizes DRAWN (model x scale) per family; a new animal or
figure must be given its band there. Kept giant on purpose: treant, great snail, spirits,
bosses, colossi. The 3D kart itself is only ~2.4 px high with its driver.

### Tremplins over the deep rivers (`river_jumps.py`)

`SEED + 2710`. The deep water (not the shallows) stops the kart; a few pairs of ramps
let it jump a river: a take-off ramp (`jumpramp`, 96 px long, rising 56 px, wood deck,
metal sides, yellow-black lip and front, white chevrons) at the water's edge and a
landing ramp (`landramp`, 64 px, 12 px high at the river's side) facing it across.
Both are relief too (the points under them raised to their decks: the karts feel
`heightAt`), laid last of the relief, before the heights are written. The places: a
lip on a bank with 48+ px of deep water ahead and at most 140 px of water, land behind
(the ramp and a 140 px run-up, a road's end first) and beyond, no road, circuit,
bridge, sea, lake, lava nor ice, only plants under them (taken away), 1 000 px apart,
at most 8. Each crossing is simulated with the engine's rules (`simulate`: the slope's
factor, its rise as the take-off's vertical speed, `GRAVITY` 0.022 px/tick², the
biome's ground twice in the speed): it must pass at 1.4 and 1.3 px/tick × ground² (on
the axis and 10 px off it) and fall at 0.9.

### The other checks

- `check_locality.py`: the random numbers stay local (see "Local random numbers").
- `check_streets.py`: the city's streets against the water and the roads (see "The
  city's streets"); `check_island.py` runs it.

## Grand Prix Riviera (`riviera.py`)

The fourth race of the Prestige Cup, in the bay north of Retro City. Unlike the other circuits, it is laid **over the
exported island**, not by `island1_map.py`: the generator and the published island have drifted apart, a full export
would rewrite the whole city. It reads the base island (`BASE`, a commit, from git), then rewrites its zone only: the
quay and the cape (heights, flags, biome, shore), the props, the sidewalks (`streets.json`, spliced where the track cuts
them), the traffic, the painted street, the glow, `island.json` (site, deck), `races.json`. Always from the base:
running it twice changes nothing. **Island data changed after `BASE`: move `BASE` to a commit without the circuit that
has them, or running it would lose them.**

    .venv/bin/python tools/hub/riviera.py            # lay the circuit
    .venv/bin/python tools/hub/riviera.py --check    # the check alone (also in check_island.py)

Then `far_terrain.py`, `horizon.py` and `painted_map.py`. The track is one deck, `riviera-circuit`, from the jump's landing to
its lip (its look: `hub-decks.ts` RIVIERA_STONE); the slab, the palace, the gallery, the stands and the harbour are
built by the game (`src/app/engine/hub/riviera/`).

## La cité des forges (Vallée des forges)

Dessinée par le jeu (`src/app/engine/hub/forges/`) ; la grande fonderie, puis la cité autour :
rues pavées, Place du Marteau, cinq ateliers ouverts sur la rue, quais, second pont. Le plan de la
cité (rues, ateliers, quais, hauteurs) est dans `forge_streets.py` ; `forge_city.py` aplanit le sol
dessous (la lave et ses berges gardent leur hauteur), écrit ce plan pour le jeu
(`forges/city.data.ts`, à ne pas retoucher à la main), retire les anciennes forges, leurs creusets et les rails, déplace les salamandres
qui gênent et pose les nappes de lumière de la nuit. Il repart toujours de `BASE` et réécrit
toute l'île exportée à partir d'elle : si l'île change ailleurs, avancer `BASE` d'abord.
Ensuite : `far_terrain.py`, `horizon.py`, `painted_map.py` (ne garder que les tuiles touchées :
son grain change à chaque passage). Essai en jeu : `hubDebug.lieu("forges", "fonderie")`
(`nef`, `passerelle`, `fourneau`, `sortie`, `derriere`, `pont`, `pont2`, `place`,
`quai`, `cloches`, `roues`, `chaudrons`, `armures`, `lanternes`).

`forge_city.py` lance aussi `forge_lava.py` : la lave vivante (`lava.data.ts`), calculée d'après les
cases de lave de l'île, qui ne changent pas. Sa nappe suit les facettes du sol coupées comme
`hub-shore.ts` ; son courant va de la source (`SOURCE`) aux deux bassins (`BASINS`) ; ses rives, le
chemin des croûtes et sa lueur dans `glow.png` en découlent. Si la rivière change de forme, revoir ces
deux constantes et `BOX`.

`forge_city.py` lance aussi `forge_train.py` : la voie du petit train de minerai (`LINE`, sa boucle ;
`VIADUCT`, la part portée par le pont de fer à la hauteur `HIGH`), écrite dans `train.data.ts` avec les
piles, la gare et les machines (`SITES`, dont le tour est dégagé des décors). Le relief ne bouge pas.
Le jeu dessine le reste : `train.ts` (marche, arrêt en gare, freinage, kart emporté par un wagon plat),
`train-layout.ts` (voitures, quai, ce qui arrête le kart), `machines.ts` (marteau-pilon, grue, roue à
godets). `hubDebug.lieu("forges", "gare" | "depart" | "pilon" | "grue" | "godets" | "viaduc")`.
