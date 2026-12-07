# Hub: the islands

`island1_map.py` generates the first island ONCE from the layout written at its top
(coast, ranges, volcano, alien crater, rivers, lakes, biome seeds, sites, roads); it is
then polished by hand. Run it with the project's venv:

    python3 -m venv .venv && .venv/bin/pip install numpy scipy pillow
    .venv/bin/python tools/hub/island1_map.py      # -> tools/hub/out/island1-preview.png

Scale: 28 672 x 20 480 map px, a 1792 x 1280 grid of 16 px cells (the terrain's facets).
A kart goes ~1.4 px/tick at 100cc (84 px/s), ~1.6 at 150cc: ~5.5 min west to east.

## Notes for the engine (step 1)

- Kart physics reads the map only through `CircuitService`: `getGroundValue` (grounds
  image, <= 0.05 = wall), `isWater`, `heightAt`, `weather.grip`, `ledges`, `lightAt`.
  Put them behind a `TerrainProvider` (height, ground, isWater, ledges, grip, light),
  `CircuitService` as one implementation, the hub's world as another.
  `RacerService.moveComputing` always runs checkpoints and items: make them optional.
- Whole-map structures that cannot scale: `mapGrounds` (number[][]), `waterMap`,
  `litMap`, the map texture, the racing line / nav grid, the sky cylinder (fixed at the
  map centre). The hub needs tiles, a local origin per chunk mesh (float32), fog and a
  sky following the camera, a far plane ~2000-3000.
- Reusable: `LowPolyBuilder` (flat shading baked in vertex colours, unlit), the props
  registry, `Terrain` (add an origin), the chase camera (`GameService.renderPlayer`),
  `ControlsService` + stick, the minimap (needs a zoomed, scrolling mode).
- `GameService` is a race monolith: extract the kart controller, chase camera, player
  sprite, kart audio and fixed-step loop so the hub can share them.
- Launching a race from the hub: keep the hub state in a root service, pause and
  dispose the hub's GPU data (never two renderers on mobile), rebuild on return.

## Notes for the weather (step 4, from pk-project)

- Source: `pk-project/src/app/modules/game/shared/weather/`. A weather is only numbers
  (`WeatherParams`), day/night presets, blended by hour (`weather-blend.ts`,
  `time-of-day.ts`): copy those almost as they are.
- To rewrite: pk-project is Y-up and lit (Lambert/Phong, shadows); we are Z-up and
  unlit. The shader injection must patch `MeshBasicMaterial`; god rays (need a shadow
  map) and the night bloom are dropped. Its uniforms are global: blend the weathers of
  the nearby biomes on the CPU at the kart's position.
- Particles are CPU-updated `InstancedMesh`es (thousands): create them lazily per
  biome, scale them by the performance profile, align their boxes with the chase camera.
- Biome lists (pk ids; C common, U uncommon, R rare):
  - coast: sunny C, neutral C, cloudy U, sea-mist U, spring-shower U, starry-night U,
    light-tide U, rainy R, storm R
  - meadow: sunny C, neutral C, cloudy C, spring-shower U, drizzle U, morning-mist U,
    rainy U, fireflies U, starry-night U, petal-whirl R, hail R, storm R
  - forest: forest C, cloudy U, drizzle U, autumn-drizzle U, leaves U, morning-mist U,
    fog U, fireflies U, rainy U, spores R, storm R
  - jungle: jungle C, monsoon C, rainy U, fog U, spores U, fireflies U, thunder-rain R,
    fairy-mist R
  - desert: sunny C, heatwave C, neutral U, mirage U, sandstorm U, starry-night U,
    cloudy R, earthquake R
  - snowy mountain: snow C, neutral U, frost U, crystal-mist U, blizzard U, fog U,
    aurora U, freezing-rain R, magic-snow R, deep-freeze R
  - volcano: volcanic C, ash C, geysers U, smog U, earthquake U, heatwave R, eruption R,
    blood-moon R
  - swamp: fog C, drizzle C, rainy U, spores U, morning-mist U, fireflies U, monsoon R,
    stalking-fog R, poison R
  - neon city / harbour: rainy C, drizzle C, fog U, smog U, sea-mist U, storm U,
    electric R, thunder-rain R, acid-rain R, fireworks R
  - alien crater: mars C, electric U, crystal-mist U, stardust U, rising-energy U,
    aurora U, solar-storm R, acid-rain R
- Gameplay hooks available: wetness and puddles, snow / ice / frost / sand cover, wind
  and gusts (to make 2D), tornado lift, geysers, earthquake.

## The desert's ruins (`place_ruins`)

`place_props` places them first (their own random numbers: the other props keep their
places, out of the ruins' cells): RUIN_SITES sites on fairly flat sand (height range
under RUIN_FLAT px over ~220 px), RUIN_APART px apart, away from the roads and the race
sites, in turn a temple (stepped platform, two rows of 6 columns, an obelisk), an
enclosure (4 x 4 wall sections with breaches, a gate: two pillars and a lintel, or
the lintel fallen), a ring of columns around an obelisk, a pair of obelisks; columns
standing, broken or fallen at random; then lone pieces (a grid of RUIN_LONE). Types:
ruincolumn, ruinbroken, ruinfallen, ruinwall, ruinpillar, ruinlintel, obelisk,
ruinsteps, ruinblock (`hub-props.ts`, solids in `island.ts`).

## The farms (`farms.py`)

`place_buildings` places FARMS barns around the village (in the meadow, facing a road
160 to 520 px away) and a windmill behind each, then calls `place_farms` (its own random
numbers, SEED + 2006: the other props keep their places). In each barn's frame (u along
its side, + toward the windmill; v behind it, away from the road):

- a farmhouse (`house` or `cottage`, through the village's `try_place`: solid, ground
  flattened) beside the barn facing the same road (HOUSE_SPOTS, first free), and its
  vegetable garden behind it: dark soil rows painted on the ground, 9 `croprow` props
  (a ridge of soil, five heads of leaves; variants: cabbage, lettuce, kale, beetroot);
- 2 to 4 `haystack`s (a dome of hay, a round bale) between the barn and the windmill;
- a paddock (PADDOCK_SIZE, the first free of PADDOCK_SPOTS) fenced with the circuits'
  `fence` (sections of about FENCE_PX px, a two-section gate on the side nearest the
  barn), 3 to 6 `livestock` inside (one model, its variant the 6th number: 0 sheep,
  1 brown cow, 2 black cow, 3 pig; one or two kinds per farm, HERDS);
- its fields: rectangular plots in a patchwork aligned on the barn (columns PLOT_U wide,
  rows PLOT_V deep, VERGE px of grass between them), within FIELD_REACH px, none over
  the yard (YARD). A plot is sown if PLOT_FREE of its cells are free: meadow, not taken,
  FIELD_ROAD px from a road (the texels follow the road's edge finely), FIELD_WATER px
  from the water (the banks' shaping skips taken cells), off the circuits and the race
  sites, not sown by another farm. Its crop (CROPS: wheat, rapeseed, lavender, ploughed
  earth, greens) is drawn in rows along its long side (row and furrow colours, widths:
  soft toon tones, each furrow ~12 % darker than its row). The rows are painted soft:
  each texel takes the share of it a row covers across its footprint (`_rows_upto`, a
  box filter: anti-aliased rows, no checkerboard where a texel is a third of a period,
  the decal read with a nearest filter up close), their contrast ROW_CONTRAST (0.45) of
  the crop's row-to-furrow difference round the field's mean, each texel's grain
  ROW_GRAIN (+/- 2 %). The paddock is painted too
  (PADDOCK: grazed grass), and the greens' plots get low `croprow`s (green kinds) along
  every CROPROW_EVERY-th row (CROPROW_MAX on the island; drawn within the small
  things' range only).

The fields are ground decals (as the circuits' ground): the farms are grouped (each
group within DECAL_MAX px), one RGBA image per group (at most DECAL_TEXELS texels a
side: about 3 px a texel; transparent outside the plots; FIELD_DECALS groups at most in
island1_map.py), packed into the decals' atlas by `export` after the circuits' (see
"The decals' atlas" below),
marked `bare`: `hub-decals.ts` reads them as painted (no sRGB decoding: the hub draws
without colour management; the circuits' decals too, else their ground came out
darker and more saturated than their map) and keeps their alpha on the CPU (512 texels a side at
most), and `hub-grass.ts` grows no wild grass where it covers half the ground, short
grass within 12 px of it (the verges). The
terrain under them stays meadow. Every sown cell (and the yards) is marked in `taken`
before the plants, flowers and small things are placed: none in the fields. Types:
haystack, livestock (solid), croprow (`hub-props.ts`, tinted per instance like the
small things; solids in `island.ts`).

The fields', the paths' and the streets' decals are also marked `soft` (flat paint):
under them the ground's shader bends each facet's normal up (`hubSoft`, the decal's
coverage, × SOFT_UP 0.8 in `hub-light.ts`), so the facets' checkerboard of light no
longer drowns the crops' thin rows; the slope's light is kept a little. No texture
read more (the decal is already read), a mix per fragment; the circuits' grounds and
the rest of the island keep their facets.

## The village's gardens and footpaths (`gardens.py`)

Once the farms are placed, `place_buildings` calls `place_gardens` (its own random
numbers, SEED + 2017: the other props keep their places) with the village's and the
hamlet's houses (`house`, `house2`, `cottage`; not the city's nor the farmhouses, which
have theirs). In each house's frame (u along its front, v behind it; its front at the
model's +y, the door at v = -half depth):

- a garden behind it (the house's width plus a little, BACK_DEPTH deep), else beside it
  (SIDE_WIDTH wide, either side): free cells only (meadow, forest or beach, not taken by
  another building, not a farm's yard or field, GARDEN_ROAD px from a road, its ground
  rising GARDEN_SLOPE px at most across it). Closed by a `hedge` (HEDGE_SHARE; a trimmed
  section 16 long, stretched along the sides like the fence) or the circuits' `fence`
  (sections of about SECTION_PX px), the house's wall closing the side along it, a
  one-section gate at the front of a garden beside the house. Inside: a vegetable patch
  on one half (dark soil rows painted, `croprow`s on them, PATCH_ROW px apart), a fruit
  tree on the other, and in GARDEN_PROP_SHARE of them a swing, a bench or a clothesline
  (`gardenprop`: one model whose parts are shown by the 6th number's bits, as the
  chalets' PARTS: 1 swing, 2 bench, 4 clothesline, 8 fruit tree);
- a footpath from the door: PATH_OUT px straight out, then to the nearest road point
  (stopping at its edge, ROAD_EDGE px from its centreline) or to the village square's
  edge (VILLAGE_SQUARE px from its centre), whichever is nearer, PATH_MAX px at most,
  never back across the house nor over another building, garden, yard or the water.
  Flagstones (grey stones, grass between) or gravel (beige), PATH_WIDTH px wide.

The paths and the patches are one ground decal (after the fields' in `island.json`
`decals`, in the decals' atlas; 2048 texels over ~4400 px, ~2 px a
texel; transparent elsewhere), marked `bare` (no wild grass on them: `hub-decals.ts`
keeps a bare decal's alpha at a texel every 4 px, 1024 a side at most). The gardens'
and the paths' cells are marked in `taken` with the farms' yards, before the plants,
flowers and small things. The terrain is unchanged. Types: hedge, gardenprop
(`hub-props.ts`; solids in `island.ts`: the hedge's section, the props' posts).

## Windows lit at night (no tool: the models)

The village's and hamlets' houses (`house`, `house2`, `cottage`), the barns (panes in
their side frames), the shops (upstairs at the back), the blocks (`block`, `block2`),
the stone towers (`tower2`: a pane per floor between the bands), the warehouses (their
two back windows), the windmills and the water mill, the chalets and mountain refuges
(`chalet`: their ground floor; the balcony's glass door still glows), the lighthouses
(the keeper's two windows), the fishing huts (`fishhut`) and the caravanserais (the
twelve arched windows outside, `lamp()` round `archway()`) have windows lit at night: `lamp()` / `lampPanel()` in
`hub-props.ts` mark a pane's vertices (red + `LAMP` (4) + 2 × its id, its day color
kept under the mark; `propModel` adds it). The hub's vertex shader (`hub-light.ts`
LAMP_VERTEX, every `litByHub` material) decodes it per vertex: by day the pane keeps
its color; with the night (uNight 0.05 to 0.75, ~18:45 to 19:30) each pane, hashed
from its id and its prop's foot, lights up at its own moment in a warm yellow-orange
glow (decoded as the other glows: red + 2), or stays dark (about a third). No new
type, material, draw call or per-pixel cost; the panes are a few quads over the
existing windows. Nothing to export: the island data is unchanged.

## The city's streets (`city_streets.py`)

`place_props` calls `lay_city_streets` once the city's buildings, parks, lampposts and
flowers are placed (its own random numbers, SEED + 2020: the other props keep their
places). The alleys between the city's lots (lines every CITY_LOT px) become streets
wherever one of the two lots beside is built or a park:

- a carriageway (asphalt, a dashed centre line, a darker gutter) CARRIAGE px either
  side of the line, a sidewalk out to SIDEWALK px (grey slabs, a lighter curb), the
  crossings' corners paved; zebra crossings (white stripes, ZEBRA_LEN px past the
  corner) on the arms of ZEBRA_SHARE of the crossings of 3 or 4 streets; a sidewalk
  along the island's roads through the city (ROAD_EDGE to ROAD_SIDEWALK px from their
  centreline: the lampposts stand on it), nothing painted on the roads themselves;
- a paved footpath from the door (the model's +y) of PATH_SHARE of the buildings
  straight out to the street or road in front, PATH_MAX px at most;
- the furniture on the sidewalks, FURNITURE px from the line, never on the
  carriageway, kept off the buildings' footprints, the sites and the props already
  there: `streetprop` (the 6th number a bit per model: bench 1 facing the street,
  bin 2, fire hydrant 4, planter 8 with a small birch in it) on FURNISHED of the
  sidewalks' stretches (the bench, as the gardens' `gardenprop` 2, its far model and
  the bus shelter's, is 6.2 model units long and ~3.7 high: ~9 px long, ~5.5 px high
  at 100 %, two seats, lower than a kart; it was 10 long and 6.4 high, ~16 x 10 px
  with its 110 %, far bigger than the kart; their places and scales unchanged);
  `trafficlight` on two opposite corners of the zebra crossings of 4 streets on the main avenues (one north-south street in TRAFFIC_AVENUE: ~1
  crossing in 3, 177 lights on island 1), its heads facing +y and +x in opposition,
  red then green every 6 s (`signalMaterial` in `hub-props.ts`, on the hub's own clock
  `HUB_TIME` in `hub-wind.ts`, advanced by the hub's service; lit at night); `busstop`
  (1: a bus shelter, its lit poster; 2: a newsstand kiosk) on SHELTER_SHARE of the
  stretches, every ~ROAD_STOP_STEP px along the island's roads, and in KIOSK_SHARE of
  the parks.

Everything painted is one ground decal (after the village's paths in `island.json`
`decals`, in the decals' atlas; 2048 texels over ~8500 px, ~4 px a texel; transparent
elsewhere), `bare`. (MAX_DECALS went from 6 to 8 for it, a sampler each; since then the
decals are packed into atlas pages: 32 at most, see "The decals' atlas".) The
painted cells are marked in `taken` before the small things. The terrain is unchanged.
Types: streetprop, trafficlight, busstop (`hub-props.ts`, PARTS for the variants;
thin solids in `island.ts`).

The network is kept coherent with the water and the island's roads:

- a stretch (crossing to crossing) is laid only when all of it, its sidewalks and
  SIDEWALK px past its ends included, is on dry ground (`wet`: the water a cell
  round, the lava, the bridges; and the late circuits' squares, `keep_off`), its
  carriageway in the city: a street never runs into the sea, a canal or the river,
  it stops at the crossing before, a dead end its sidewalk closes (the crossing's
  square: asphalt in the middle, paved round);
- a crossing whose street stops one stretch short of an island's road (the lots
  along the road left empty: their centre on it) is carried on to it along its line
  (a link: never beside the road more than LINK_ALONG px first, never through a
  building), across it when the street goes on beyond, else cut at the road's middle
  (`hlim`/`vlim`: the part kept, the crossing beyond not given that arm);
- a piece of the streets joined to no road gets the shortest link (LINK_REACH
  stretches at most), else is removed;
- the late roads (LATE_ROADS: Neon Harbour's spur down the river's west bank, Toit
  Néon's, laid after the props) are joined as the others (`late_dist`, their distance
  as `lay_late_roads` lays them, `path_distance`); `clear_late_ground` clears the
  decal on the late circuits' squares only (it cleared 48 px round the late roads: the
  streets cut short 20 px off them, their sidewalks gone);
- the paint stops ROAD_UNDER px from a road's centreline (18), under its ribbon
  (ROAD_RIBBON 26 px, `chunks.ts`): the streets and the roads' sidewalks meet the
  ribbon whatever its centreline's rounding.

`check_streets.py` measures it on the exported island (its decal read back from the
atlas: the dark texels, the dashes and zebras closed; the roads as the hub draws them,
ribbons along `roads` at their `roadHalves`): `wet` (a carriageway within WET_NEAR px
of the water, the ponds left out), `orphans` (pieces of carriageway joined to no road),
`near_misses` (a carriageway's end along the grid with a road ahead within NEAR_MISS
px, ground between), `roads_unjoined` (the island's roads through the city no street
joins), `steps` (the ground stepping more than STEP px across a junction), `networks`
(in the decal's box); `--png FILE` draws the top view with the places ringed.
`check_island.py` runs it (problems: any wet, orphan or road unjoined, more than
STREETS_SHORT_ALLOWED near misses). Before / after on island 1: wet 60 / 0 (the west
coast ~1 650, 13 000, the bay ~2 400, 12 080, the river's banks ~3 990, 8 550),
orphans 3 / 0 (the south-east quarter ~5 700, 14 200 linked to the robot factory's
road in two stretches; the quarter between the river and the sea joined to Neon
Harbour's spur), near misses 32 / 3 (left: Retro City's crossroads ~3 600-3 750,
11 850-12 000, crossings on the road itself, their paved corners read as a gap), roads
unjoined 0 / 0, steps 0 / 0; 1 812 stretches / 1 380 (10 links, 5 removed).

## The desert's oases, statues and camps (`desert_sites.py`)

`place_props` calls `place_desert_sites` right after the ruins (its own random numbers,
SEED + 2003: the other props keep their places; the cells it takes are marked in
`taken`, so the plants and the small things keep out). Every place stands in the
desert, APART px from the others, away from the roads (ROAD_CLEAR), the race sites,
the ruined sites (many taken cells together; the lone pieces only keep out of the
footprints), the circuits and the desert's edge:

- OASES in the hollows (the height minus its blur over 40 cells, lowest first), nothing
  taken in their basin: a pond of real water (wavy shore, POND_RADIUS cells: its cells
  get the water flag, their height the surface, a little under the ring around), the
  ground lowered into a basin up to BASIN times the radius (`place_props`' bank shaping
  runs afterwards), GREEN cells of meadow around it (the engine's grass grows there),
  palms on the shore and a few further, bushes, grass tufts, and a caravanserai beyond
  the basin, its gate facing the pond;
- STATUES on the high ground (the opposite score), seen from a road (ROAD_MAX), turned
  toward it: in turn a seated guardian (`colossus`) and a buried giant
  (`colossushead`: a head and a hand);
- CAMPS on the flattest sand near a road: a torch for the fire, a ring of small rocks,
  3 to 5 tents facing it, a few bushes.

The buildings, statues and tents need a ground range under MAX_SLOPE px; the ground is
flattened under them (a ring around blending in), as under the village's houses.
Types: caravanserai, colossus, colossushead, tent (`hub-props.ts`, solids in
`island.ts`: their FOOTPRINTS here are the same half extents). The caravanserai is
not a solid block: its walls are (`CARAVANSERAI_WALLS` in `island.ts`, a list of
boxes, SolidBox: the back, the two sides and the two front wings with their corner
towers, the courtyard's basin), its great gate is open (two piers and a lintel over a
passage 12 model units wide, 14 high), so the kart drives in through the gate and
rolls round the courtyard. Today: caravanserais at (16318, 12790), gate facing east
toward its pond, (21869, 15873) and (23066, 15074). Two torches (`torch`, lit at
night) flank each gate just outside its front wall (GATE_TORCH: model x ±10, 3 out;
no random numbers, the rest unchanged), so the gate reads at night.

## The salt flat and the red canyon (`desert_biomes.py`)

Two biomes cut out of the desert (BIOMES `saltflat`, `redcanyon`: no seed, the other
biomes keep every cell). `place_props` calls `carve_desert_biomes` right after
`place_desert_sites` (fin's biome and heights changed there: the desert's PROP_RULES
plants then keep out, their draws unchanged), then `place_desert_biome_props`; both
use SEED + 2008. Each zone (SALTFLAT, REDCANYON: an ellipse in cells, its edge wobbling
by EDGE of its radius) only takes desert cells. The relief eases in over EDGE_FADE
cells from its edge, and fades out near the water (PROTECT: an oasis' pond and basin
keep their ground), the lava, the bridges, the circuits, the roads (ROAD_FADE) and the
race sites (SITE_FADE):

- the salt flat: the ground brought to its own blur over SALT_BLUR cells (very flat;
  the ruins, the camp and the caravanserai in it end up on level ground); a few white
  rocks and boulders (their 6th number: PROP_TINTS 1), pale pebbles, rare bones;
- the red canyon: a floor (the ground's blur, CANYON_FLOOR_BLUR) plus TERRACES on a
  smooth noise biased up toward the zone's heart, minus winding GORGEs (where another
  noise is near 0). Each step is a smoothstep of the distance to its level's contour
  (the noise over its slope: cliffs about 2 x CLIFF cells wide, whatever the noise's
  slope; at most ~45 px per cell). The places already there (taken cells within
  SITE_GAP of each other, SITE_CELLS or more: a ruined site, a caravanserai, a statue,
  a camp) keep their ground; a lone ruined piece gets a level shelf. Props: ARCHES
  `stonearch` on flat ground (both legs free and level, ARCH_APART apart), `hoodoo`
  clusters (HOODOO_GRID, 2 to 5 within HOODOO_CLUSTER px, tint 0-2), red rocks and
  boulders (tint 2), bushes, dead trees, red pebbles (DETAIL_TINTS pebbles 5).

`ground_details.py` draws these two biomes' DETAILS last (LATE_DETAILS, after the
rivers' banks: the other small things keep their places). In the engine: LOOKS
`saltflat` (`cracks`: a hex tiling warped by the noise, raised grey cracks, a shade per
polygon, faded when a pixel is wider than ~3-8 px; `puddles`: sky-blue mirror patches
where a large noise is high, a damp rim) and `redcanyon` (`bands`: thin crisp bands
by height, 10 px, pale and red-brown, warped by the noise, evened out far away;
red-brown sandstone rock on the cliffs), both in `uGroundQ` (cracks,
bands, puddles: the 8th per-biome array of the ground's fragment shader, the cracks
and puddles not in the far island's); GRASS_BIOMES `redcanyon` (sparse dry tufts);
BIOME_WEATHERS (salt flat: sunny, mirage, starry night common; heatwave, neutral;
cloudy rare. Canyon: sunny; sandstorm, neutral, heatwave, starry night, cloudy; storm
rare); BIOME_DRIFT (canyon 0.55, salt 0.1). Solids: `stonearch` [6, 5, 25] (its two
legs, a kart passes under the span), `hoodoo` 6.5. `PROP_TINTS` (`hub-props.ts`):
per-instance colors for `rock`, `boulder`, `hoodoo`, drawn at the full prop range
(unlike DETAIL_TINTS); the salt flat's boulders hue 5 (a salt-crusted off-white, warm
grey in the shade: the snowy boulders' bluish white, hue 1, read slate blue on the
white salt). Today: salt flat 44 179 cells, canyon 40 342 cells (heights
62..249 px), 7 arches, 91 hoodoos; the 105 places of the desert inside them unchanged
and valid.

## The coast's lighthouses, fishing villages and wrecks (`coast_sites.py`)

`place_props` calls `place_coast_sites` after the other sites (the glowing forest),
before the banks are shaped again and the plants grown (its own random numbers,
SEED + 2007: the other props keep their places; the cells it takes are marked in
`taken`). Every site stands APART px from the others, away from the roads (ROAD_CLEAR),
the race sites (SITE_CLEAR), the `harbour` site (HARBOUR_CLEAR), the circuits and the
bridges. The coast is read from the sea mask: its distance on land (`d_sea`, cells), in
the sea (`d_land`), the seaward direction (down the smoothed signed distance), and the
openness (the sea's share around a point, a gaussian of OPEN_SIGMA cells: a cape has
much sea around it, a bay little):

- LIGHTHOUSES (LIGHT_APART from each other) on the most open coast (the top CAPE_SHARE
  of the coast points, 2 to 5 cells from the sea), higher ground a little preferred:
  the tower facing the sea, the keeper's `cottage` inland, a few rocks along the shore;
- fishing VILLAGES on the sheltered beaches (the beach biome, the openness under the
  BAY_SHARE quantile, the sea straight ahead for 16 cells): a `pier` in the middle and
  another one some way along (PIER_SEGMENT model units per segment, end to end from
  the first sea cell, as far as the sea goes), `fishhut`s (stilts, a deck, nets, a
  rowboat on the sand beside it) snapped to the waterline every ~76 px on each side,
  facing the sea;
- WRECKS in the shallows (1.5 to 3.5 cells from the land) off a beach, along the shore.

The lighthouses, cottages and huts need a ground range under MAX_SLOPE px; the ground
is flattened under them. Types: lighthouse, fishhut, pier, wreck (`hub-props.ts`,
solids in `island.ts` but the piers). The piers and the wrecks stand on the water
(`check_island.py` WET_OK). The lighthouse's beam turns about its upright axis in the
vertex shader (`SPINNING`, `upright`), reaching out with the night only.

## The inhabited mountain (`mountain_sites.py`)

`place_props` calls `place_mountain_sites` right after the coast's sites, before the
banks are shaped again (its own random numbers, SEED + 2013; the cells it takes are
marked in `taken`), in the mountain biomes (rock, snow, taiga), APART px between its
places, away from the race sites (SITE_CLEAR), the circuits and the roads:

- the CABLE CAR first: a valley station (`cablestation`, CABLE_LOW heights, CABLE_ROAD
  px from a road) and a summit station at the end of a straight line whose slope and
  length are fixed (CABLE_SLOPE, CABLE_SPAN: the same numbers as `CABLE` in
  `hub-props.ts`, where the valley station's model holds the cables). The search keeps
  the lines whose far end's ground is within SUMMIT_FIT px of the height the cables
  reach, the cabins CLEARANCE px above the ground all along, pylons possible every
  MAX_SPAN px, a summit or lookout preferred. The summit station's ground is set to
  that height, each `cablepylon`'s scale makes its arm reach the cables (PYLON_SCALE).
  The summit station is variant 1: no cables nor cabins of its own;
- HAMLETS: 3 to 6 `chalet`s around a `well` on the flats of middle height
  (HAMLET_HEIGHT, a ground range under 60 px), near a road, facing the well or the
  road, woodpiles (`log`), pines and rocks around;
- REFUGES on the passes (saddles of the smoothed relief: a negative Hessian
  determinant, a gentle slope, REFUGE_HEIGHT): a stone chalet facing downhill among
  boulders.

The ground is flattened under the buildings (a two-step ring blending in). A chalet's
variant (the prop's 6th number, bits): 1 its roof snowed under (in the snow or above
SNOW_ROOF px), 2 its walls of stone. Variants and cabins are `PARTS` in `hub-props.ts`:
each part's vertices carry `hubPart` (bit, wanted value, motion), the instance its
variant (`hubHue`); the vertex shader folds the parts not shown and moves the two
cabins along the cables, one up, one down, a round trip in `CABLE.trip` units of the
wind's phase. Solids in `island.ts`.

## The alien ship's crash crater and its teleport pad (`alien_crash.py`)

The race `alien-ship` is an interior: it is not laid into the island (as the Jungle
Volcanique is), it is entered by a teleport pad.

- Relief (`generate`): the crater (ALIEN_CRATER: a bowl 0.08 deep, a 0.04 rim), the
  dunes and mesas faded out of it (`crater_calm`: back beyond 1.05-1.7 crater radii),
  then the furrow the ship ploughed coming in from FURROW_ANGLE (`carve_furrow`: from
  FURROW_FROM radii down to FURROW_TO under the ship, deepening and widening as it
  goes, lumpy banks of sand on each side, the rim broken where it crosses it).
- Layout (`crash_layout`, at import): the pad on the rim (PAD_ANGLE, PAD_RR: the
  site's position, a small PAD_FLAT plateau instead of the sites' usual one), and the
  junction south of the crater (JUNCTION_RR) where the desert road now skirts the rim
  (the old road through the crater split there: `ROADS` 8 ends at the junction, the
  road on to the space centre and the pad's spur road are appended after the mushroom
  trail, `TRAIL_ROAD` keeps the trail's index for its wooden bridges).
- Props (`place_crash`, first in `place_props`, SEED + 2009): the `alienship` on the
  bowl's floor, its nose toward where it slid (away from the furrow); `aliendebris`
  (tinted per instance: DETAIL_TINTS, red kept at 1 so its glowing parts decode)
  along the furrow, around the ship and before the crater; rocks and pebbles on the
  furrow's banks, boulders before the nose. The crater (CRATER_TAKEN radii), the
  furrow and the pad are marked in `taken`: the ruins, the desert's sites, the plants
  and the small things keep out.
- Export: the site gets `"entry": "pad"` (PAD_SITES). The engine (`hub-markers.ts`)
  draws a pad there instead of an arch (a disc with glowing circles whose waves run
  out in the shader, three emitters, a column of light with rising bands); the kart
  driving onto it (within PAD_TRIGGER px, on the ground) sets `HubService.padEntered`
  and the hub's page flashes, then starts the race as Enter does. Not when the kart
  starts on it (back from the race) or is teleported there: it must drive off first.
- The ship's model (`hub-props.ts`): a 16-sided lens tilted nose down, half sunk in
  the sand, a bank of sand before it; a glass cupola ringed with portholes, running
  lights on the rim (a few dead), the engine ring under the raised back, three swept
  vanes (one snapped), a plate torn open (its ribs). Solid: a circle (radius 74).

## The glowing mushroom forest (`place_glow_forest`)

The biome `mushroom` (a seed east of the Forêt Potage, a trail through it). Its props
on jittered grids (GLOW_RULES: glowgiant, glowtall, glowshroom, glowcluster), each with
a 6th number: its color (an index into GLOW_TINTS, the same order as `hub-props.ts`;
in patches: a smooth noise plus a little random). Their light: each one's color times
its power splashed (a gaussian, its spread in cells) on a map, a pixel per cell over
the biome's box, `GLOW_MAX * (1 - exp(-sum * GLOW_EXPOSURE))`. One glow map for the
island (`glow_atlas`): the lights of a few zones (this forest's, the crystal waste's,
the glowing swamp's, Forêt Potage's fire and Toit Néon's neon: added at export once
their props are placed)
laid on the whole map (where boxes overlap, the first light's where it shines), cut in
tiles of GLOW_TILE (32) cells, the lit tiles side by side in `glow.png` (sRGB, slot 0
black, each tile with a GLOW_GUTTER (1) px border of its neighbours' light so the
filtering blends across tiles), `island.json` `glow` = {image, boxes: [{x, y, width,
height (map px)}] (per light, for the record), tiles: {size (map px), columns, rows,
across (the image's columns of slots), gutter, index (per tile, row by row: its slot,
0 dark)}}. The shader (`hub-light.ts` hubGlowAt) reads the point's tile in a small
index texture (a texel per tile: its slot's column and row), then its light: two reads
per fragment whatever the number of lights (no per-box test, no limit but 256 slots
across and down; check_island.py checks the lights (GLOW_LIGHTS), the index's size and
the image's). The engine adds it to every
facet's light (`hub-light.ts` HUB_GLOW: ground, roads, props, grass, water), x0.2 by
day up to x1.15 at night.

## The crystal waste (`crystal_waste.py`)

A third biome cut out of the desert (BIOMES `crystalwaste`, « Désert de cristaux »: no
seed), east of the red canyon, between it and the eastern coast (CRYSTALWASTE: an
ellipse in cells, its edge wobbling, only over the desert left: `zone_mask` of
`desert_biomes.py`). `place_props` calls `carve_crystal_waste` after the mountain's
sites (every site already placed keeps its place; the desert's plants then keep out,
their draws unchanged), then `place_crystal_waste_props`; both use SEED + 2019. Its
relief: a dark plateau, the ground brought to its blur (PLATEAU_BLUR) plus
PLATEAU_LIFT px and a little roughness, eased in over the zone's edge and faded out
near the water, lava, bridges, circuits, roads, race sites and every taken cell (the
ruins, the colossus head and the lighthouse inside keep their ground). Props (6th
number each):

- `crystal` (CRYSTALS: giants rare, ~10, then medium and small clusters, deeper than
  a share of the zone), hue an index of GLOW_TINTS (CRYSTAL_HUES: 3 amethyst, 2 cyan,
  4 pink, in patches): white and grey facets glowing (TINTED in `hub-props.ts`: the
  instance's tint over them), solid radius 7. Their light splashed on their own glow
  map (GLOW_MARGIN cells round the zone), the second box of `glow.png`;
- `petrified` (PETRIFIED, in the ring of the zone's edge: depth < PETRIFIED_RING),
  its trunk along the model's x (both ends free): hue 0 rust, 1 ochre, 2 amethyst
  (PROP_TINTS), + 3 for a broken stump standing with its fallen pieces (STANDING of
  them), else a fallen trunk in three pieces (PARTS, mask 3); solid [13, 4];
- dark rocks and boulders (PROP_TINTS index 3), basalt and pale pebbles
  (`ground_details.py` LATE_DETAILS).

In the engine: LOOKS `crystalwaste` (the salt's polygon cracks with `deep`: darker,
black cracks, the 4th number of `uGroundQ`; pale shards as specks); no grass;
BIOME_WEATHERS (starry night and stardust common; sunny, neutral; crystal mist and
aurora rare); BIOME_STARDUST 0.35 (glittering dust always in its air), BIOME_DRIFT 0.2.
Not in LANDMARK_TYPES (the landmarks don't take TINTED's tints). Today: 19 532 cells
(x 24 750-27 780, y 13 400-16 080 px), 234 crystals (9 giants), 152 petrified trunks
(59 standing), 28 dark rocks; glow map 400 x 538 (the forest's 400 x 345 over the
crystals' 214 x 192).

## The glowing swamp (`swamp_glow.py`)

The biome `swamp` (two seeds in the south, its ponds: island1_map.py `ponds`) made
mysterious, no new biome. `place_props` calls `place_swamp_glow` after the banks are
shaped around the buildings (the banks' heights unchanged; its own random numbers:
SEED + 2025), before the generic plants: the swamp's PROP_RULES (reeds, dead trees,
bushes) fill the cells left, every other biome unchanged. Only the swamp's ponds count
(`data["ponds"]` minus the lakes: no river, no lake, no sea). Props:

- `swamptree` (TREES: a jittered grid, kept 80 % by a pond fading to 12 % TREE_NEAR
  cells away): a mangrove / bald cypress on arched aerial roots, knees in the mud,
  flat layered crowns, Spanish moss hanging in strands (SWAY: its moss shivers); hue
  (PROP_TINTS, in patches) 0 olive, 1 grey-blue, 2 russet; solid radius 3 (the trunk);
- `glowreed` (REEDS, on the banks: land 1 to BANK cells from a pond): a clump of
  thin cattails whose slim heads glow (TINTED: GLOW_TINTS 1 green or 2 cyan, in
  patches), two tiny glowing caps at their foot; no obstacle;
- the forest's `glowshroom` / `glowcluster` (SHROOMS) on the banks and at a tree's
  foot (TREE_SHROOMS), green or cyan;
- `wisps` (WISPS, over the ponds at least WISP_REACH cells from the land): 3 to 5
  glowing balls (a FAUNA type, `hub-props.ts`: moved in the vertex shader) drifting
  in wide loops 4 to 8 model units over the water, bobbing and pulsing, shown only at
  night; hue 0 green, 1 blue, 2 yellow-green (their red tint kept at 1: the glow's
  decoding). In `check_island.py` WET_OK;
- boardwalks the kart drives across, over the narrow ponds (BOARDWALK_SPAN of water,
  all of it pond, from a free bank to a free bank, BOARDWALK_APART apart, at most
  BOARDWALKS; no river nor lake straight on from the far end for WALK_RUNOUT px,
  `dry_ahead`: the kart driving off it lands on the bank, not in the water beyond a
  thin strip of mud; a pond straight on within WALK_GAP px of the far end: the
  boardwalk carried over it and the mud before it, `carry_over`, if at most
  WALK_CARRIED px long then, else kept as it was: WALK_GAP 40, WALK_CARRIED 360 gave
  the two that ended 32 px short of a pond, from (9 856, 18 800) and (10 496, 18 208)
  heading west, a dry way off, the 14 others unchanged): the forest trails' wooden bridge spans (WALK_TYPE `bridgewood`, 24 px
  each, stretched 85-115 % to fit, their handrails solid as on the roads), 6 px onto
  each bank; the pond's points in their strip (WALK_HALF px each side, beyond the
  handrails) become a bridge's deck (`bridges.lay_walkway`: water + bridge bits, the
  deck's height eased from one bank's height to the other's, at least WALK_CLEARANCE
  over the pond; the decks laid once all the boardwalks are chosen; the mud between two
  ponds a carried boardwalk crosses brought to the same floor, its spans level from
  one bank to the other, no step); no plant on them
  nor WALK_CLEAR px beyond their ends (refused as placed: the random numbers drawn as
  before, the rest of the swamp unchanged); a swamp cabin (`fishhut`, its ladder
  toward the water) beside the far end of a few (CABINS, CABIN_APART apart, on fairly
  flat swamp ground, to one side of the boardwalk: the way off it open).

Their light (the reeds' and mushrooms' splashed and blurred, the wisps' softer and
wider over the water) is the third box of `glow.png`, cropped to where it shines. In
the engine: BIOME_WEATHERS `swamp` (morning mist, fireflies and fog common; « Feux du
marais » `marsh-lights`, a night of green-blue haze and fireflies, uncommon). Today:
395 swamp trees, 1 051 glowing reeds, 183 + 125 small glowing mushrooms, 113 wisps,
16 boardwalks (103 spans, 574 deck points), 5 cabins; glow box 424 x 348. Drive one:
(13183, 16100) heading south across the pond to (13183, 16370). The 16th, which ended
on a one-cell strip between its pond and the river (11 797, 15 683, heading
south-west), now crosses a pond lobe at (13 076, 14 952) heading east-south-east (the
first 15 and the rest of the island unchanged).

## Lava Works' valley of forges (`forge_valley.py`)

Lava Works is raced outdoors and not laid into the island (no relief generator of its
own, the decals all used): its site (x 25 088, y 7 373 px, the volcano's south-east
foot) is dressed instead. `export` calls `dress_forge_valley` last, after the trails
(every other site, road, trail and prop is unchanged; the valley's plants, CLEARED,
removed), with SEED + 2024. The valley's frame: its axis the way the road comes in
(AXIS_LOOK px back), its centre SHIFT px past the site, an ellipse HALF_LENGTH x
HALF_WIDTH px. In it:

- relief: the floor lowered FLOOR_DROP px, the flanks raised up to WALL_RISE px (times a
  noise, WALL_NOISE) from WALL_UP to their crest, eased out by WALL_OUT, faded out at
  the mouth (MOUTH) and near the circuits (CIRCUIT_FADE); the walls opened round the
  roads (ROAD_GAP: the road keeps only the floor's smooth drop, at most ~8 px below its
  former profile, no fill) and notched round the trails (TRAIL_GAP); water and bridges
  untouched;
- ground: BIOMES `forgevalley` (« Vallée des forges », no seed) inside the ellipse
  (GROUND, its edge noisy). Engine: LOOKS `forgevalley` (black cinders, cracks with
  `deep`, rusty specks), no grass, BIOME_WEATHERS (volcanic and smog common; ash,
  heatwave, neutral; blood moon rare), BIOME_EMBERS 0.3 (the weather's embers always
  rising there: no new particle system);
- lava (the lava bit, A_LAVA): a pool at the head (HEAD_POOL), two winding canals
  (CANALS in the valley's frame, MEANDER) down either side of the road into a basin and
  a small pool (END_POOLS), never within LAVA_CLEAR px of a road, a trail or the site;
  their surface LAVA_DROP px under the ground, never rising downstream, the banks at
  least LAVA_BANK px above it;
- props: `forge` (FORGES, 6: dark brick hall, iron roof, glowing ridge vent and
  windows, glowing furnace mouth under its hood at the front, two tall smoking
  chimneys; solid [32, 22]: its walls and furnace, the stone slab round its foot driven
  onto; a landmark), the ground flattened under each, front toward
  the axis (the head's foundry down the valley); `crucible` (a vat of molten metal by
  the forges, solid 10); `minecart` (rails 24 long along y on iron girders, from three
  forges toward the road; hue 0 with its wagon of glowing ore (PARTS bit 1 off, solid
  [4.2, 5]), 1 the rails alone (SOLID_VARIANTS 1: 0, none), always alone over the lava:
  the canals' footbridges; WET_OK in `check_island.py`); slag heaps (SLAG: rocks and
  boulders, PROP_TINTS index 4, black); lampposts along the road (LAMPS).

Today: 717 lava points, 6 forges, 6 crucibles, 20 rail segments, 27 slag rocks, 6
lampposts.

## Route des illusions' garden (`illusion_garden.py`)

Route des illusions (« une route de montagne sous la lune ») is raced outdoors; its
track is now laid on the salt flat east of the garden (see "Circuits laid into the
island"), the garden still dressed at its former site (x 17 777, y 17 408 px, on the
salt flat at the end of its two roads) is dressed instead, after its map (gilded
mirrors round the track, a huge moon over purple mountains). `export` calls
`dress_illusion_garden` last, after Lava Works' valley (every other site, road, trail
and prop is unchanged; the garden's plants, CLEARED, removed within REACH px of its
CENTRE), with SEED + 2027. In it:

- relief: a belvedere (BELVEDERE off the site), its top flat TOP px round (RISE px over
  its median ground there), eased into the ground out to FOOT px (its edge wobbling by
  EDGE_NOISE), only ever raising, faded out round the roads (ROAD_GAP: the roads in
  keep their profile); the ground flattened under the stairs and the arches (each arch
  on its own level up the belvedere's slope: none leaning on its foot);
- props (each on a free disc, RADIUS model units, away from the roads (ROAD_KEEP), the
  site (SITE_KEEP), water and the props kept): `impossible`, PARTS variants by bit:
  1 an endless stair (four flights round a square on corner pillars, the last over
  the first landing, a glowing moon in the middle; solid [15, 15]) on the belvedere's
  top (STAIR_TOP) and on the flat (STAIRS); 2 an arch to nowhere (its doorway hung
  with another sky, glowing, from 9 up: driven under; floating steps climbing on from
  its top; solid: its two legs [3.25, 3.25, 14]) in an alley from ALLEY_FROM up to the
  belvedere's rim (ARCHES, turned to be driven through); 4 a cube's frame balanced on
  one corner (a moon inside; solid 7) at CUBES; a landmark. `monolith`, PARTS variants:
  1 a polished monolith, its broad faces a glowing sky gradient (solid [6.5, 3]) at
  MONOLITHS; 2 a gilded standing oval mirror (solid 2.2) in a ring round the site
  facing it (MIRROR_RING); 4 a moon lantern (solid 1) along the alley and round the
  belvedere's rim (its disc at least the point under it: thinner than a cell). Solids
  per variant: `island.ts` SOLID_VARIANTS. `floatrock`
  (FAUNA in `hub-props.ts`: a big rock ~30 high and two small ones circling it, each
  turning and bobbing in the vertex shader, tints by its 6th number; no solid): a few
  round the belvedere's stair (STAIR_ROCKS), the rest over the garden (FLOAT_ROCKS,
  FLOAT_APART apart).

Today: belvedere (18 496, 17 078) top 138 px; 4 arches, 2 stairs, 3 cubes, 11
mirrors, 8 monoliths, 13 lanterns (6 along the alley, 7 round the rim), 16 floating
rocks.

## Dédale Ninja's hidden village (`ninja_village.py`)

Dédale Ninja is raced outdoors (its maze now laid into the island just south of here,
see "Circuits laid into the island"; this was written before): its former site (x
6 021, y 3 686 px, on the sakura hills), the crossroads its spur road leaves from, is
dressed. `export` calls
`dress_ninja_village` last, after the forge valley (every other site, road, trail and
prop is unchanged; the plants and small things under its pieces, CLEARED, removed),
with SEED + 2026. Its frame: u along the road at the site, v across it toward the lower
side (the pieces at (along, across) px from the site). In it:

- relief: terraces flattened to their median (YARD, GARDEN) and a low butte
  (COMPOUND, raised 8 px), eased out over their last numbers, every change softly
  capped at MAX_RELIEF px, faded to nothing within ROAD_GAP of a road (the road's
  profile untouched: no fill), TRAIL_GAP of a trail, near the circuits and the water;
  today -19..+26 px;
- (the small maze that stood uphill of the road, MAZE_SIZE cells of MAZE px, is gone
  since the real one was laid: its random numbers are still drawn, so every other
  piece stays where it was; its terrace and its clearing gone, the slope and its
  plants left as they were);
- the compound on its butte (HALLS): `dojohall` 2 facing the maze, two pagodas (16),
  the bell pavilion (8), a torii (32) and lanterns before the hall;
- the training yard (across the road): `ninjaprop` 1 (training dummies, DUMMIES rows),
  2 (shuriken targets at its end, facing them), a bamboo palisade on three sides (open
  toward the road), lanterns at its gate;
- the koi pond (POND: the island's water too far, dug here): its water one level under
  the garden's lowest ground, the banks above it, the water bit set; `ninjaprop` 4 (Dojo
  Sakura's red arched bridge, 64 long along y, its deck's crown at z 0) across it along
  v, the kart drives over it: centred on the pond's crossing at its middle, scaled
  (BRIDGE_SCALE, 115-145 %) for its ends to reach the banks (any water left beyond its
  ends filled up to their height: its abutments); the pond's points under it are a
  bridge's deck (`bridges.lay_walkway`) at its floor's height along the arch (BRIDGE_FLOOR:
  1.75 model units at the ends, 9.75 at the crown, times its scale), its rails solid
  (WET_OK in `check_island.py`); reeds and water lilies (`reeds`, `lilypads`, their
  tints: drawn round the pond's middle as before, then those on the bridge's way and
  30 px beyond its ends dropped, the village's random numbers unchanged), lanterns
  beside its ends;
- `watchtower` (TOWERS, 5, the last by the spur road at the maze's gate: four leaning stilts braced crosswise, a plank parapet, a
  hipped roof of dark shingles, a paper lantern glowing at night, a ladder at its front
  turned toward the village; solid [7, 8]); cherry trees round the compound and the
  pond (SAKURA).

`ninjaprop` is drawn in variants (PARTS bits 1, 2, 4; SOLID_VARIANTS 2.2, [4.2, 1.4],
[0.6, 24, 14]: the footbridge's rails only, the kart on its deck between them; the
footbridge's geometry lowered by its crown, `LowPolyBuilder.lift`). Today: 18 bamboo sections, 6 stone
lanterns, 1 hall, 2 pagodas, a bell pavilion, a torii, 9 dummies, 3 targets, the
footbridge, 5 watchtowers, 16 cherry trees, 16 reeds, 9 lilies; the pond 85 points; the footbridge at
(6415, 3777), scale 145, 35 deck points, floor 234 to 251 px (drive it from (6352,
3687) heading 35 degrees, toward the south-east).

## Soft steps (`soft_steps.py`)

Where the ground went abruptly from one level to another (the sites' plateaus' rims,
the banks of the flattened bands, the mesas' and dunes' crests, the mountains'
terraces), its facets made angular steps. `export` calls `soften_steps` after every
site is dressed and before the footings (no random numbers):

- a step: along a row or a column, a rise of STEP_MIN (10) px or more over one or two
  cells, the ground flat on both sides (FLAT_SHARE of the rise per cell at most); an
  edge: a point where the ground goes from flat (FLAT, 3 px per cell) to steep
  (STEP_MIN) from one cell to the next (a step's top and foot);
- the steps' and edges' points and REACH (2) cells round them eased toward their 3x3
  mean, PASSES times (SHARE by distance), each point kept between its neighbours'
  lowest and highest (no spike); the slope never grows beyond the steepest within the
  reach (nor beyond CLIFF): the points where it would are left out and the rounding
  done again (CHECKS), the last ones put back;
- never touched: the roads and ROAD_KEEP cells round their centrelines (their
  shoulders), the trails (TRAIL_KEEP px), the water, lava, bridges and sea and
  BANK_KEEP cells round them, the circuits and CIRCUIT_KEEP cells round their squares,
  the dressed sites kept (SITE_KEEP px: their terraces and plateaus are wanted), the
  big solid props' footprints and PROP_KEEP px round them, PROP_RING cells round every
  other prop but those following the ground (LOOSE: plants, stones, wildlife), and the
  cliffs (steeper than CLIFF, 48 px per cell) and a cell round them.

The dressed sites are not listed by hand: the export takes each dressed site's position
through `site_dressed(fin, id)` (island1_map.py), which records it in
`fin["dressed_sites"]` (`soft_steps.dressed_site`; a site dressed twice fails), so a
new dressing module is kept by default. Toit Néon and Visite Urbaine have no relief
of their own but are kept (the city's flat lots: nothing to round off there, 37
points of the city's east edge, 5 px at most, stay as laid); Station orbitale is
`kept=False`, rounded like the rest (within SITE_KEEP of it lie the desert's dunes:
kept, their crests and feet came back angular, up to 18 px, a faceted dune right in
front of the launch pad; its pieces stand on their footings either way); the gala,
recorded kept, is dressed after the rounding, so its ground is the rounded one;
the alien ship's crater is recorded where it is laid (`place_crash`). The rounding
fails if it moved a point within SITE_KEEP of a kept site, and prints the sites kept
and rounded. The woods' variety (woodland.py) keeps DRESSED_KEEP round the sites
already recorded the same way.

`python tools/hub/soft_steps.py [island dir]` counts the steps and edges of an exported
island (off the water, roads, bridges, lava and 2 cells round them) and lists the
biggest. Today: 15 104 step points and 15 812 edges before, 5 512 and 5 503 after
(what is left: the dressed sites, the circuits, the roads' and the water's edges, the
cliffs); off the kept ground 9 862 step points and 11 224 edges before, 383 and 970
after; 102 887 points moved (up to 45 px, half of them under 3.4 px); the steepest
slope unchanged (228 px per cell, a cliff), 47 px per cell at most on the moved
points; no spike, no big prop floating. To see: (15 455, 11 980) heading north
(rotation 180: a 45 px step at the desert's rim, now a ramp over 6 cells), (18 169,
8 160) heading north (the slope under the cable car), (19 619, 13 446) (the dunes).

## Big props' footings (`footings.py`)

The engine stands a prop at the ground's height at its centre: a building, a ruin or a
large piece laid on a slope showed its downhill feet floating. `export` calls
`lay_footings` last, once every prop is laid (no random numbers): for each big solid
prop (FOOTPRINTS and RUIN_FOOTPRINTS from `island1_map.py`, FOOTINGS and, by hue,
FOOTING_VARIANTS here: the engine's solids, a pair of feet taken as their whole span),
biggest first, the points under its footprint and one cell round it are levelled to
the height at its centre (the prop stays where it was, at the same height), eased into
the slope over EASE (three rings of 16 px), when the ground there dips more than
TOLERANCE px below that height. Never touched: the roads, the trails (TRAIL_KEEP px
round their centrelines), the bridges, water and lava and BANK_KEEP cells round them,
the sea, the circuits laid into the island, the points a bigger prop levelled before;
a footprint straying more than MAX_STEP px from its level (a cliff) is left as it was
(no spike: `check_island.py` still finds none).

Today: 66 of 1 212 big props levelled (worst dip 28 px; 20 hoodoos, 23 ruin pieces, 4
watchtowers, 3 crucibles, 3 garden pieces, 2 stone arches, 2 cable pylons, 2 wells,
a tower, houses, a warehouse, 2 dojo halls, a fishing hut...), none left on a cliff.

What is left, against a kept point (the ground there may not move), the models carry
down themselves: hub-props.ts's FOOTING_Z (-35 model units, ~50 px drawn) extends the
base of the types in PLINTHS (house, house2, ruinwall, ruinfallen, watchtower, forge,
crucible, lighthouse, fishhut, chalet, hoodoo, and the dojo halls' pagoda, variant 16)
under the ground: the plinth, the brick foot, the lighthouse's base, the fishing huts'
stilts, the watchtowers' foot stones longer (no extra triangle; a hidden box for the
fallen column and the pagoda, a prism under the hoodoo). Checked in game: the houses
stand on levelled ground (at most 3 px across their 121 footprints: no wall shows
below the door), the ruined walls' extended base is their darker base course
(RUIN_DARK), so the plinths keep their colors and depth. `floating` measures each big
prop as the engine draws it (its height at its centre on the ground's facets, 17 x 17
points across its footprint, less what its base reaches down; the gate's lintel,
AIRBORNE, skipped): the export prints the props still floating more than TOLERANCE px,
`check_island.py` counts them (`props_floating`, PROPS_FLOATING_ALLOWED 0). Before the
plinths 8 (a crucible by the lava at (24 955, 7 047) 21 px, the pagoda at
(5 306, 3 279) 13, the lighthouse at (4 200, 2 440) 7, a forge at (25 887, 7 274) 6, a
ruined wall at (26 357, 16 483) 5, a fishing hut at (10 750, 1 797) 5, a fallen
column, a hoodoo); now none.

## The woods' variety (`woodland.py`)

The generic woods (meadow, forest, taiga, the low mountain's pines: BIOMES) repeated a
few models. The export calls `dress_woodland` last, after the ninja village (its own
random numbers, SEED + 2030): a small share of their trees (oak, birch, pine, as each
biome lists; none with a 6th number) is replaced in place by `woodland`, a prop drawn
in variants (PARTS bits; SOLID_VARIANTS in `island.ts`):

- 1 a clump of three slender silver birches (white bark, black marks, pale crowns),
  solid 3; 2 an autumn broadleaf (russet, orange, gold crown, fallen leaves), 3; 4 a
  dead tree, grey and bare, snapped high, 2.6; 8 a mossy trunk fallen along x, its root
  plate up, mushrooms along it, [14, 3]; 16 a mossy stump, 3.2.
- The birches and the autumn trees come in groves: the island cut in GROVE (1100 px)
  squares, each drawn a theme (birch, autumn or none, the biome's odds); a tree in a
  themed grove becomes its variant at the biome's share, elsewhere a few become dead
  trees, fallen trunks or stumps.
- A fallen trunk only where it lies flat (FALLEN_SLOPE between its ends), its length
  clear of water, roads (ROAD_CLEAR), trails (TRAIL_CLEAR) and any other prop's foot
  (FALLEN_CLEAR); else a stump.
- No variant within BUILDING_KEEP of a made thing (not a plant), DRESSED_KEEP of the
  sites already dressed (recorded in fin["dressed_sites"]: the alien crater, forge
  valley, illusion garden, ninja village), SITE_KEEP of the others; the other biomes (swamp, jungle, sakura...) untouched.
- Sizes: of the trees kept, SAPLINGS become small (55..78 %), GIANTS big (135..165 %,
  far from the roads and buildings only).

The variants sway in the wind (SWAY, `partSwayMaterial`: the parts not shown stay
folded, unmoved). Nothing is added or moved. Each tree's numbers are drawn by its
place (local_random.py: removing or adding trees somewhere changes no other). Today:
forest 162 autumn, 64 birch clumps, 71 dead, 52 fallen, 75 stumps; meadow 48, 35, 14,
3, 27; taiga 168 birch clumps, 68 dead, 43 fallen, 80 stumps; rock 10 dead, 2 fallen,
8 stumps (920 in all); 174 saplings, 142 giants.

## The countryside's landmarks (`landmarks_country.py`)

Two points of interest in the meadows and forests. The export calls
`place_country_landmarks` after the woods' variety and before the footings (its own
random numbers, SEED + 2033): every other site, road, trail and prop stays where it was
(only the plants under the new props are removed).

- Water mills (`watermill`, MILLS = 3 at most, MILL_APART px apart): a stone ground
  floor, a half-timbered upper floor (plaster, dark posts and braces), a tiled roof,
  and in front (+y, facing the river) a short stone-lined millrace along x with its
  water and a sluice gate; its paddle wheel turns (SPINNING, about the model's y at
  z 8, as the windmills' sails, but `current`: one slow, steady turn in CURRENT_TURN =
  8 s on HUB_TIME whatever the wind, the same program as the sails, only a uniform
  `uSpinCurrent` differing). Laid on dry land MILL_RIVER cells from a river (not a
  lake), WAY px from a road's or trail's edge with the river between neither (the
  river's nearest water within RIVER_WAY of a way: it runs beside one), far from the
  bridges, sites and made things, on ground varying less than MILL_FLAT; levelled to
  its centre over MILL_LEVEL cells, eased over MILL_EASE (never the water's first cell,
  roads, trails, circuits). Solid: `WATERMILL_WALLS` (its house, its race and wheel).
- A ruined castle (`castle`, variants: PARTS bits, SOLID_VARIANTS): 1 its curtain wall,
  half 40, crumbled, four chipped round towers, a breach 16 wide in its front down to
  low rubble (`CASTLE_WALLS`, a list of boxes: the kart drives into the courtyard); 2
  its truncated keep (~44 high, [13, 13]); 4 fallen blocks (radius 5); ivy on them.
  Its courtyard (variant 1, half 38: its FLOOR_PROPS, no grass) is paved in the model
  (`courtyardPaving`): worn earth (CASTLE_GROUND) a little above the ground, an 8 × 8
  grid of flagstones in the castle's three stone shades, of uneven sizes, about one in
  four missing (a fixed hash: no random numbers).
  On the best clear hilltop (the highest point within HILL cells, RISE px above the
  lowest within LOW, below TOO_HIGH, in the countryside, far from the ways, water,
  sites and made things, a road within CASTLE_ROAD_FAR), at CASTLE_SCALE, its breach
  facing the nearest road. The hilltop is levelled to its mean into a plateau (its
  reach plus PLATEAU cells), eased over PLATEAU_EASE cells (smoothstep: no spike), the
  plants on it removed. A landmark (LANDMARK_TYPES: seen from afar).
- The castle's trail: trails.py's search (never steeper than MAX_GRADE, around the
  water, circuits, sites and solid props) from just outside the breach to the nearest
  road, smoothed, on into the breach where it stops (BREACH_IN: its round end short of
  the paving, never showing between the flagstones); a narrow band of ground
  eased under it, the plants along it removed; appended last to the trails.

Today: mills at (12 128, 7 392), (11 136, 9 888) and (10 032, 11 824) along the Grand
fleuve; the castle at (11 840, 5 984) (rise 58 px), its trail 387 px (stopping at the breach).
Two torches (`torch`, lit at night) flank the breach outside the curtain wall
(BREACH_TORCHES: model x ±12, y 45; no random numbers), the trail running between them.
The castle's trail search is `trail_to` (shared with the sakura temple's, below).

## The hills' landmarks (`landmarks_hills.py`)

The last points of interest of the countryside. The export calls
`place_hill_landmarks` after the dressed sites, before the steps are rounded and the
footings laid (its own random numbers, SEED + 2052): every other site, road, trail and
prop stays where it was (only the plants under the new props and along the new trail
are removed; the heights change only round them).

- Stone watchtowers (`castle` variant 8, hub-props.ts `stoneLookout`: no new type, a
  landmark as the castle), TOWERS = 3 at most, TOWER_APART px from each other and from
  the castle: a round tapering shaft (~50 high with its fire) on a battered footing
  carried down under the ground (footings.py PLINTHS, FOOTING_VARIANTS castle 8), two
  string courses, slits, its door facing the nearest road under a slit lit at night
  (`lamp()`), corbels, a parapet with merlons and, on top, a signal fire in an iron
  basket (flames, embers: `bright`, glowing at night). Solid: radius 8.6. On crests of
  the meadow, forest, taiga and rock (low mountain) biomes: the highest point within
  CREST cells, RISE px above the lowest within LOW, below TOO_HIGH, far from the ways,
  water, sites and made things, a road within TOWER_ROAD_FAR; the highest rise first.
  Levelled to its centre under its reach, eased over TOWER_EASE cells; the plants
  within TOWER_CLEAR px removed.
- A sakura temple in the sakura biome, TEMPLE_SITE px at least from Dojo Sakura and
  Dédale Ninja: on the flattest local high point (TEMPLE_FLAT) with a road between
  TEMPLE_ROAD px, its front toward that road. A mound: its top (TOP px round the
  centre) levelled BUTTE px above the ground at its steps' foot, its sides eased over
  RUN px; on it a small shrine (`dojohall` 2 at 45 %), a torii (`dojohall` 32) at the
  top of the steps, two stone lanterns (`dojowall` 2, lit at night) before the shrine
  and two at the steps' foot; a flight of stone steps (`dojowall` 8, hub-props.ts
  `templeSteps`, 24 × 12.4 model units rising 6 toward -y, at STEPS_SCALE so it runs RUN
  px) up the mound's front, the ground under it a ramp of the same slope (`_ramp`: the
  engine stands the steps at the ground's height at their centre); the kart climbs
  them (SOLID_VARIANTS dojowall 8: 0; FLOOR_PROPS: no grass on them). SAKURAS cherry
  trees round the mound, off the steps and the shrine.
- The temple's trail (`landmarks_country.trail_to`): from beyond the steps' foot to the
  nearest road, walking round the mound; appended last to the trails.

Today: watchtowers at (18 192, 7 296) rot 326 (rock, rise 124 px), (7 200, 14 144) rot
280 (meadow, 50 px) and (8 464, 8 464) rot 284 (forest, 41 px); the temple at (6 304,
8 304) rot 96 (its steps facing west), 10 cherry trees, its trail 1 235 px.

At night (`hill_lights`, called by the export right after `place_hill_landmarks`, the
glow map made then): each watchtower's signal fire lights the ground round its foot
(FIRE_TINT 255, 140, 24, FIRE_POWER 0.7, FIRE_SPREAD 3.2 cells at TOWER_SCALE[0]: high
on its tower, a wide faint pool), and the temple's four stone lanterns (the `dojowall`
2 within TEMPLE_LANTERNS px of its steps, not Dojo Sakura's) a small amber one each
(LANTERN_TINT 255, 176, 84, LANTERN_POWER 0.45, LANTERN_SPREAD 1.4 cells), through
`splash_light`: a box of their own each (LIGHT_PAD cells round them), four lights on
the glow map (14 in all).

## Forêt Potage's soup kitchen (`soup_forest.py`)

Forêt Potage is raced outdoors (now laid into the island north-west of here, see
"Circuits laid into the island"; this was written before): its former
site (x 10 322, y 7 987 px, in the forest at the crossroads of the road from the village
to Valhalla and the road to Frost Peak) is dressed instead, after the woods' map: the
circuit's giant carrots, red toadstools and broccoli trees in a sunny forest, and the
soup they end up in. `export` calls `dress_soup_forest` after the other sites are
dressed, the woods' variety and the countryside's landmarks, before the footings
(every other site, road, trail and prop is unchanged; the plants and small things
under its pieces, CLEARED, removed; the woods' variety and made things kept, the
pieces find room round them), with SEED + 2035. Everything within REACH (1 100 px) of
the site; at (x east, y south) px off it:

- relief: a low round mound west of the site (HEARTH, flat top HEARTH_TOP, raised
  HEARTH_RISE px, eased out to HEARTH_FOOT) and the garden's plot flattened to its
  median (GARDEN), softly capped at MAX_RELIEF px, faded to nothing within ROAD_GAP of
  a road (no fill under the road), TRAIL_GAP of a trail, never on the water;
  today -4..+13 px;
- the great soup pot (`soupprop` 1, POT_SCALE, a landmark) on the mound, its ladle
  toward the site: a cast-iron cauldron on three legs over a log fire (flames and
  embers glowing at night) in a ring of hearth stones, an orange soup with carrot
  rounds and peas, a giant wooden ladle, steam; heaps of chopped vegetables
  (`soupprop` 8, HEAPS) round it; a ring of giant red toadstools (the forest's
  `mushroom`, TOADSTOOLS) round the clearing; the fire lights the hearth, the pot and
  the ground round it at night (`hearth_light`: an orange splash, FIRE_POWER,
  FIRE_SPREAD cells, the glow map's fourth box, 29 x 29 cells round the pot);
- the vegetable garden: giant carrots (`soupprop` 2: an orange shoulder out of a mound
  of soil, tall feathery leaves) in CARROT_ROWS rows on the plot; two by the site's arch
  (SITE_CARROTS), WILD_CARROTS more in the forest;
- giant broccoli trees (`soupprop` 4: a pale stalk branching into a dome of florets) in
  GROVES round the crossroads, toadstools under them.

`soupprop` is drawn in variants (PARTS bits 1, 2, 4, 8; SOLID_VARIANTS 23, 5, 4, 5;
FOOTING_VARIANTS the pot's 24 x 24) and is a landmark (LANDMARK_TYPES); the carrots'
leaves and the broccoli trees' crowns sway in the wind (hub-props.ts SWAY `soupprop`:
its `height` 30, `still` the pot's and the heaps' bits). Today: the pot,
4 heaps, 34 carrots (8 wild), 22 broccoli trees, 24 toadstools; 42 plants removed. To
see it: x 10 080, y 8 150 px, looking north-west (rotation 235): the pot ahead, the
garden to the south-west.
## Valhalla's hall of the fallen (`valhalla_hall.py`)

Valhalla's track is now laid into the island south-west of here (`circuits.py`, see
"Circuits laid into the island"); its former site (11 756, 3 482, on the
taiga's edge) is the corner where the road from Dédale Ninja ends and the road down to
the Forêt Potage starts. `dress_valhalla` dresses it in the spirit of its map (grey
slabs carved with glowing blue runes, spectral trees glowing pale blue, runestones for
lamps; an original Norse legend, nothing taken from another game). The export calls it
after the other dressed sites, the woods' variety and the countryside's landmarks,
before the footings (its own random numbers, SEED + 2034): every other site, road,
trail and prop stays where it was, only the plants under its pieces are removed. Its
pieces are placed in the map's own axes, px from the site (COMPOUND, RING, YARD...):

- The relief: terraces for the compound, the thing's ring and the ship's yard (the
  ground eased toward their median) and a low butte under the hall (+14 px), each
  eased into the slope, at most MAX_RELIEF per pad (tanh), never within ROAD_GAP of a
  road nor TRAIL_GAP of a trail, the water or a circuit (no road point moves).
- `longhall` (variants: PARTS bits, SOLID_VARIANTS, a landmark): 1 the great hall,
  half 17 x 37 (bowed walls of tarred planks on a stone plinth carried down to
  FOOTING_Z, raking posts, round shields under the eaves, a saddle-backed shingle roof
  with its smoke vent, crossed bargeboards ending in gilded dragon heads, its front
  doors open on the fire and slits under the eaves glowing at night), on its butte up
  the slope north of the site, its front toward it; 2 the longship drawn up on three
  rollers, half 10 x 34 (clinker hull, dragon prow with glowing eyes, curled stern,
  striped sail, shields along the gunwales, props), beached in the angle between the
  roads (no water near), its prow down the slope.
- `nordprop` (variants, one shown each): 1 runestones (their serpent band and runes
  glowing blue: RUNE_GLOW, the circuit's lamp colour), 2 iron braziers (coals and
  flames glowing), 4 shield racks, 8 palisade sections (sharpened stakes, 24 units
  along x, SECTION px), 16 the palisade's gate (two carved posts 22 apart, the kart
  drives between them under the lintel: solid `[1.8, 1.8, 11]`), 32 spectral trees
  (pale, their twigs' tips glowing). The palisade rings the compound, its gate facing
  the site; braziers at the gate, the hall's doors and the corners; shield racks along
  the hall; an avenue of runestones from the site to the gate; the thing's ring of 9
  runestones round a brazier east of the road south; braziers, a rack and a runestone
  by the ship; spectral trees round the compound, the ring and the ship.
- The footings: `longhall` in FOOTING_VARIANTS, the hall in PLINTHS.

Today: the hall at (11 826, 3 032), the gate at (11 826, 3 217), the ring at
(12 056, 3 592), the longship at (11 416, 3 752); relief -30..+45 px; 36 plants removed;
2 `longhall`, 77 `nordprop` (16 runestones, 9 braziers, 5 racks, 32 palisade sections,
1 gate, 14 spectral trees). Every change lies within 800 px of the site.

At night the braziers light the snow round them (`brazier_light`, a box of its own on
the island's glow map round all nine, BRAZIER_PAD cells wider, 59 × 68 cells; added at
export after Toit Néon's): an orange gaussian splash per brazier (BRAZIER_TINT,
BRAZIER_POWER, BRAZIER_SPREAD scaled with the brazier), through `splash_light`
(neon_rooftop.py: spots in px, their box round them all).

## Frost Peak's station on the pass (`frost_pass.py`)

Frost Peak is an outdoor race (now laid into the island on the slope south of the pass, see "Circuits laid into the island"); its former site (16 343, 4 710) is on
the pass where the road from the Forêt Potage crosses a shallow bowl on its way to
Patinoire Glacier, the bare rock rising north of it under the snowfields.
`dress_frost_peak` dresses it in the spirit of its map (snow, black ice, snowed firs
and rocks under a pale blue sky; an original high-altitude station). The export calls
it after Valhalla, before the footings (its own random numbers, SEED + 2038): every
other site, road, trail and prop stays where it was, only the plants under its pieces
are removed. Its pieces are placed in the map's own axes, px from the site:

- The snow: the bowl north of the site and the station turned to the `snow` biome
  (SNOWFIELD: a disc with a noisy edge; the roads, bridges, water and circuits keep
  theirs), so the snow's ground, weather and grip come with it; the pines standing in
  it would be turned to `snowpine` (none today).
- The relief: a terrace for the station (eased toward its median), a low butte under
  the observatory (+12 px) and a pad under the mast, each eased into the slope, at most
  MAX_RELIEF per pad (tanh), never within ROAD_GAP of a road nor TRAIL_GAP of a trail,
  the water or a circuit (no road point moves).
- `frostpeak` (variants: PARTS bits, SOLID_VARIANTS, a landmark): 1 the observatory,
  half 17 x 17 (a pale stone station house on a plinth carried down to FOOTING_Z, its
  flat roof snowed under, icicles along the eaves, its windows and door lit at night, a
  radio mast with its red light; a round tower behind under a silver dome, its slit
  open on a telescope), on its butte, its front toward the site; 2 the weather mast,
  radius 3.8 (a three-legged lattice tower on a concrete foot, a solar panel, a white
  radar ball on its platform, an anemometer and a wind vane, a red light on top).
- `frostprop` (variants, one shown each): 1 snowdrifts (low wind-carved mounds along
  x, all lying with the same wind: no solid), 2 snow poles banded red and white (no
  solid), 4 lanterns hanging from their post's arm (lit at night), 8 pennant lines (24
  units between two poles, their rope 11 to 13.4 up: the kart drives under them;
  solid `[0.6, 0.6, 12]`), 16 instrument shelters (white louvred boxes on legs). The
  way up from the site to the station: poles on both sides, two lanterns, two pennant
  lines strung across it (scale 250); lanterns at the observatory's door, two shelters
  by the mast, three more pennant lines, drifts round the station and the bowl.
- The lodges: two snowed chalets and a stone refuge (`chalet` 1 and 3, the mountain's
  own type) round the terrace, facing it; clumps of `snowpine` round the bowl.
- The footings: `frostpeak` in FOOTING_VARIANTS, both variants in PLINTHS.

Today: the observatory at (16 303, 4 220), the mast at (16 533, 4 230), the chalets at
(16 073, 4 330), (16 103, 4 150), (16 573, 4 380); snow over 2 737 cells; relief
-48..+33 px; 6 plants removed; 2 `frostpeak`, 40 `frostprop` (23 drifts, 6 poles,
4 lanterns, 5 pennant lines, 2 shelters), 3 chalets, 18 snowed firs. Every change lies
within 900 px of the site.
## Neon Harbour's container port (`neon_harbour.py`)

(Since Neon Harbour's track was laid into the island north-west of it, see "Circuits
laid into the island", this is its former site, HARBOUR_PORT: the port unchanged.)
Neon Harbour is an outdoor race; its former site (3 297, 10 854) is
the end of the road from the south, ~130 px from the shore of the bay west of Retro
City (the land flat there, ~4 px). `dress_harbour` dresses it as a container port in
the spirit of its map (painted containers, gantry cranes, a cargo ship, bollards and
quay lights, dark steel and neon; an original design). The export calls it after the
other dressed sites, before the footings (its own random numbers, SEED + 2037): every
other site, road, trail and prop stays where it was, only the plants under its pieces
are removed; no relief is changed. Its pieces are laid in the shore's own frame: the
waterline traced from QUAY[0] to QUAY[1] px south of the site (halfway between the last
land point and the first sea point, smoothed over QUAY_SMOOTH samples), along it, out
to sea and inland. Nothing goes on a road, a trail, the city's streets (the lines
between its built lots, CITY_LOT, and their sidewalks: STREET_HALF) or its buildings
and furniture (KEEP_AROUND): a piece finds room round them (JITTER) or is left out.

- `portcrane` (variants: PARTS bits, SOLID_VARIANTS, a landmark): 1 the ship-to-shore
  gantry crane (four red legs at x ±11, y ±8 on their bogies, carried down to
  FOOTING_Z, the kart drives between them: solid PORT_CRANE_LEGS; a white boom at
  29-31 from 20 back to 58 out over +y, its truss, machinery house, A-frame to 46 and
  stays, the cab, the trolley and its spreader holding a container, floodlights and
  red lights lit at night); 2 the container ship, half 10.5 x 50, on the water (hull
  dark blue over red down to -4, bays of containers in many colours, the accommodation
  block with its lit windows and bridge, funnel, mast and sidelights); 4 the warehouse,
  half 21 x 14 (cladding on a concrete base carried down, a low gabled roof, two
  roller doors in hazard frames, a pink and cyan neon sign, high windows lit at night).
- `portprop` (variants, one shown each): 1, 2, 4 stacks of shipping containers (two by
  two and one on top; three across and two on them; a column of three and one beside),
  8 bollards, 16 floodlight masts, 32 racks of drying nets with floats, 64 / 128 red /
  green channel buoys (their light lit), 256 tugs (half 3.4 x 9.4, on the water), 512
  the quay's sections (24 along x, flat: solid 0, the kart drives on them; their face
  down into the water, a yellow edge line, fenders; their apron is a floor, island.ts
  FLOOR_PROPS: no grass on it).
- The layout: the quay's sections end to end along the waterline (their centre a
  little inland, further where the shore steps out), bollards on their edge (a
  little further in where the waterline's cell is the water's, BOLLARD_IN; as close to
  the site as the quay), floodlights behind; two cranes north of the site (CRANES), their legs on the land, their booms
  over the ship moored alongside (SHIP: the first gap where its whole footprint is
  sea, from 26 px out to 48, then closer in); the container yard behind them (YARD: rows of stacks along the quay, lanes
  between, floodlights in the lanes); a warehouse at the yard's inland end and two east
  of the road south of the site, doors toward it, crates and barrels (Cratère's) by
  their doors; south of the site the fishing villages' `pier` out into the bay, tugs
  by it and along the quay, racks of nets at its root (moved south along the shore,
  NETS_SHIFT, where the site keeps them off); the channel's buoys in pairs
  off the ship, red to the north, green to the south.
- The footings: `portcrane` 1 and 4 in FOOTING_VARIANTS and PLINTHS; check_island.py's
  WET_OK has both types (the ship, the tugs, the buoys on the sea).

Today: the cranes at (3 076, 10 582) and (3 105, 10 683), the ship at (3 014, 10 656),
the warehouses at (3 369, 10 622), (3 469, 10 884), (3 457, 10 992), the pier from
(3 182, 10 960); 6 `portcrane` (2 cranes, 1 ship, 3 warehouses), 64 `portprop` (18 quay
sections, 23 stacks, 7 bollards, 7 floodlights, 3 racks of nets, 6 buoys, 4 tugs), 4
`pier`, 3 `crate`, 7 `barrel`; 4 plants removed. Every change lies within 600 px of
the site (the ground untouched).

## Circuit Tina's venue (`tina_ring.py`)

(Since Circuit Tina's track was laid into the island, see "Circuits laid into the
island", its practice ring is gone: no track sections, no start gantry, no relief of its
own; the meadow south-west of the crossroads is back as it was generated. The module
keeps its name.) `dress_tina(fin, props, prop_types, cell, site, track, track_half,
start, trails, scale_k, seed)` dresses the track's start straight (its south side,
heading west; `d` the driving direction at the start, `n` the outward normal, away
from the track's middle; offsets in px from the start line) and keeps a few signs at
the former site, the crossroads (7 455, 12 698):

- the grandstand (`tinastand` 1, STAND: scale 140) outside the straight, 330 px past
  the line, facing it; the pits (`tinastand` 4, PITS) in the infield 170 px past it,
  facing the straight; the podium (`tinaprop` 32) beside them; the timing tower
  (`tinastand` 2, TOWER) in the infield 40 px before the line; two chequered flags
  (FLAGS) either side of the track 90 px before the line (the arch stands on it);
  billboards (BOARDS) outside the straight; floodlight masts (LIGHTS: 10 round the
  track, each on the side of the track with the more room, turned toward it);
- the venue's pieces stay inside the circuit's square (its flat ground), TRACK_KEEP px
  off the track's edge; the long ones (grandstand, pits) checked as their box
  (RADIUS x DEPTH), not a disc. They are laid over the circuit's own flags and tyre
  stacks (SMALL_BITS), which are removed under them (5 today), and round its walled
  stands laid as grandstands (KEPT_BIG);
- at the crossroads (REACH 700 px): flags, tyre walls and billboards beside the roads
  leaving it, as before; the plants under them removed.

Today: the grandstand (6 533, 12 100), the pits (6 693, 11 905), the tower (6 903,
11 899), the podium (6 533, 11 879), 4 billboards, 1 flag, 10 floodlights along the
track; 6 billboards, 2 flags, 1 tyre wall at the crossroads. `tinaprop` 1 (the track
sections) and `tinastand` 8 (the gantry) are no longer laid (their models kept).

At night the floodlights light the track (`flood_light`, a box of its own on the
island's glow map, 87 x 68 cells, at (5 840, 11 104) px; added at export after
dress_tina, before Toit Néon's): a cold white pool per mast thrown FLOOD_THROW px toward
the track (its front), FLOOD_SPREAD cells wide, through `splash_light`.

Floors (`island.ts` FLOOR_PROPS, `floorEntries`): the props drawn flat where the kart
drives, by type and variant (0: every variant), in SOLID_PROPS' shapes (model units):
`tinaprop` 1 (the former ring's track sections, 12 x 17), `portprop` 512 (the quay's
apron, model y -8 to 4), `caravanserai` (its courtyard, half 20, and its gate's
passage), `castle` 1 (the courtyard inside its curtain wall, half 38), `forge` (its
stone slab, half 34 x 23). Scaled and turned with the prop, grown by FLOOR_MARGIN (4
map px: the blades lean out), put in the region's buckets once when it loads, like the
solids; `hub-grass.ts` grows no clump where `Island.floorAt` is true (checked when a
grass tile is built, not per frame; the other clumps are drawn as before). A new flat
prop: add its floor there.

## Toit Néon's tower and its neon block (`neon_rooftop.py`)

Toit Néon is an arena (a car park on a city rooftop at night: concrete parapets lined
with neon tubes, parked cars, AC units, a stairwell, a water tower, antennas, neon
signs), now laid into the island east of its block, raised on its building (see
"Circuits on the island", `roof`); its former site (4 301, 10 445) is on the north-east edge of
Retro City, where the road to the sakura hills leaves the city's grid; its arch stands
on that road 99 px east of it, at (4 392, 10 481) (the road's meanders had drawn it
away from the site: `island1_map.py` SITES_ON_ROAD; the dressing's layout is still
anchored on the site, its clearing (SITE_KEEP), lamps, signs round the arch and road
signs taken round the arch, `dress_rooftop(..., arch=)`). `dress_rooftop`
dresses it as a little neon block round the arena's tower (an original design). The
export calls it after `dress_tina`, before `soften_steps` and the footings (its own
random numbers, SEED + 2043): every other site, road, trail and prop stays where it
was, only the plants under its pieces are removed.

- No relief changed (the city's ground is flat there; the big pieces are in
  footings.py's FOOTING_VARIANTS and PLINTHS). Nothing on a road (ROAD_KEEP), a trail,
  the city's streets (the street decal's painted texels, `street_mask`), the site's arch
  (SITE_KEEP) nor the props already there (KEEP_AROUND): each piece is searched round
  its aim in rings (SEARCH) or left out.
- `rooftower` (variants: PARTS bits, SOLID_VARIANTS, a landmark): 1 the arena's tower,
  half 25 x 22 (a dark concrete shaft, half 20, to 96; window bands, a few lit; pink and
  cyan neon strips up its corners; the lobby lit under a canopy toward +y; a fire escape
  zigzagging up its +x side; on its roof a parapet and its neon tubes, parked cars in
  painted bays, lamp posts, a water tower with a neon ring, the stairwell and its green
  EXIT light, AC units, an antenna and its red light to ~122, the « TOIT NEON » sign
  along its front, lit on both faces); 2 a lower block, half 24.5 x 16 (plum brick to
  52, windows a few lit, a lit shop front, a fire escape on +x, a vertical HOTEL blade
  sign out from -x, a wooden water tower, AC units and an antenna on its roof).
- `roofprop` (variants, one shown each): 1 a neon sign on two legs (pink frame,
  « NEON » on both faces), 2 and 4 a parked car along x (pink, teal; lights lit), 8 a
  concrete barrier along x (hazard stripes, a pink neon tube), 16 two AC units and a
  vent, 32 a neon lamp post (a cyan tube, a lamp).
- The layout (px off the site): the tower in the empty lot north of the site (TOWER),
  its front toward it; two blocks in the lots west of it (BLOCKS); AC units against
  their back walls; a row of cars along the road north-east of the site (CARS), a line
  of barriers between them and the road, lamp posts along it; lamps and signs round the
  site (SITE_LAMPS, SITE_SIGNS); signs beside the road on each way out (ROAD_SIGNS).

Today: the tower (4 274, 10 272), the blocks (4 124, 10 422), (4 124, 10 272); 3
`rooftower`, 23 `roofprop` (5 signs, 5 cars, 6 barriers, 4 AC units, 3 lamps: one of
the lamps round the arch finds no room); 7 plants removed. Every change lies within 700 px of the site (props only, the ground
untouched).

At night the tower's neon washes the ground round its foot (`tower_light`, a fifth box
on the island's glow map, 25 × 25 cells round the tower, added at export after
dress_rooftop): gaussian splashes in the tower's frame (NEON_SPLASHES), pink in front
(the lobby's canopy, the front corners' strips), cyan behind (the back corners'
strips), as `hearth_light`. Cost: one more box tested per fragment in the glow lookup.

`splash_light(spots, cell, exposure, strongest, pad)` is the shared helper for the
other sites' lights (Valhalla's braziers, Circuit Tina's floodlights, Visite Urbaine's
squares, Neon Harbour's masts, Frost Peak's station): gaussian splashes at px spots,
the box round them all `pad` cells wider. The glow map holds 14 lights (check_island.py
GLOW_LIGHTS): the mushrooms, the crystals, the swamp, Forêt Potage's fire, Frost Peak's
lanterns and lit windows (`frost_pass.py` station_light: the lanterns, the observatory,
the lodges within LODGE_REACH), Neon Harbour's floodlight masts (`neon_harbour.py`
mast_light: sodium pools at the masts' feet), Circuit Tina's floodlights, Toit Néon's
neon, Valhalla's braziers (BRAZIER_TINT 255, 140, 4 at power 1.2: no blue, the peak
kept off yellow; the old 255, 140, 56 read pink on the night's blue snow), Visite
Urbaine's squares, the three stone watchtowers' signal fires and the sakura temple's
lanterns (`landmarks_hills.py` hill_lights). Since the tiled glow map, a light costs no test per fragment, only
its lit tiles in the image.
glow.png: 424 × 943 (225 929 bytes) with 5 boxes, 424 × 1 085 (235 657 bytes) with 8;
tiled: 578 × 578 (281 of 2 240 tiles lit, 261 562 bytes) with 10 lights; 612 × 578 (290 tiles lit, 264 907 bytes) with 14.

## Station orbitale's space centre (`orbital_base.py`)

Station orbitale is a race held in orbit (its circuit runs through a space station's
corridors, not on the island); its site (25 231, 16 589) is at the end of the desert
road east of the alien crater, where `race_buildings.py` set its launch base (a domed
control building, a dish, a small rocket by its gantry: left as it is). `dress_orbital`
dresses the desert round it as a whole space centre (an original design). The export
calls it after `dress_rooftop`, before `soften_steps` and the footings (its own random
numbers, SEED + 2044): every other site, road, trail and prop stays where it was, only
the plants under its pieces are removed.

- No relief changed: the big pieces are taken only where the desert's ground spans at
  most SLOPE_MAX px under them (no ridge, no gully), the footings level the rest (they
  are in footings.py's FOOTINGS, FOOTING_VARIANTS and PLINTHS). Nothing on a road
  (ROAD_KEEP), a trail (TRAIL_KEEP), the site's arch (SITE_KEEP) nor the props already
  there (KEEP_AROUND, the launch base's footprint from race_buildings.py): each piece
  is searched round its aim in rings (SEARCH) or left out.
- `orbitpad` (variants: PARTS bits, SOLID_VARIANTS; variant 1 alone a landmark,
  island1_map.py's LANDMARK_VARIANTS): 1 the heavy launch pad, half 30 (a concrete pad
  on its plinth, hazard stripes, a flame trench toward -y, the launch mount; a
  three-stage rocket to 129 and its two boosters; a red lattice service tower beside
  it, its two swing arms and the crew's cabin, a hammerhead crane and a lightning mast
  to ~145; floodlights at the corners); 2 the control centre, half 26 x 14 (a long
  white building, its slanted glass front toward +y lit by rows of blue, green and amber
  screens, an upper floor and its lit band, a radome, a mast); 4 the propellant tanks,
  half 16 x 9 (two spheres on their legs, orange bands, pipes, a ladder); 8 the bunker,
  half 11 x 8 (a blockhouse on its plinth under sand berms, its viewing slit lit toward
  +y, a periscope); 16 a beacon (a red and white mast, its red light); 32 a section of
  the pad's low wire fence along x, 16 long, ~5 high (steel posts, a top and a bottom
  rail, crossed strands, a red and white band; solid 8.4 x 0.4).
- The pad's fence: a square FENCE px out from the pad's centre (round its corner
  beacons), turned with it, FENCE_SECTIONS sections a side (stretched to fit), its
  opening (FENCE_GATE sections left out) in the side the service trail comes in; a
  section left out where it would stand on a road, a trail or another piece. None if
  there is no service trail.
- The service trail: trails.py's search (`_graph`: never steeper than MAX_GRADE) from
  SERVICE_RUN px outside the opening of each side to the nearest road at least
  SERVICE_SITE px from the site (its arch), round the props, anything hard and the
  fence; the cheapest side's, smoothed, then straight in through the opening to the
  pad's front edge (SERVICE_END); the plants and small things along it removed;
  appended last to the trails (island1_map.py).
- The red lights on the tower, the control centre's mast and the beacons blink at
  night: their part's `move` is BLINK (hub-props.ts PART_VERTEX: off most of each
  BLINK_PERIOD, each prop at its own moment, steady by day).
- `orbitdish` (SPINNING, `upright`, `day`, `turn` ORBIT_DISH_TURN s): a dish antenna on
  its pedestal (solid: its base, radius 6), its head (turntable, yoke, dish tilted up,
  feed and its red light) turning slowly round on the hub's clock, day and night.
- The layout (px off the site): the pad east of the launch base (PAD), its front toward
  the site; the control centre north-east of the site (CONTROL), toward it; the tanks
  by the pad (TANKS), the bunker between the site and the pad (BUNKER), toward the pad;
  the dishes south-west and north-west of the site (DISHES); the beacons out from the
  pad's corners (PAD_BEACONS), beside the road arriving (ROAD_BEACONS) and by the site
  (SITE_BEACONS).

Today: the pad (25 661, 16 678), the control centre (25 391, 16 358), the tanks
(25 591, 16 888), (25 751, 16 438), the bunker (25 481, 16 838); 16 `orbitpad` (1
pad, 1 control centre, 2 tanks, 1 bunker, 11 beacons) and 26 fence sections (the
opening on the pad's front, toward the site), 4 `orbitdish`; no plant removed; the
service trail 698 px, from the desert road west of the site, round the north of the
launch base, into the pad's front. Every change lies within 700 px of the site (its props; the ground only
levelled under its big pieces by the footings).

## Visite Urbaine's sightseeing quarter (`urban_tour.py`)

Visite Urbaine is a walled street circuit through a city at dusk (not laid into the
island); its site (4 588, 13 517) is on Retro City's south-east edge, where the road to
the robot factory leaves the city's grid; its arch stands on that road 74 px north-east
of it, at (4 652, 13 482) (the road's meanders had drawn it away from the site, the
arch on the city's lot by the Place de l'Horloge, a tree through its west pillar:
`island1_map.py` SITES_ON_ROAD; the squares are still the lots round the site's,
the arch kept clear as the site (SITE_KEEP), the pieces' fronts and the boards toward
it, `dress_urban_tour(..., arch=)`). `dress_urban_tour` turns the city's empty lots
(its parks) round the site's own lot into a sightseeing quarter (an original design).
The export calls it after `dress_orbital`, before `soften_steps` and the footings (its
own random numbers, SEED + 2047): every other site, road, trail and prop stays where it
was, only the plants under its squares are removed.

- The squares (SQUARES: lots off the site's lot, `lot` = CITY_LOT): each lot paved
  (`tourplace` 16, half 29.5: a floor, island.ts FLOOR_PROPS, no grass, its edges carried
  into the ground) only if nothing is under it: no texel of the city's street decal
  (sampled every PAVING_STEP px), no road (ROAD_KEEP), trail (TRAIL_KEEP), water nor
  standing prop (KEEP_AROUND), and off the site's arch (SITE_KEEP). The site's own lot
  is left as it is. The pieces on a square stand at fixed offsets (BENCHES, CAFE_TABLES,
  LIGHTS, BOARDS), each left out if a standing prop or another piece is in the way.
- `tourplace` (variants: PARTS bits, SOLID_VARIANTS; variant 1 alone a landmark,
  LANDMARK_VARIANTS): 1 the clock tower, half 8, ~104 high (a pale stone shaft on its
  plinth, FOOTING_Z, brick quoins, its door and lit fanlight on +y, windows lit at
  night, four clock faces lit at night, the belfry and bell, a slate spire, a gilded
  finial and a red pennant), its front toward the site; 2 the fountain, radius 10
  (octagonal basin, its water and lights, four jets, a wide bowl and its curtain of
  water, a small bowl and its jet); 4 the bandstand, radius 9.5 (stone base and steps on
  +y, eight cast-iron columns and their railing, green roof, a lantern and bulbs lit at
  night); 8 the open-top double-decker tour bus, half 16 x 4.6 along x, its nose toward
  the road (lower windows and destination sign lit at night, head and tail lights,
  rows of blue seats on its upper deck); 16 a square's paving.
- `tourprop`: 1 an information board, half 3.4 x 0.8 (its map lit at night on both
  faces, a blue « i » sign on top), its front toward the site; 2, 4 a café table and
  its three chairs under a parasol (red and white, green and cream; radius 3.6, solid:
  the table); 8 a string of lights along x between two posts at ±10 (solid: the posts),
  its bulbs lit at night. The benches are the city's (`streetprop` 1), facing the
  square's middle.
- Windows lit at night (`lamp()`, `lampPanel()`) now work in the variants' parts too:
  `propModel` reads the lamp marks once the parts are built.

Today: the squares (4 425, 13 425) clock tower, (4 425, 13 575) fountain, (4 425,
13 725) bandstand, (4 575, 13 725) tour bus; 8 `tourplace`, 14 `tourprop` (4 boards, 6
café tables, 4 strings of lights), 7 benches; 9 plants removed. The site's boards
(SITE_BOARDS: per board, spots tried in turn, 30 px apart at least): (4 606, 13 586)
and (4 747, 13 432), in the lots either side of the road past and before the arch
(the road crosses the city's blocks there: the spots beside it are on the streets). Every change lies
within 400 px of the site (props only, the ground untouched): only one region's props,
island.json's prop types and landmarks.json change.

At night the squares' lights wash their paving (`square_light`, a box of its own on the
island's glow map, 16 × 29 cells, the last one; added at export after
dress_urban_tour, the glow map made then): three warm splashes along each string of
lights (STRING_SPLASHES, BULB_WARM), the bandstand's warm lantern, the fountain's cool
pool lights and the clock tower's fanlight (CENTRE_LIGHTS), through `splash_light`.

## Soirée de Gala's French garden (`gala_gardens.py`)

Soirée de Gala is an indoor race (its circuit: the first half through a manor's
gardens at night under gold lanterns, then the party inside); its site (8 888, 15 360)
is on the meadow road south-east of Circuit Tina, its building the palace (`galapalace`,
`race_buildings.py`: (8 962, 15 245), rot 147, its front toward the road).
`dress_gala_gardens` lays a French formal garden round it (an original design),
everything placed in the palace's frame (u along its front, v toward the road). The
export calls it with the dressed sites' (`site_dressed(fin, "gala")`: no relief of
its own, the steps already rounded off there) but last, after the streams and before `clear_arches`: the streams'
search for their sources runs over the whole island round every made prop and its
shuffled candidates, so laid any earlier, its props moved every stream (and the props
and ground round them) far away. Its own random numbers (SEED + 2056); every other
site, road, trail, prop and the ground stay as they were, only the plants and small
things under the garden (CLEARED) are removed. Nothing in the arch's passage
(`arches.py`'s box, read in its `free` test: clear_arches would take them out).

- The forecourt (between the portico and the road): light gravel, the drive (allée
  d'honneur) paved in pale slabs out to the road's edge under the palace's red carpet;
  2 lantern posts along the drive (the 2 nearer the road would stand in the arch's
  passage), 2 statues facing it, urns, yew cones at its corners.
  A gravel terrace round the palace ties it to the parterres.
- Either side of the palace (SIDE_GAP, SIDE_WIDTH): a parterre of four compartments
  round a cross of walks (CROSS), each closed by a low clipped hedge (`hedge`, sections
  stretched as gardens.py's, open in the middle of each side) round its broderie, a yew
  cone in its outer corners; a round pool with its jet at the cross, 4 lanterns round
  it, urns at the outer corners, a row of yew cones along the outer edge (ROW_STEP).
- Behind it, the great perspective on the palace's axis: a gravel avenue (AVENUE_HALF),
  two long broderie compartments either side (BACK_LEN x BACK_HALF, hedged, statues at
  their corners facing the avenue, lanterns along it, rows of yew cones outside), the
  town's fountain (`tourplace` 2, 125 %) in a round clearing ringed by 4 statues and 2
  lanterns, then the avenue on between orange trees in their Versailles planters (a
  lantern every third pair) to a big statue at its end.
- The ground: decals of its own (fin["gala_decals"]: `bare`, `soft`): one 819 px
  painting at 1.625 px a texel cut into 2 x 2 tiles of 256 texels (416 px), overlapping
  by 8 texels, their fade only DECAL_FADE (2) px so no seam shows. The atlas' first
  page was full but for a strip 256 texels high: the tiles fit there (12 decals, still
  one page of 4096 x 4096; the others' places unchanged), where one 512 image would
  have opened a second page (a sampler more): the gravel (its edging darker),
  the drive's slabs, the compartments' lawn (mown stripes), their box scrolls
  (`_broderie`, mirrored on both axes: a frame, a scroll and a bud in each quarter, a
  brick-dust medallion; two along the long ones). No paint on a road (its distance read
  between the points: a smooth edge, ROAD_PAINT) nor the water.
- A piece is left out if its spot is not free: a road (ROAD_KEEP), the water, the
  site's arch (SITE_KEEP), a trail, the palace's footprint, a prop already there or
  another piece (their reach, REACH).
- `galaprop` (new, the last prop type; variants: PARTS bits, SOLID_VARIANTS): 1 a
  marble statue on its pedestal (half 2, ~14.5 high: a draped figure, an arm raised
  with a gilded wreath), its front toward what it faces; 2 a clipped yew cone (radius
  2.6, solid 1.4: its trunk, the kart brushes the foliage); 4 an orange tree in its
  Versailles planter (green panels, white posts and ball finials, a round crown with
  oranges); 8 a cast-iron lantern post (~14 high, its glass glowing gold); 16 a round
  pool (radius 8.5, its rim solid), a jet and its spray; 32 a stone urn of flowers on
  its pedestal.

Today: 104 hedge sections, 36 yew cones, 20 lanterns, 11 statues, 6 orange trees, 6
urns, 2 pools, the fountain; 9 plants removed. Compared with the export before it: only
the props of its region (r4-7: 9 plants out, 186 pieces in), the decal atlas (its
bottom strip), the glow map and island.json's prop types, decals and glow boxes
change; every region's ground, the other regions' props, the minimap and the landmarks
are the same.

At night the lanterns warm the gravel round them (`gala_light`: a splash per lantern
post in the circuit's lantern gold, LANTERN_GOLD, LANTERN_POWER 1.2, spread 1.8 cells,
through `splash_light`; a box of its own on the island's glow map, the last one: the
map now made once the garden is laid; GLOW_LIGHTS 15).

## The crossroads' signposts (`signposts.py`)

`place_signposts` stands a wooden signpost at the island's crossroads and where a trail
leaves a road, its arrows pointing along the roads to the sites they lead to, each with
its site's name. The export calls it after `lay_half_tunnels` (every site dressed, the
last trail laid, the tunnel bored), before `soften_steps` and the footings (its own
random numbers, SEED + 2049: the posts' scale and slight turn, drawn at each post's
place, `local_rng`: a post set up or moved changes no other): every other site,
road, trail and prop stays where it was.

- The roads as a graph (the island's roads and the tunnel's: its two approaches and
  its tube, one road; not the circuits'): the meetings found as `hub-junctions.ts` does
  (two centrelines within MEET px at more than MIN_ANGLE, a road's end within END_MEET
  of another), merged within MERGE; the sites within MERGE of a meeting are that node,
  the others nodes of their own when a road passes within SITE_ON (the roads meander
  ~115 px off their points); a road's end on no node leads to the site within END_SITE
  (the spur roads to Patinoire Glacier's and Dojo Sakura's gates). The trails' starts
  (an end within TRAIL_MEET of a road): a branch more for the node within MERGE, else
  a node of their own on the road. Edges: the stretches of road between two nodes. The
  trails all end at their landmark: no arrow up a trail.
- Each node with 3 branches or more (roads and trails; a site's too: the village,
  Circuit Tina, Forêt Potage), no other site within SITE_KEEP, out of the city biome
  (its own street furniture), no bridge near, APART px from another post (the roads'
  crossroads first): each branch's destination is the nearest site reached along it
  (Dijkstra, never back through the crossroads) within REACH (3 000 px), or further
  only if no choice is left on the way (no fork, a node of 3 roads or more, before its
  last PAST px: the site's own crossroads); else that branch gets no arrow, the next
  signpost on the way tells (the mushroom trail's post no longer shows Cratère 10 km
  away through the east road's fork). Each site shown once (the shorter way keeps it,
  the other branch takes its next one), two arrows the same way kept once; 2 to 4
  arrows (the nearest first, on top; 1 where only a trail leaves the road), else no
  signpost.
- The post in the widest corner between two branches (trails included), on its
  bisector, POST_FROM px out (further if needed): ROAD_KEEP px from every road's
  centreline, TRAIL_KEEP from the trails, no water, lava, bridge, circuit, sea or road
  within HARD_KEEP cells, SITE_POST_KEEP from a site's arch, clear of the props standing
  there (PROP_KEEP); the plants within CLEAR removed.
- `signpost` (one type, PARTS): 1 the post, half 0.8, ~30 high (solid: SOLID_VARIANTS
  1.2; its arrows' brackets, stones at its foot) and its small lantern on top (a base,
  a glowing glass, `glowBox` LAMP_WARM, a pointed roof; ~30 triangles); 2, 4, 8, 16 an
  arrow from the top down, each its own instance at the post's place turned toward its
  branch (the arrow along +y, 18.6 long, its lowest ~11 px above the ground once
  drawn), the site's index in island.json's sites times SITE_SHIFT (1024, hub-props.ts
  SIGNPOST_SITE) added to its variant; 32 the city's metal post (solid 0.8: a pole,
  a cap, its plates' clamps, a concrete foot, no lantern: the street lights are
  there), 64, 128, 256, 512 its white plates (the arrows' shape and heights, grey
  rims). Arrows and plates stop nothing.
- The distance: an arrow to a site further than REACH (the long roads with no other
  crossroads, e.g. the alien crater's post: Station orbitale 6 km) carries it in km
  (rounded, 1000 px a km, 12 at most) times KM_SHIFT (65 536, SIGNPOST_KM) on its
  variant. The atlas has three columns: the full name, the name squeezed on the
  board's left 70 %, and a row per km (« 5 km », right-aligned); the shader overlays
  the third on the second for such arrows (two texture reads, no triangle more).
  Pixel digits modelled on the board, or a bar per km, would cost triangles and read
  worse at a distance.
- The city (`fin["street_cells"]`, its streets and sidewalks, kept by island1_map's
  place_props): its crossroads and trail starts get an urban sign (after every
  country post: those unchanged), its own sites (Retro City, Neon Harbour, Visite
  Urbaine) passed through, never shown: only the sites out of the city; another of
  its sites' arch nearby does not forbid it (SITE_KEEP), only its post (SITE_POST_KEEP).
  The post at the nearest free spot round the crossroads (CITY_POST_FROM, the widest
  corners first): never on a street or sidewalk cell (at their edge, on a block's
  corner), CITY_ROAD_KEEP px from the roads' centreline, clear of every prop (the
  planters' and parks' trees kept). Then the city's exits: where a road leaves the
  city for EXIT_OUT px at least, a sign back in the city (EXIT_BACK along the road,
  EXIT_SIDE from it), its plates (EXIT_ARROWS at most) all pointing out along the
  road to the nearest sites that way (past the sites on it); none EXIT_APART px from
  another post or where the nearest site is closer than EXIT_NEAR (its arch in sight:
  Toit Néon's).
- The names: one model per name would mean a type per site (and a draw call each);
  every name modelled in each arrow (pixel letters, as « TOIT NEON ») ~10k triangles per
  arrow, folded or not. Instead the engine draws the names once into a canvas atlas
  (`setSignpostSites`, from island.json's sites: a row each, its name in dark ink, the
  tip in its column of light's colour, `hub-markers.ts` SITE_COLORS), and the arrows'
  faces carry their place in the row (`hubLabel`, -1 elsewhere; mirrored on the back:
  readable from both sides); `signpostMaterial` picks the row from the variant. One
  type, one draw call, 16 triangles per arrow.
- At night: the lantern glows, and `signpostMaterial` lights the arrows' faces
  (SIGN_NIGHT × uNight of the glow's even light over the scene's: the names readable in
  the dark). No light on the ground (no glow map layer, no light source): nothing more
  for the phones but the lantern's triangles and a line of shader.

Today: 25 signposts: 21 in the country (9 at the roads' crossroads, 12 where a trail
leaves a road; 1 × 1, 15 × 2, 5 × 3 arrows), 0 plant removed, and 4 in the city. The crossroads: by Circuit Tina (7 424,
12 622); the village (10 908, 11 550): Circuit Tina, Forêt Potage; the Dojo Sakura
spur (4 565, 6 287); the mushroom trail's start (12 151, 7 095): Forêt Potage, Frost
Peak; the tunnel's west junction (17 732, 5 095): Frost Peak, Patinoire Glacier;
Forêt Potage (10 229, 8 001); the east road's fork (16 106, 10 692): Cratère, Village
du hub, Jungle Volcanique; Cratère's (16 106, 14 694); the alien crater's (19 085,
15 976). The trails: (19 096, 5 616) by the tunnel's east end, (11 689, 3 831),
(24 840, 7 655), (4 599, 5 256), (5 939, 16 110), (15 336, 5 784), (24 850, 16 548),
(23 722, 15 936), (16 507, 17 141), (17 225, 15 248), (5 205, 4 433), (11 311, 5 921).
The city: its central crossroads (3 829, 11 909: Toit Néon, Circuit Tina 4 km, Usine
de robots 5 km; seen from 3 829, 12 010, rotation 180), the sakura temple's trail
start (4 852, 8 359: Toit Néon, Dojo Sakura), the east exit (4 759, 12 185: Circuit
Tina) and the south exit (4 936, 13 843: Usine de robots). Not signed: the north exit
(by Toit Néon), the orbital station's service trail (by the site), the alien trail (by
the alien crater's post). Only props change.

## The tunnel under Frost Peak's pass (`tunnels.py`)

The road to Patinoire Glacier climbs over Frost Peak's pass (~580 px). `lay_tunnel`
bores a straight, level tunnel (816 px, its floor at 420 px) through the shoulder south
of the pass, from the valley west of it to the rink's road east: a spur leaves the pass
road near (17 700, 5 150) and runs down the valley's east side into the tunnel's axis.
Portals: west (18 091, 5 714), east (18 905, 5 775).

The relief is a height field (no overhang), so the tunnel is a floor of its own under
the ground, as a bridge's deck is a height of its own over the water:

- island.json's `tunnels`: each tunnel's axis from portal to portal (`a`, `b`: x, y and
  the floor's height, map px), `half` (the kart's lane, 30 px: walls beyond) and
  `width` (the tube's band, 48 px). The engine (`hub-tunnels.ts`, `TunnelTerrain`
  wrapping the island as the karts' terrain) puts the kart in the tunnel when it drives
  into a portal from its approach (on its lane, at the floor's height, not airborne):
  until it leaves by either portal, the ground over the band is the floor, the walls
  stop it, nothing else there counts (the mountain's trees, its water), the camera is
  clamped to the floor and no weather particles fall. A kart on the mountain above sees
  the island unchanged.
- the approaches: an open cut from the roads to each portal (the core, 40 px each side,
  brought to the approach's profile: the ground smoothed within a 12 % grade of both
  ends, level with the floor on the axis; the sides within 1.3 px per px of it), road
  points, exported as roads after the trails; the cut stops at the portal's face, the
  ground over each portal capped at the headwall's top (64 px over the floor) and
  rising behind it.
- the flags (bits 0..3 of a point's flags, free until now): 1 the tube's points, 2 the
  portals' strips (24 px out, 26 px in, 56 px across): the chunks drop the facets whose
  three points have bit 2 (the slope from the cut's floor to the mountain would fill the
  mouth), the portal's model hides the gap; no grass there.
- the props: `tunnel` (a portal, front out of the mountain: headwall, voussoirs and
  keystone, cornice, plaque, two lanterns, a masonry block under a hood, stepped wing
  walls that stop the kart, an asphalt apron) and `tunnelsection` (a 32-unit tube
  section stretched to fit: asphalt and its dashed line, kerbs, stone walls, a six-facet
  vault and its shell, a rib; lamps glowing under the crown and on the walls, variant 1:
  every other section, the first chosen by SEED + 2051). Both stand on the floor, not
  the ground (`propGround`); the sections get no weather (no snow on the floor).

The export calls `lay_tunnel` after the hill landmarks, before `soften_steps` (the cut, the
tube's band and the strips are kept: `fin["keep"]`) and `lay_footings`; 13 plants and
stones and two parapets (at the east junction) removed. `check_island.py` checks the
ground over every tube point (but the strips) at least 50 px above the floor, each
mouth's approach within 3 px of the floor 28 to 44 px out, and the two portals.

The junctions: both approaches meet a road on a slope, the level cut made a crease
there (10 px: a kart at (19 010, 5 783) looked half sunk, the ribbons and the junction
disc floated). The road met is smoothed within `JOIN_ROAD` (48 px) of the meeting (each
of its points the mean of its points within 24 px), then the cut within `JOIN` (96 px)
of it, but the level stretch out of a portal (`MOUTH_LEVEL`, 48 px: the engine reads
the floor up to 40 px out), relaxed between the road and the rest of the cut (each
point the mean of its four neighbours, 300 passes): a smooth twist from the level
approach to the road's slope.

Seen from afar: the chunks holding a portal (within 80 px, `TUNNEL_MOUTH_REACH`) stay
at the finest level of detail (coarser, a facet from the cut's floor to the face's top
filled the mouth: the strip's facets are finer than a coarse facet), and the portals
and sections are landmarks (`landmarks.json`, on the floor, the sections with no
biome; `landmarkGround` uses `propGround`): drawn as far as the ground round them, the
mountain's inside no longer seen through a mouth. Back from a race (and after a fall),
a kart that was in a tunnel is put back on its floor (`HubReturn.tunnel`,
`TunnelTerrain.place`), not on the mountain over it; a teleport from the map still puts
it on the island's ground.

## Streams and springs (`streams.py`)

`lay_streams` adds 6 to 14 narrow brooks (here 11, 2 031 water points), each from a
spring up on the meadows, the forest, the taiga, the sakura hills or the low mountain
down to a river or a lake already there. It runs last in the export (after
`lay_footings`, SEED + 2054), so the rivers' early generation and everything that
depends on them (the roads and their meanders, bridges, trails, sites, props) stays
exactly as it was: island.json is unchanged but its prop types (`culvert` at the end),
only the new water points, the ground within 6 cells of them and the props on their
beds and at their culverts change.

- The way down: a directed shortest path over the cells (8 neighbours) searched up from
  the fresh water (rivers and lakes, away from the bridges, the falls, the mills and the
  piers): a step never climbs more than 4 px (the ground smoothed), costs 6 per px it
  climbs, never steeper than 14 px per cell, and a smooth noise adds up to 0.8 per cell
  (its meanders). Its line is smoothed and waved across (0.7 cell every 16 cells) as
  long as it stays clear. Length 36-150 cells, at least 30 px of drop, sources 1 800 px
  apart, lines 14 cells apart.
- Never on or near: a bridge (14 cells), the tunnel's approaches (6 cells), a circuit
  (8), a site (700 px), the tunnel's cut, the lava, the sea, the frozen water, a made
  thing (trails.py's OBSTACLES reach + 40 px, the buildings' footprints).
- Culverts: a road (11 cells from its centreline: its shoulders) or a trail (6 cells)
  is crossed by a culvert only. The first search crosses none (the 9 streams as they
  were); a second one from the sources left
  may pass under roads and trails: a move into or out of a span is not limited by its
  climb (the road's embankment), a cell of a road's or trail's clearance costs 1 more
  (crossing square), at most 2 culverts a stream, each span at most 9 cells along its
  line, and only streams passing one are kept (here 2). The water stops within the
  span (ROAD_GAP 3 cells from a road's centreline, TRAIL_GAP 2 from a trail's) and
  starts again beyond it; under the span the surface is kept 4 px under the road's
  side, the water upstream coming down to it (CULVERT_RAMP 3 px per cell). The road's
  and trail's heights and flags are untouched (the kart drives over feeling nothing);
  a culvert head (`culvert`, end of PROP_TYPES, 2 hues: clean or mossy) stands on each
  side 0.35 cell out of the span, along the road (its front facing the water: the
  span's smoothed outward normal): a stone headwall down to the water, its round dark
  mouth ringed by voussoirs and a keystone, its coping, two wing walls splayed toward
  the stream (hub-props.ts `culvertHead`, solid [14, 1.8] in island.ts;
  check_island's WET_OK: its front over the stream's end). Here: (15 296, 4 512) in
  the taiga under a trail (heads (15 001, 5 415), (14 953, 5 463)) and (6 768,
  13 744) on the meadows under a road (heads (7 545, 13 727), (7 642, 13 718)).
- The water: the rivers' flags (water bit, the land's biome: chunks.ts and hub-water.ts
  draw it as the rivers, its shallows by the shore map), half width 0.75 cell at the
  spring to 1.15 at the mouth, a pool of 1.4 cells at the spring. Its surface: the
  smoothed ground along its line, never rising downstream, 4 px below it, never below
  the water it joins; a stream cutting more than 18 px into the ground (off its spans)
  is not laid. A stream's water upstream of a culvert is kept though not joined to its
  mouth's.
- The banks (`_banks`, round the new water only; roads, bridges, circuits, spans,
  trails and made things fixed): the first ring at least 2.5 px above the water, cut
  to 6.5 px above it there and rising beyond by 10 px per cell or the ground's own
  slope (smoothed over 2 cells) when steeper, the cut fading out from 1 to 6 cells (no
  step where it ends); the land beyond the first ring lower than the water falls away
  from it at 12 px per cell at most (no terrace). On the low mountain the banks were
  cut walls: the highest step beside the stream at (18 784, 7 056) went from 77 px to
  28 px (the slope's own: ~20), its cut from 28 to 12 px (95th percentile); at
  (13 616, 3 856) from 41 to 19 px.
- The props: the plants and small things on the bed (their trunk within 1.2 cells of
  the water) removed, but under the spans; those within 1.6 cells of a culvert head
  too; at each spring a `boulder` on its upper side (the water comes out from under
  it) and 3-5 `rock`s round the pool (its outflow left open); `reeds` and `pebbles`
  (banks.py's scales and hues) along the banks.

Springs (map px): (13 616, 3 856) and (18 784, 7 056) on the low mountain; (6 800,
3 488), (5 376, 4 720), (8 384, 5 504) in the sakura hills; (11 888, 5 840) in the taiga
to the forest's lake; (19 120, 8 832) in the forest; (12 720, 13 056) and (14 048,
15 072) on the meadows to the swamp's ponds; (15 296, 4 512) and (6 768, 13 744) with
their culverts. Compared with the export before: the roads' and bridges' heights and
flags, the trails' heights, the biomes and the first 9 streams' water identical; the
props removed all within 3 cells of the new water. `check_island.py` passes (no
spike, no water wall).

## The indoor races' buildings (`race_buildings.py`)

The races held indoors get a building at their site (BUILDINGS: site -> type, scale
%), the race's arch (`hub-markers.ts`) left over the road in front of its door.
Chosen from each circuit's map and background: `robot-factory` (halls of girders),
`toxic-lab` (green corridors), `orbital-station` (in orbit: its launch base here),
`gala` (the palace's party) are indoors; `illusions` (a mountain road under the moon),
`lava-works` (a valley of forges in the open), `ninja-maze` (pagodas among cherry
trees) and the arenas are out of doors (no building). `place_props` calls
`place_race_buildings` after the crystal waste, before the banks are shaped again (no
random numbers; every other site keeps its place, the plants keep out of the cells it
takes). Each building faces away from the roads leaving its site (behind a dead end,
beside a road going through), its front (+y) FRONT px from the site (TURNS tried in
turn if the footprint plus MARGIN meets water, a road, lava, a circuit or a taken
cell); the ground flattened under it (median), two rings blending in. Types (end of
PROP_TYPES, in LANDMARK_TYPES, solids in `island.ts`, trails' OBSTACLES):

- `factory` [48, 30]: ribbed steel hall, sawtooth roof (its glazed faces lit toward
  the front), rolling door in hazard stripes, lit sign, two brick chimneys (red lights),
  a giant orange industrial robot on a plinth on the roof (a round swivel base,
  shoulder, a boxy upper arm with its counterweight, elbow, forearm, wrist, a
  two-jawed gripper);
- `toxiclab` [46, 26]: concrete block, green-lit slits, blast door under a green light,
  danger signs, roof vents and stack, two glowing green tanks with pipes, barrels;
- `launchbase` [18, 20, 26] (two pads at ±26 along x): domed control building, a lit
  band, dish antenna; a rocket on its pad by its red gantry (red light on top);
- `galapalace` [50, 26]: cream palace, three floors of lit windows, gilded dome, slate
  pavilions, a portico of columns (bases, capitals) under a clean pediment
  (architrave, frieze with a gilded band, a cornice and its dentils, raking
  cornices, a rose window lit at night, gilded acroteria), a red carpet out to the
  road (beyond the
  solid), two searchlight beams sweeping the sky at night (SPINNING, upright).

Today: robot-factory (6063, 16729), toxic-lab (11725, 17953), orbital-station
(25348, 16620), gala (8962, 15245).

## The sites' arches kept clear (`arches.py`)

The engine draws an arch over the road at each race and arena site (`hub-markers.ts`
`arch`, across the road `roadAt` picks). `export` calls `clear_arches` last (after the
streams, before the props are written; no random numbers): every prop in an arch's
passage is removed, a box round it PASSAGE_SIDE (22) px beyond its pillars across the
road and PASSAGE_ALONG (48) px before and after it along the road, but the ground's own
(FLOOR_OK: Visite Urbaine's paving, the bridges' decks) and the birds. `road_at`
mirrors `roadAt` (a road going through the site wins over one ending there, a
circuit's over the island's, within 120 px); sites with no road within reach (the
arenas laid into the island: their arch turned toward a spur road far off), on a
circuit's road (its start line: the circuit's own props) or entered by a pad are left
alone. `check_island.py` lists what is left (`props_in_arches`, none allowed).

Today: 3 flowers removed (1 at Toit Néon's arch, 2 at Dédale Ninja's); none at the
other arches.

## Circuits on the island: status

Audit of 2026-12-07 (backlog: every outdoor circuit made part of its site, every
indoor one a building). Outdoor / indoor read from each circuit (`tools/circuit_specs.py`
`kind`, its map's theme and background); relief: the circuit has a heightmap. Laid: its
map stamped into the island (`circuits.py`); dressed: its site dressed in its spirit by a
module of its own (the circuit itself not laid); building: `race_buildings.py`. Each
site seen in the game from its road (the arch, the dressing).

| Circuit | Kind | Relief | On the island | Verdict |
|---|---|---|---|---|
| city (Retro City) | outdoor (night streets in the rain) | yes | the city itself (`city_streets.py`), the arch at its crossroads; its park, pond and course brought into the city's lots and streets round the arch (`city_park.py`) | OK (not laid at its size: its streets and buildings are the city's; its park and pond, its pink-and-white curbs, turn arrows, pink barriers and start line in the city) |
| harbour (Neon Harbour) | outdoor | yes | laid (`circuits.py`, `unlit`, `sea`: its water at the sea's level joining the island's, its bridge a deck over the channel, `deck`) on the west coast north of the bay, across the river's mouth from its port (`neon_harbour.py`, still at the road's end, unchanged); spur road from the road north of the river's bridge; laid late, its road after it | OK (arch on its start line) |
| urban-tour (Visite Urbaine) | outdoor (walled streets) | no | dressed (`urban_tour.py`: paved squares, clock tower) | OK (fixed: its arch was 74 px off the road, a tree through its west pillar; now on the road at (4 652, 13 482), rot 208°, nothing in it); not laid |
| rooftop-arena (Toit Néon) | outdoor arena (a car park on a roof) | yes | laid (`circuits.py`, `roof`: its deck and relief raised 40 px on its building, its walls a sheer drop behind its façades, `roofshell`, its ramp between sheer concrete walls, `roofshell` 16; its stairwell, water tower and radio masts, `roofgear`) on the hillside east of its neon block (`neon_rooftop.py`, still round its former arch on the road), a ramp up the spur road from there; laid late (`LATE_CIRCUITS`, `LATE_ROADS`) | OK (arch on its start, on the deck) |
| tina (Circuit Tina) | outdoor | no | laid (`circuits.py`, `built`: flat) north-west of its former site (the crossroads, its flags and billboards kept), spur road from the village road; its grandstand, tower and pits along the start straight (`tina_ring.py`, the practice ring removed) | OK (arch on its start line) |
| gala (Soirée de Gala) | indoor (the manor; gardens first) | no | building (`galapalace`) and its French garden (`gala_gardens.py`: parterres, pools, fountain, statues, yews, lanterns) | OK |
| robot-factory (Usine de robots) | indoor | no | building (`factory`) | OK |
| soup-forest (Forêt Potage) | outdoor | no | laid (`circuits.py`, `built`: flat) north-west of its soup kitchen (`soup_forest.py`, still at the crossroads), spur road from Valhalla's road | OK (arch on its start line, the pot at the square's south-east corner) |
| dojo-arena (Dojo Sakura) | outdoor arena | yes | laid (`circuits.py`), spur road to its gate | OK (arch now along its spur road, fixed) |
| ninja-maze (Dédale Ninja) | outdoor (castle corridors in the open) | no | laid (`circuits.py`, `built`: flat, a terrace; its walls as `dojowall` 1 sections) south of its hidden village (`ninja_village.py`, still at the crossroads, its small maze gone), spur road from the crossroads to a gate in its north wall | OK (arch on its start line, its north-east corner) |
| valhalla (Valhalla) | outdoor (spectral forest, void) | yes | laid (`circuits.py`, `built` with its heightmap: its void a lake, `lake`) south-west of its hall (`valhalla_hall.py`, still at the roads' corner), spur road from the road down to the Forêt Potage | OK (arch on its start line, its north-east corner) |
| frost-peak (Frost Peak) | outdoor | no | laid (`circuits.py`, `built`, `tilt`: on the slope's plane) on the slope south of the pass, its station still dressed on the pass (`frost_pass.py`), spur road from the road up to the pass | OK (arch on its start line, rot 270°; the observatory seen up on the left) |
| ice-arena (Patinoire Glacier) | outdoor arena | yes | laid, spur road from the north | OK (its arch was edge-on to its spur road: fixed) |
| volcano-jungle (Jungle Volcanique) | outdoor | yes | laid (the volcano, its lava, its road) | OK |
| lava-works (Lava Works) | outdoor (a valley of forges) | yes | laid (`circuits.py`, `built`: its lava 4 px under its causeway, its blocks as `forge`) in the lowland below its valley of forges (`forge_valley.py`, still at the road's end, unchanged), spur road from the road's hairpin | OK (arch on its start line, its north-west corner) |
| crater-arena (Cratère) | outdoor arena | yes | laid, gate through its rim | OK |
| alien-ship (Vaisseau alien) | indoor (the ship) | yes | teleport pad on the crash crater's rim (`alien_crash.py`: the ship) | OK |
| illusions (Route des illusions) | outdoor (a mountain road under the moon) | yes | laid (`circuits.py`, `built`, its relief: the void 4 px under the road, the void the track encloses water, `pools`) on the salt flat east of its garden (`illusion_garden.py`, still at the roads' end), spur road from the garden; laid late (`LATE_CIRCUITS`, `LATE_ROADS`) | OK (arch on its start line, its pillars on pads) |
| toxic-lab (Labo Toxique) | indoor | no | building (`toxiclab`) | OK |
| orbital-station (Station orbitale) | in orbit (roads in space) | yes | building (`launchbase`) and a space centre (`orbital_base.py`) | OK (cannot be laid: in space) |

Fixed: `hub-markers.ts` `roadAt` turned the arch of an arena laid with no road within
120 px of its site (its start on its floor) east-west whatever the way in; it now takes
the direction of the nearest road (its spur road's end at the gate): Patinoire Glacier's
arch faces its spur road from the north (it was edge-on), Dojo Sakura's its west gate.

Fixed: Visite Urbaine's and Toit Néon's arches stood beside their road: the road
through a site is a meandered curve (`meander`, up to ~100 px sideways), drawn through
the site's point only before it meanders. `island1_map.py` ON_THEIR_ROAD /
SITES_ON_ROAD put their arch (island.json's site) at the nearest point of the road's
centreline; everything else (the road itself, the plateau, the roads' profiles, the
city's lots, every module's clearances, the dressings' layouts) stays laid round the
site's point in SITES, so only their dressings' pieces near the arch move: no height
changes, no road, bridge, trail or other site moved. And `arches.py` keeps every arch
clear (below). The rotations are hub-markers.ts' `group.rotation.z` in degrees.

Every outdoor circuit is now laid into the island (Retro City brought into the city
instead: `city_park.py`, below); the decals' atlas still has room (32 decals, 4 pages
of 4096 texels).

## Retro City's park, pond and course (`city_park.py`)

Retro City's circuit is a city block of walled avenues round a park and its pond; the
island's city already is its streets, so rather than laying a second city beside it
(its 1 400 px map, mostly streets and 300-high buildings) its own pieces are brought
into the city round its site, without moving a lot or a street. `dress_city_park`
runs last of the dressed sites (after `dress_gala_gardens`, before the glow map is made
and the arches cleared; its own random numbers, SEED + 2061):

- The course: a loop along the streets round the 3 x 3 lots west and south of the site's
  lot (LOOP_LOTS: corners (3 750, 11 850), (3 300, 11 850), (3 300, 12 300),
  (3 750, 12 300); 1 769 px), driven north up its east street, through the arch along
  its axis (the arch stands on the crossroads turned along the road to the harbour, as
  `hub-markers.ts` `roadAt`), west, south, east. Painted into the city's street decal
  (only its texels in the loop's box): the circuit's pink and white curbs along both
  edges of the carriageways (not across the crossings nor over the island's roads), a
  white turn arrow before each corner, a chequered start line across the arch's
  passage. Each corner walled on its outside by the circuit's pink barriers (Toit
  Néon's low barrier with its pink neon strip, `roofprop` 8: one across the apex, two
  along each outer sidewalk; 15 in all), on the sidewalks only: no street is closed.
- The park: the loop's lots with no building, no road across their middle, no water nor
  trail (the city's parks: (3 525, 11 925), (3 525, 12 075), (3 675, 12 075)), painted
  as the circuit's park (grass, a sand path inside the sidewalks, a grass island with
  an oak or a birch and bushes; never over street paint already there), their plants,
  small things and kiosks replaced: a lamppost at two corners, benches.
- The pond, in the park lot farthest from the roads: real water (15 points in an oval,
  4 px under the lot's lowest ground; the kart falls in and is put back), a wooden deck
  (the coast's `pier`) out from its north bank, reeds, water lilies, benches facing it.

No new prop type. Compared with the island before (props, heights, water, region
files, decals' texels, island.json): outside the box x 3 150..3 900, y 11 700..12 450
nothing changes; inside, 15 water points, 13 props removed, 43 added, ~2 000 texels of
the street decal; the regions r1-5 and r1-6, shore.png, minimap.png and far.bin change there only.

## Neon Harbour's security fence (`harbour_fence.py`)

Neon Harbour's circuit, laid into the island on the west coast (`circuits.py`,
`harbour`), is closed off like an industrial port by a chain-link fence topped with
barbed wire, with a single way in. `fence_harbour` runs last in the export (after
`dress_city_park`, before the glow map; SEED + 2063, none drawn: the fence is regular),
so every other site, road, trail, prop and the relief stay exactly as they were.

- The line: INSET (12) px inside the circuit square's sides (its corners (1 344, 8 192)
  and (2 880, 9 728)): its north side from the sea, its east side, its south side back
  west; sampled every STEP px, a sample on the water (sea, canal, bridge) or within
  ROAD_CLEAR (10) px of a road's flagged points (the spur road, the circuit's track)
  left open. On the sea's side (west) and along the canal (south) no fence: it stops at
  the quay's edge (half a step past the last dry sample), the water closing the way (a
  kart falling in is fished out on the dry ground).
- The sections: each straight run of open line cut into sections of equal length, about
  SECTION_PX (24 px: the model's 16 units at 100 %), their scale stretching the model to
  fit (100-110 %), turned along the run (as the circuits' fences), their barbed arms
  (the model's -y) out of the square. `harbourfence` (end of PROP_TYPES; hub-props.ts
  `harbourFence`): a galvanised post at each end on its concrete foot, top and bottom
  rails, the chain-link mesh as crossed strands (5 diamonds), an arm leaning out on each
  post carrying three strands of barbed wire and their barbs; ~12 px high, ~14 with its
  arms (over a kart). Solid [8, 1] (island.ts SOLID_PROPS): the kart stops on it.
- Here: 133 sections in 4 runs (3 228 px): the north side from (1 450, 8 204) to the
  north-east corner, the east side down to the opening, on to the south-east corner,
  the south side to the canal's end (2 473, 9 732); 2 ends at the water. The only
  opening: where the spur road comes in, centred on (2 868, 9 561), 94 px wide. No
  plant to remove (the circuit's ground is bare), no trail near.

Compared with the export before: the regions' heights and flags, island.json (but its
prop types, `harbourfence` at the end) and every prop identical; 133 props added, in
r0-4 and r1-4 only. `check_island.py` passes unchanged (no new prop on a road, in the
water or floating).

## Small things on the ground (`ground_details.py`)

`place_props` calls `place_details` last (its own random numbers, SEED + 2000: the
other props keep their places): jittered grids per biome (DETAILS: type, spacing,
keep probability, scales, tints), off the roads (ROAD_CLEAR), water, lava, bridges,
circuits, sites and `taken` cells, never on a tree's or rock's cell. Four types:
`pebbles` (stones and gravel: beaches, mountains, volcano, desert, wasteland, and
RIVER_DETAILS within RIVER_REACH cells of the rivers and lakes), `deadwood` (fallen
branches, dead leaves, two small brown mushrooms: forests, taiga, swamp, jungle),
`log` (a felled tree: its stump and trunk, solid [12.5, 3], LOG_CLEAR cells from any
trunk or other log), `bones` (desert, wasteland, volcano); plus the existing `fern`
(forests, jungle, swamp). The forests' edges get more (up to x(1 + EDGE_BOOST) within
~EDGE_REACH cells of another biome), the ferns more by the water. Each prop's 6th
number picks its tint (DETAIL_TINTS in `hub-props.ts`, multiplying the model's
colors: grey / sand / basalt / wet / pale stones, brown / autumn / wet / dry wood...);
the engine draws these four within DETAIL_RANGE (0.45) of the profile's prop range.
About 6 000 in all.

Engine side (`hub-props.ts`), each prop type is one `InstancedMesh`: it starts at
FIRST_CAPACITY (64) instances and grows by powers of 2 up to MAX_PER_TYPE when more are
near (`propCapacity`); a mesh with no instance is hidden (no program bound); it is
frustum-culled by the sphere round its instances (each instance's sphere widened ×2, ×3
for SPINNING types; a FAUNA type's sphere is centred on each foot with its `reach`,
how far its motion carries a vertex, `faunaRadius`), and only the drawn instances are sent again
(`sendFirst`, update ranges). `compileAll` compiles every type's shader at load. The
low props (model at most LOW_PROP_HEIGHT = 10 tall, not FLOOR_PROPS nor SEEN_AFAR:
bridges, piers, floating rocks, foam, mist) are drawn within the profile's `lowRange`
share of the prop range (phone 0.6, tablet 0.8, desktop and ultra 1: `propTypeRange`).
A new prop type needs nothing more; a low one that must be seen afar goes in SEEN_AFAR,
a new creature needs its `reach` in FAUNA.

The props filling the village (hedges, crop rows, garden props) have a poorer model
(`FAR_MODELS`: 100, 110 and 491 triangles down to 20, 20 and ~120, same size, colors
and variants, same material) drawn beyond FAR_MODEL_FROM (420 px) of the kart on every
profile: a second mesh per such type (slot `types + type`, `propSlot`), filled by the
same placing loop. Another type gets one by adding its entry to FAR_MODELS (a model, and
its parts if it has PARTS). The woods' and Valhalla's pieces have one too (`woodland`
936 triangles down to ~150, `nordprop` 1109 to ~200: same bits and colors, diamond
crowns of 8 triangles, `farGlow` tips still lit at night); on a phone at Valhalla this
takes the frame from 170k-229k triangles down to 104k-160k.

The heaviest far landmarks use the same mechanism, with a distance of their own: an
entry's `from` (LANDMARK_FAR_FROM, 1200 px, farther than the small props' 420 so the
switch of a big building is not seen up close; `farModelFrom(type)`, per type in
`HubProps`). Within every profile's prop range (1700 px at least), so the landmarks drawn
beyond it (the props layer's reach, `hub-landmarks.ts` asking `mesh(type, n,
hasFarModel(type))`) are always in their poorer model. Counted over `landmarks.json`
(model triangles x instances): `castle` 3242 down to 577 (its watchtowers, variant 8,
~660 down to ~115: six-faced drums, four merlons, the lit slit and the fire still
glowing), `tinastand` 6006 to 637 (seats and crowd as one strip per block, coarser
chequers, the board's rows, floodlights and start lights still lit), `rooftower` 2585 to
460, `tower2` 324 to 146 (two lamp windows per column, each at its own moment), `tower`
195 to 119, `chalet` 545 to 162 (one band on the log walls, the windows still lit at
their own moments), `portcrane` 1287 to 557 (the boom's truss as its chords and a flat
web, each bay of containers one stack per column, `farGlow` lights), `longhall` 3817 to
502 (six wall strips and roof bays, the shields as flat diamonds, the slits and the open
door still glowing), `impossible` 719 to 432 (two blocks per flight, five voussoirs, the
moons as eight-faced gems), `orbitpad` 3196 to 952 (the tower's lattice as flat strips
every 20, the rocket on six faces, the hazard stripes as flat quads, the blinking lights
kept): 163k down to ~69k for all the landmarks.

The far landmarks (`hub-landmarks.ts`) are culled one by one each frame (`cull`, the far
camera's frustum against each landmark's sphere: `landmarkSphere`, its model's radius
round its foot at its scale); their instances are written again only when one comes
into view or leaves it, a type with none in view is not drawn.

## Wildlife (`fauna.py`)

`place_props` calls `place_fauna` after the small things on the ground (its own random
numbers, SEED + 2011: nothing else moves). Purely decorative: not solids, no AI, no
physics. Four types, each model holding a group, moved entirely in its vertex shader
(`hub-props.ts` FAUNA, `faunaMaterial`: each vertex carries `hubFauna` = its member in
the group and a wing mark; the time is the wind's phase, a per-instance seed comes
from the instance's position; no per-instance CPU update):
- `birds`: a flock of 3 to 5 (the count drawn from the seed) circling the prop, its
  centre, 60 to 90 model units high, radius 40 to 76, clockwise or not, one behind the
  other, beating their wings with glides; over the forests, taiga, jungle, swamp and
  cherry orchards (BIRD_BIOMES), the lakes (at least LAKE_REACH cells from the shore)
  and the coast (gulls, within COAST_REACH cells of the sea's shore). Hue: gull, dark,
  brown.
- `butterflies`: a swarm of four fluttering in wandering loops a few units above the
  meadows, cherry orchards and forests, more by the flowers (FLOWER_BOOST); five hues.
- `fish`: two fish leaping in turn out of the lakes and calm rivers (unfrozen, at least
  FISH_REACH cells from the land, the surface flatter than CALM_SLOPE): an arc every
  ~9 s, nose up then down, a new heading each time; folded away (nothing drawn) the
  rest of the time. Silver or golden.
- `crabs`: on the beaches near the sea, a slow step sideways and back, the legs
  scuttling while they move. Red, orange, sandy.
Birds and butterflies fold away at night. All are drawn without weather (NO_BIOME:
no snow on a flying bird) within FAUNA_RANGE (0.55) of the profile's prop range.
`check_island.py` lets the birds and fish stand over the water (WET_OK) and the birds
over the roads (ON_ROAD_OK). Today about 410: 109 flocks, 211 swarms, 60 fish pairs,
31 crabs.

## Banks (`banks.py`)

`place_banks` (called by `place_props` after `place_details`, before the wildlife; its
own random: SEED + 2023, so nothing else moves) dresses the fresh water's calm banks:
`reeds` (a clump of thin blades and three bulrushes, swaying as the grass: SWAY) on the
land within REED_REACH cells of calm water, on a REED_SPACING px grid, kept in clumps
(a smooth noise); `lilypads` (five notched round leaves lying on the water, a white and
pink flower, a bud) on calm water at least LILY_NEAR cells off the shore: the lakes up to
LILY_FAR cells, the rivers' edges up to RIVER_LILY_FAR; and a few wet `pebbles` right at
the waterline (ground_details.py already lays a band along all fresh water). Calm: the
surface dropping less than CALM_DROP px across a 5x5 window. Never within
WHITE_WATER_CLEAR cells of a fall or a rapid (`place_props` gets the falls' props for
this), near roads, bridges, circuits or sites, in the SKIP biomes (sea, beach, city,
swamp and SWAMP_MARGIN cells around it, mushroom, snow, volcano, saltflat, crystal
waste) or within LAVA_WORKS_CLEAR px of Lava Works. Both types are small things
(DETAIL_TINTS: tinted per instance, drawn within DETAIL_RANGE); the trails go through the
reeds (SOFT) and over the lilies (AIRBORNE), the mountain roads' walls ignore both,
`check_island.py` lets the lilies stand on the water (WET_OK). Today: 1116 reeds, 303
lilies, 7 pebbles (mostly the meadow lake west of the village, the jungle, forest and
sakura rivers). No brooks or springs: new water cells would move the roads, bridges,
trails and every prop near them.

## The city's quays (`quays.py`)

Where the city (its biome and its streets and sidewalks, `fin["street_cells"]`) meets
the water, the bank no longer slopes gently into it as in the countryside: a quay.
`lay_quays` (called by `export` after the signposts, before the steps are rounded off
and the footings laid; its own random: SEED + 2065) raises every land point within
QUAY_REACH (7) cells of the water to the quay's top, then flat over QUAY_FLAT (4) cells,
then falling QUAY_FALL px per cell back to the ground; never lowered. The quay's top:
QUAY_OVER (2 px) over the nearest street beyond the promenade (`fin["street_cells"]`,
its height smoothed along the quay over CREST_SMOOTH cells), but at least QUAY_LIP_MIN
(5 px) and at most QUAY_LIP (8 px) over its nearest water's surface (the highest one
next to the first ring): no levee where the street is 3 px or more over the water. The
buildings standing on the promenade (their footprint within QUAY_FLAT cells of the
water) are lifted whole with it, their footprint and its margin flat at the quay's top
there, the ground round them falling QUAY_FALL px per cell (the promenade flat up to
their walls, no pit). Faded out over ROAD_BLEND cells toward the
roads and bridges (their profiles and decks kept: the bridges still rest on the quays,
no step) and URBAN_BLEND cells toward the countryside (its banks kept). Left alone: the
water, roads, bridges, lava, the circuits laid into the island and CIRCUIT_KEEP cells
round them (Neon Harbour's own quays), `fin["keep"]`, the big solid props' footprints
and Neon Harbour's container port (neon_harbour.py's REACH round its site: its quay's
sections on the waterline).

The wall: the quay's first ring (at least WALL_MIN px over its water) is recorded in
`fin["quay"]`; `shore_field` (through `quay_shore`) sets those points to SHORE_LAND
(-4) and their water neighbours to at least SHORE_WATER (48), so the engine cuts the
shore's facets right by the land point (hub-shore.ts cutShare, its 0.12 margin: ~2 px):
the land part drops 8 px over ~2 px, a near vertical wall. chunks.ts gives the city's
shore facets no `hubBank` (the low banks' "natural ground"), so the steep cut is drawn
as the city's rock: concrete grey (hub-ground.ts). On the quay's edge (WALL_IN px
inland of the wall, off the roads by ROAD_CLEAR px, off every prop but small things,
which are removed under them): mooring bollards along the sea (`portprop` 8, Neon
Harbour's, every BOLLARD_STEP px or so) and a low stone railing along the river
(`parapet` 0, the mountain roads' low wall, solid, sections end to end, gaps drawn by
place: GAP_SHARE). `check_island.py` is unchanged: the quays are lower than the spike
threshold and the water is below them (no water wall).

Today: 993 wall points (the bay's shore south of the river's mouth, from x 2 350,
y 11 800 px round to x 1 300, y 13 500 and x 2 480, y 15 850; its shore north of the
mouth, x 1 400 to 2 350, y ~10 000, Neon Harbour's square beyond; both banks of the
river from its mouth, x 2 600, y 10 150, up to x 4 450, y 8 150 px), 4 235 points raised
(6.9 px at most), 22 buildings lifted with the promenade, 67 bollards, 135 railing
sections; outside the city nothing changes. The fishing villages on the coast keep
their beaches (their huts and piers on the sand). The sea front's quay is now 5.6 to
7 px over the sea (8 before), its promenade flat at that height up to the buildings
and the streets (~2 px over them; before: a single raised cell, then the lots 4 px
lower). Along the river the quay's top is 4.1 px over the street beside it at the
median (7.1 at a fixed 8 px), but 2 px or less at only 53 of its 475 wall points: the
river's surface steps down beside the city's flat lots, which stand 0 to 3 px over it
(east bank ~x 3 500, y 9 560: water 17.9, street 17.4, quay 22.9; 25.9 before), so
the quay stays QUAY_LIP_MIN over the water there, a low levee (the export prints the
count: lowering the water would move the river, its falls and bridges).

## The city's waterfront (`promenade.py`)

`lay_promenade` (called by `export` right after `lay_quays`; its own random:
SEED + 2067) dresses the quays:

- the promenade: the strip of grass between the buildings and the quay's wall paved,
  painted on the city's street decal (`fin["street_decals"]`, its transparent texels
  only: the streets, sidewalks and footpaths kept; `bare`, no wild grass), large stone
  slabs in a running bond (SLAB 24 x 16 px), a lighter coping along the wall's edge
  (COPING px). It covers `fin["promenade"]` (QUAY_FLAT cells from the water by a wall,
  the buildings' lots included) and carries on round the buildings to the streets'
  sidewalks (`fin["promenade_reach"]`, QUAY_PAVE (10) cells at most), only the paving
  joined to the wall's edge without crossing a street (the lots behind a street stay
  grass). No street laid: `check_streets.py` still finds no carriageway in the water.
  The small things on the paving (grass, flowers, bushes...: LOOSE) are removed;
- its furniture, on the promenade, off the roads (ROAD_CLEAR px), the buildings
  (BUILT_CLEAR px round their footprint) and every prop but small things: the city's
  street lamps (`lamppost`) every LAMP_STEP (170) px or so, LAMP_IN px inland of the
  wall, and benches facing the water (`streetprop` 1, the streets' bench) every
  BENCH_STEP (85) px or so, BENCH_IN px inland, some left out (BENCH_SKIP); the bollards
  and railings are the quays' own;
- the breakwater: at the foot of the walls facing the open sea (a sea wall point whose
  OPEN_RAYS rays within ±OPEN_SPREAD degrees of its normal run FETCH (2 400) px over
  the water, OPEN_MIN of them at least: not the sheltered bay, the river's mouth nor
  Neon Harbour's canal), BLOCKS_PER heaps of granite blocks a wall point
  (`breakwater`, a new type at the end of PROP_TYPES: three rough blocks going 2.5
  under the water's surface, up to ~3.2 over it, about the quay's top once drawn 1.5
  times bigger; solid, radius 5, island.ts SOLID_PROPS; WET_OK in `check_island.py`),
  each BLOCK_OUT px out of the wall's point: the first offset whose facet (island.ts
  heightAt's triangle) lies all in the water, so it stands on the water's surface,
  never on the quay's top.

Today: 71 510 texels paved (4 px a texel), 63 lamps, 101 benches, 21 bushes removed;
the breakwater on 321 of the 518 sea wall points, 240 heaps, along the west coast from
x 2 200, y 12 100 to x 2 450, y 15 850 px and below Neon Harbour's square (x 1 350 to
1 600, y ~9 800). Neon Harbour's container port (REACH round its site) is left as it
was, the river's mouth's south bank facing the bay with it (its beach).

## Waterfalls and rapids (`waterfalls.py`)

The rivers' surface comes down smoothly (blurred along them), so `place_falls` (called
by `export` after the circuits, before `place_props`) makes the steps: along each
river's centreline, where the surface drops more than STEEP (1.6) px per cell (over
±WINDOW cells; not frozen, not within ROAD_CLEAR px of a road nor near a bridge or a
circuit) by at least MIN_DROP px, the stretch becomes a staircase of flat pools, about
FALL_DROP (42) px apart, each one at the level of its downstream end (the water only
goes down, the banks are shaped again by `place_props`: no wall of water). At each step:
a few `waterfall` veils side by side across the river (24 x 20 model units, a sheet
curving down from the lip to its foot, scaled to the drop, facing downstream, its
streaks running down in the shader with the wind's phase) and `foam` at its foot.
Stretches between RAPIDS (0.3) and STEEP px per cell get small foam patches every
RAPID_STEP cells (rapids). Its own random: SEED + 2005. Today: 6 falls of 35-39 px (3 on
the Grand fleuve north of the forest's lake, 3 on the jungle river below the glacier),
19 veils, 74 foams. Over each fall's pool (drop MIST_DROP px or more), `mist`: one
patch per veil (MIST_PER_SHEET), MIST_AHEAD px downstream of the foot, facing
downstream; three low thin sheets and two small sprays rising by the veil
(MIST_SHEETS, MIST_SPRAYS), ~26 model units across and 9 high, drawn translucent
(opacity 0.22: thicker, the overlapping sheets read as a white cloud hiding the
fall's foot; no depth written, `mistMaterial` in
`hub-props.ts`) and swaying on HUB_TIME (a slow wave up and down, the sheets
breathing in and out, each patch's phase from where it stands). The type is new, last
in PROP_TYPES (a translucent pass needs its own mesh: the foam stays opaque and
unchanged); the patches come with their own random, SEED + 2029, after all the other
props of `place_falls` (the falls and the foam keep their places). Today: 19 patches.
They are not solids; `check_island.py` skips them (WET_OK), so does `trails.py`
(AIRBORNE).

## Local random numbers (`local_random.py`, `check_locality.py`)

Placing a site in a wood used to move things all over the island: the woods drew
their numbers tree after tree, the streams shuffled every candidate cell of the
island, the mountain's hamlets shuffled theirs. Now the placers that scatter over
the whole island draw by position: `local_uniform(seed, *keys, n)` hashes (splitmix64,
vectorised) the seed and a place (a tree's x, y; a cell's j, i) into n uniforms;
`local_rng(seed, *keys)` gives a generator of its own to a place (a stream's source
cell, a hamlet, a park).

- `woodland.py`: each tree's seven numbers (variant rolls, scale, turn, the stump's
  scale, the size's roll and scale) from its x, y (SEED + 2031); the groves' themes
  stay a fixed grid drawn once (SEED + 2030, as before: the groves did not move).
- `streams.py`: the sources tried in the order of height x (0.6 + 0.4 x a hash of the
  cell), not a shuffle; each stream's meanders, stones, reeds, pebbles and culvert
  heads from generators keyed by its source cell. The meander noise is a fixed grid.
- `mountain_sites.py`: the hamlets' and refuges' candidates ranked by score plus a
  hashed noise per cell, the cable car's candidates tried in a hashed order, each
  hamlet, refuge and station's pieces from a generator keyed by its place.
- `island1_map.py` `place_props`: each city park its own generator; the grass and
  flowers their own (SEED + 951), no longer after the parks' draws. The trees, bushes,
  rocks, small things, banks and wildlife were already drawn on fixed grids (one
  number per grid point whatever is placed): local.

The switch redistributed the woods' variants and the streams once (props per type
within 3 %; 11 streams, 2 culverts as before; export time unchanged, about 38 s).

    .venv/bin/python tools/hub/check_locality.py [--hole I,J,SIZE ...] [--margin CELLS] [--keep DIR]

exports the island twice into a temporary directory (never src/assets), once as it
is and once with empty squares (`export(..., holes)`: nothing placed in them, no
stream through them, their ground kept; by default HOLES, one in the forest west of
Valhalla, one across a stream in the north-west), and compares outside the squares
plus MARGIN (12 cells): the woods' trees and variants must be identical; the streams
that changed must form a chain from a square (touching it, or pushed by a changed one:
lines within PUSH cells, sources within APART), the water and the ground outside the
changed streams' banks identical. It also lists the other props that differ (today:
none). Exits 1 otherwise. Still global: which of the island's best places the mountain
sites take, the streams' greedy choice among themselves (a stream rerouted round a
site can crowd its neighbour), `place_buildings` (village and city), the dressed sites.

## Checking the export (`check_island.py`)

    .venv/bin/python tools/hub/check_island.py [island dir] [--json]

Reports height spikes (none allowed), bridge decks more than
60 px above their water, walls of water, props in the water (but WET_OK's: the falls'
veils and foam) or on a road, props of an
unknown type and missing files, the city's streets (`check_streets.py`, see "The
city's streets"); exits 1 when something is beyond its tolerances (the
night skill runs it after each round).

`props_on_road` went from 7 to 25 with Route des illusions' track (its mirrors, the
garden's `monolith` 2, stand on its track's border ~42 px from its centreline, its
ribbon 52; its two fake walls, `impossible` 2, are arches across its road, driven
under): by design, as in its race; ON_ROAD_VARIANTS lets these variants (the 6th
number's bit) stand on a road, their types still counted elsewhere: back to 7.
`props_wet` 11: 4 of them its floating rocks over its mirror pools (`floatrock`, in
WET_OK now): back to 7. The 7 + 7 left are old edge cases (rocks and ferns at a road's
edge ~24 000-25 400, 8 750-9 300; two fences and a palm, an oak, a bush ~24 500-24 700,
10 000-10 330; a cactus and two rocks ~15 650, 14 740), within the tolerances.

## Bridges (`bridges.py`)

Where a road's centerline crosses a river or a lake: a level deck from bank to bank
(the banks' line lifted to 10 px above the water all across it, eased back over 12
cells of ramp on each bank: no hump), its points (the road's over the water and a ring
of 1 cell beside it) keep the deck's height with the water + bridge bits, and the
bridge is drawn by props along the road, one per span (a model of unit length,
stretched by its scale to fit, 85-115 %), 24 px onto each bank: `bridgedeck` (a
concrete deck on piers, steel railings, 60 px spans) over the lakes and the crossings
longer than 400 px, `bridgewood` (planks on posts, 24 px) on the mushroom trail and in
the forest, jungle, swamp, mushroom and taiga, `bridgestone` (a stone arch, 48 px)
elsewhere. Their parapets stop the kart (`SOLID_PROPS`: two thin footprints at ±19.5
model units). Laid after every other prop (their placements unchanged). 9 bridges on
island 1 (3 stone, 5 wood, 1 deck: the forest's lake).

Walkways (`lay_walkway`, `walkway_strip`): the same deck off the roads, for the
footbridges the kart drives across: the water points of a strip get the walkway's floor
height and both bits, and join `fin["deck"]` (the shore drawn as under the bridges;
`lay_bridges` keeps the decks laid before it). Used by the swamp's boardwalks
(`swamp_glow.py`) and Dédale Ninja's footbridge (`ninja_village.py`); their model's floor
stands at z 0, the height the engine reads at its centre.

## Mountain roads (`mountain_roads.py`)

`export` calls `lay_mountain_roads` right after the bridges (the other props unchanged,
its own random numbers: SEED + 2015). It walks each road in 30 px sections and compares
the road's height with the ground 2 to 3 cells beyond each edge (already eased toward
the road by its shoulder: the thresholds are a fraction of the real slope): more than
14 px below, a `parapet` (hue 0: a low stone wall, its white bollard capped in red) on
that edge, 2.05 cells from the centreline; more than 18 px above, a retaining wall
(the same type, hue 1 through `PARTS`: taller, no bollard). Runs shorter than 3
sections are dropped, one-section gaps filled; the outer edge of a hairpin (the
heading turning by more than 115 degrees over 260 px) gets a parapet whatever the
slope. Walls keep off the water, lava, bridges, circuits, race sites (320 px), the
junctions (another road nearest the edge) and the solid props already placed. Each
section is stretched along the road (its scale: the edge's own length in bends).

Avalanche galleries (`gallery`, 36 px segments, centred on the road, one every
GALLERY_STEP = 12 px: overlapping, since a prop cannot lean with the road, so the
roof's steps on a slope stay a third as high): at most 3, on
the most exposed 180 px stretches in the snow or rock above 380 px (the ground rising
on one side, falling away on the other), 290 px apart at least; the pillars (model +x)
on the downhill side, the back wall against the slope, the roof 29 px up (the kart
drives under it). Both walls are solid (`SOLID_PROPS`: two thin footprints at ±22.2
model units); no wall section under a gallery. Island 1: 65 wall sections, 3
galleries (39 segments) on the road up to Frost Peak, around (17786, 5193),
(18700, 5463) and (18960, 5614).

Half tunnels (`lay_half_tunnels`, called after the Frost Peak tunnel with its own
random numbers, SEED + 2053; every other prop, road, trail and the ground unchanged):
where a road runs along a cliff, the rock cut in an overhang over the road on the
uphill side, open on the void by a stone arcade. Each road is sampled every 15 px and
the ground 3 to 5 cells beyond each edge (as far as the rock reaches) compared with
the road's: a stretch of 6, 5 or 4 bays of 36 px (the longest that fits) needs the
uphill side above the road by 20 px on average, the downhill side below it by 18 px,
at least half as much at 75 % of its samples, a grade of 31 % at most, both edges off
the water, circuits, junctions and sites; then the best (the longest and steepest),
450 px apart, 60 px off the avalanche galleries' segments, 300 px off the tunnel's
portals and sections, no trail joining there, only plants and walls under its band
(78 px uphill, 40 px downhill: removed). One type, `cliffgallery`, its pieces as
variants (`PARTS`): its vault's segments (hue 1, 36 px, one every 12 px like the
galleries; hue 9 with a lantern glowing on the back wall, one in four), the cut face
rising from the uphill edge and curving into the overhang (its lip 35 px up), the
rough rock above going back into the slope; a pillar every 36 px (hue 2) on the
downhill edge, its plinth carried far down the cliff, a low wall along the bay and a
half arch each way (a quarter ellipse of 4 voussoirs springing from the capital 13
units up to its crown at mid-bay, light and dark by turns, a little proud of the
spandrel filling up to the lip: `CLIFF_ARCH`); a head at each end (hue 4 opening
toward the model's +y, 16 toward -y: the rock face round the opening, a masonry arch
ring, a big pier and its half arch into the first bay, a glowing lantern). Every
piece leans with the road (`SLOPED_PROPS` in island.ts): its hue carries, above the
variant's 5 bits, a code times 32: the road's grade along the model's +y in
hundredths (+64) plus 128 times its lift over the ground at its centre in tenths of
px (+32), both read off the road's height profile along the half tunnel smoothed
over 18 px (the road's bumps under a cell left out); the engine shears the instance
(its height raised by y × grade) and lifts it (`PropPlacer`), so the vault's
overlapping segments and the arcade follow the 20-30 % grades with no step (a few
tenths of a px between segments, instead of 3-5 px); its solids read the variant's
bits only.
The model's +x is the downhill side (rotation turned over
when the slope is on the road's right). Solids (`SOLID_VARIANTS`): the back wall at
-21.5 model units, the arcade at +22.2 (as a parapet), the heads' pier; the road
between stays clear (nothing under 12 units up over it: the kart and its camera pass).
When fewer than 3 are found, the stretches kept off by an avalanche gallery only are
tried again shortened (whole bays off their ends, 4 bays at least, still along the
cliff with the same tests), their centreline 40 px off the gallery's segments'
centres (`FIT_CLEAR`: the segment's half length, the head's reach and a gap), the
longest then the steepest first; the first two stay as they were. Island 1: 3 half
tunnels on the road up to Frost Peak, entered at (16761, 4649) heading east (rotation
86, 216 px), (17903, 5233) heading east-south-east (rotation 74, 180 px, just past the
gallery at (17786, 5193)) and (18447, 5341) (rotation 73, 144 px, shortened: it ends
~25 px before the gallery at (18700, 5463), the road going on under it); 57 pieces,
13 wall sections removed. The other cliff stretches are under the avalanche galleries
already.

## Trails (`trails.py`)

`export` calls `lay_trails` last, after the mountain roads (its own random numbers:
SEED + 2018; every road, bridge and other prop unchanged, apart from the plants
removed along the trails). The places: lookouts on crests (local tops of the smoothed
height between 140 and 760 px, 110 px above the ground 30 cells around) and on sea
cliffs (3 to 9 cells from the sea, above 45 px), the desert's ruin clusters (8 pieces
at least), one fall per run of falls (`waterfalls.py`), the lighthouses, the alien
ship, the giant statues and the stone refuges; none with a road's centreline within
420 px (already served), the race sites kept 360 px clear, ends 900 px apart, starts
300 px apart, quotas per kind, 12 trails at most. Each trail is a Dijkstra shortest
path (scipy csgraph, a 240-cell window, 8 neighbours) from a ring of free cells round
the place to the nearest road cell: no move steeper than 40 %, the cost the length
times 1 + 3 x the slope, plus the cross slope beyond 25 %, the trees' cells and the
water's edge; never over the water, lava, bridges, circuits or the solid props (their
footprint plus 10 px). The path is smoothed (only while it stays on free cells), its
start pulled onto the road's centreline. The ground is not cut nor filled: the points
within 0.7 cells of the line (fading out by 1.4) eased toward the trail's smoothed
profile, by 6 px at most. The plants and small things within 13 + 6 px (plus their
trunk) are removed. A lookout's end: three `parapet` sections (hue 0) in an arc 2
cells out toward the view (the direction the ground falls away most, the sea for a
cliff) and a `gardenprop` bench (variant 2) facing it.

`island.json`: the trails appended to `roads` (after the circuits' roads), their half
width 13 in `roadHalves`, `roadStyles` ("road" / "trail") and `trailColor`; chunks.ts
draws a trail's ribbon in its earth colour, its edges darker and narrower, a little
lower than a road's (it stops under the road's edge: see Road junctions); not painted far
away (natural ground, no road bit). The minimap gets a thin line. Island 1: crests
(13520, 2688), (23808, 6064); cliffs (3488, 4192), (3968, 17312); falls (14646, 5056),
(19859, 6370); ruins (26404, 16375), (23141, 16823); the alien ship (19210, 14540);
statues (16488, 17944), (16904, 15656); the lighthouse (4200, 2440).

## Circuits laid into the island (`circuits.py`)

`island1_map.py --export` stamps every circuit of `CIRCUITS` into the grid after
`finalize` (before the props): its heightmap (relative to grey 128, set on the median
island height around its square), its grounds' road (white), its water and lava (the
circuit's `water.colors`: blue = water, warm = lava; filled in within 8 cells of the
square's sides), biome jungle / volcano (within `volcano_radius` of its volcano), its
props (models and sprites as hub prop types, at their circuit size: scale / 1.5) and
its centerline as a closed road (`roadHalves`: its half width). The island's ground is
eased into the square over 20 cells; its own props stay out of the square. A circuit
is turned `turns` quarter turns clockwise, its top-left corner at (x0, y0) px; its
site (race entrance) is moved to its start.

Its ground's texture: `decal_image` returns its image (the circuit's map turned, its
faces' baked light divided out, the props' blob shadows kept, water and lava
transparent; packed into the decals' atlas by `export`) and its `island.json` `decals`
entry ({x, y, size, fade} px, then its `page` and `rect` in the atlas): the engine
paints it over the ground, the road ribbons and the far island in its square
(`hub-decals.ts`: only the decals present are compiled into the ground's shader, each a
square test and a read of its page inside it), fading over `fade` px at its sides.

A track's decal (not an arena's) is left out over the island's roads crossing its
square (`decal_image(spec, roads)`, `roads`: the island's road polylines px
with their half, 26; transparent within the half, fading over `DECAL_ROAD_FADE` 4 px,
never on the circuit's own road, its grounds' white): the island's ribbon is seen up to
the track's curbs, joining it there (Jungle Volcanique: road 7 from x 23 760 to the
track, near (24 000, 8 830)). The circuit's props within `ISLAND_ROAD_CLEAR` 36 px of
those roads (the island's road distance, before the track's), off its road, are
dropped (`_on_island_road`: 10 in the jungle).

### Road junctions (engine)

Nothing in the data: `hub-junctions.ts` (`RoadJunctions`, built by chunks.ts from the
roads' 12 px samples, the trails left out) finds where the roads meet: each run of
samples of two roads whose centrelines come within the narrower half (`MEET`), at
least 20° apart (`MIN_ANGLE`: side by side, a merge, gets none), its closest point; and
each road's end within the two halves of another road (a road stopping short of the
other's centreline). Each gets a disc of radius `1.5 x half / sin(angle)` (at most 2.2
halves; an end: at least half the gap plus a half; two roads ending there, one going
on from the other: `1.5 x half`, the wide disc bulged past the bend's outer edge),
the overlapping ones merged (15 on island 1). chunks.ts draws a disc of the road's colour (2 rings of 20 segments, no
rim) in the ribbons' mesh of the chunk holding its centre, `JUNCTION_LIFT` 0.5 px above
the ribbons, laid on the ground (4 rings: a level disc at its centre's height floated
over the ground downhill on a slope, a kart there looked sunk); none touching water,
lava or a bridge, none in the city biome (city_streets.py's decal paints the sidewalks
and carriageways up to the roads: the disc took that paint, cut in steps; the roads
just cross there). A trail's samples inside a road (`covered`) are left out but the
last before it leaves the road, laid on the ground (no lift) under the road's ribbon
(a ribbon's row: 5 points across, each on the ground, raised by the ground's bulge
between two of them, not level at the highest):
its square end no longer shows on the road. A ribbon's rim vertex lying on another road (within its half less 2
px: `covered`) takes the core's colour, so the roads joined read as one surface (not on
the bridges nor the trails).

- Jungle Volcanique: x0 23760, y0 8704, 1 turn, road half 52 px.
- Cratère (`crater-arena`, an arena: `arena: True`): x0 14960, y0 14272, 3 turns,
  biome desert; start (15575, 14751) px on the east of its floor. No track of its own
  (no ribbon, the island's road flags and distance kept in its square): the island's
  spur road `["crater-arena", CRATER_JUNCTION]` (last in ROADS, so the other roads'
  meander seeds don't move) runs east from the start to the desert crossroads (0.56,
  0.72), and the relief is cut down along it (`GATE_HALF` 40 px flat, then
  `GATE_SLOPE`): a gate through the rim. Beyond its rim's crest (`rim` 360 px from its
  centre) the crest height eases into the island's ground over `apron` 480 px all round
  (a round mound instead of the square blend ring); its decal fades out at the crest.
  Its props: cactus, boulder/rock (red: hue 2 via `tints`), spire (red-brown: hue 1), crate and barrel
  (two hub types added at the end of PROP_TYPES), banners as torches; its cliffs and
  items are left out. The module needs `build()` and, when its map's light isn't
  faceted, `baked_light(t)` (tools/crater_arena_map.py); maps without water/lava work.
- Patinoire Glacier (`ice-arena`, an arena): x0 18576, y0 6064, 2 turns, biome snow;
  start (19026, 6325) px, north-east of the rink's middle (18960, 6448), at the foot of
  the snowy mountains south of their frozen lake (the river east of it is kept out of
  the apron). Its spur road `[ICE_GATE, ICE_JUNCTION]` (last in ROADS) starts in the
  snow 310 px north of the middle (past the gap in the boards: no ribbon on the ice;
  more than 12 cells from the start, so the road's profile isn't raised to the site's
  pre-stamp plateau, the "cone" of finalize) and climbs through a gate in the glacier's
  walls to the mountain road's end (0.665, 0.277: the old site, now `ICE_JUNCTION`, so
  that road's waypoints don't change). `rim` 380 px, `apron` 360 px. Its props: pines
  as `snowpine`, snowy boulders and ice blocks as `boulder` (a soft bluish white:
  hue 1 for all of them, `tint_all`; the salt flat's boulders have their own, hue 5,
  a warmer salt-crusted off-white), crystals as `spire` (ice blue: hue 2, PROP_TINTS), the chalet as
  `cottage`, banners as torches,
  the boards as `fence` sections (`FENCE_TYPES`), and two new hub types, `igloo` and
  `snowman`, built in hub-props.ts from the arena's own builders (world/props/ice.ts,
  their rotation turned by `FACING_TYPES`); its walls, string lights and goals are left
  out. Its rink's red centre line is taken off its decal along the spur road's way
  in (`erase_red`: boxes in the turned decal, each row's red run filled from the
  ice on either side; the goal creases' orange kept). Jungle Volcanique and Cratère
  come out identical (heights, flags, biomes, props
  and decals compared).
- Dojo Sakura (`dojo-arena`, an arena: a walled temple courtyard open to the sky, so
  laid in the open, not as a building): x0 5008, y0 5696, 1 turn, biome sakura; in the
  sakura hills between the road from the city and the river (middle 5392, 6080; ~750
  px from both), its gate west facing the road, the dojo hall east; start (5589, 6162)
  px. Its spur road `[DOJO_ROAD, DOJO_GATE]` (last in ROADS) runs from a point on the
  road from the city (4622, 6257) to the gate's front (5002, 6080): the courtyard is
  entered through the gate's open middle. The two roads that went through its former
  site go through `DOJO_JUNCTION` (the same point); `FORMER_SITES` keeps that place's
  plateau and road cone, the trails' and the ruins' clearance (the ruins' lone pieces
  draw their random numbers only away from the sites: a moved site would move every
  piece after it, then the desert's sites, biomes, coast and trails), so no road, trail
  or other region moves. `rim` 380, `apron` 300 (a flat courtyard: no crest), `yard`
  292 (its decal cut at the walls' square, not the rim's circle; the green outside the
  walls is the island's), `bare` (no wild grass on its gravel), `water_all` (its pond's
  koi, lily pads and petals are water colours too, not lava). The module's
  `baked_light(t)` divides out the slopes, the long evening shadows (recomputed from
  `decor`, its random numbers reset) and the low sun's glow. Its props: sakura as
  `sakura`, rocks; and two new hub types drawn in variants (PARTS, a bit of the hue
  each, `VARIANT_TYPES` / `WALL_TYPES`): `dojohall` (1 dojo hall, 2 side hall, 4 gate,
  8 bell pavilion, 16 pagoda, 32 torii, from world/props/dojo.ts) and `dojowall` (1 wall
  section 24 long, 2 stone lantern, 4 bamboo fence section 16 long), their solids per
  variant (`SOLID_VARIANTS`, island.ts: the gate open in its middle, the torii's two
  feet); its strings of lanterns, the stage's and decks' skirts and the bridge are left
  out (the relief and the decal carry them). Jungle Volcanique, Cratère and Patinoire
  Glacier come out identical (their regions, decals and roads byte for byte).

- Forêt Potage (`soup-forest`, a track: the first `built` circuit, made by
  tools/build_circuits.py from its spec in tools/circuit_specs.py, no module of its
  own): x0 8720, y0 6416, 2 turns, biome forest, road half 50 (its half 46 and its
  edge's 4). `built`: its centerline the spec's straight segments (`_centerline`,
  tiles x 32, ~3 px apart), no heightmap (flat: the square set on the forest floor's
  median, 96 px; at most 22 px changed), no light baked in (its map used as it is).
  North-west of its soup kitchen, which stays dressed at the former site, the
  crossroads (`SOUP_JUNCTION` (0.36, 0.39), in `FORMER_SITES`; `site_dressed` dresses
  a moved site there; the glow forest's clearance round it too): the great pot ~330 px
  off the square's south-east corner, seen from the track. Start (9 799, 7 102) px on
  its east side, heading south; spur road `[SOUP_ROAD, SOUP_BEND, SOUP_TRACK]` (last in
  ROADS) from Valhalla's road (10 497, 7 267) west to the track's east side, ~240 px
  before the start (more than 12 cells: no plateau cone). Its sprites as props
  (`SPRITE_TYPES` takes a variant now): carrots `soupprop` 2 (60 %), broccoli
  `soupprop` 4 (50 %), toadstools `mushroom` (72 %), at the sprites' height; 73 of 75
  (2 within ISLAND_ROAD_CLEAR of the spur). The decals' atlas: 13 decals, 2 pages
  (4096 x 4096, 1536 x 768). Compared with before (props per region, region bins,
  island.json): roads, bridges, trails, tunnels, rivers and the other sites
  unchanged; heights changed only in the square and its blend, along the spur (up to
  3 px) and round the streams. What moved anyway: the woods' variety re-rolled across
  the west and north (`dress_woodland` draws its random numbers tree after tree: the
  square's trees gone, every later tree draws another), the streams' sources (16 to
  100 px: `_pick` shuffles every candidate cell of the island), the signposts' scale
  and angle jitter (drawn post after post; a post more at the spur's junction and one
  at the old crossroads, two gone: their Forêt Potage arrow now told by the
  crossroads' post), the soup kitchen's broccoli and toadstools near the square.

- Circuit Tina (`tina`, a racetrack, `built` as Forêt Potage): x0 5888, y0 10976, 2
  turns, biome meadow, road half 60 (its half 56 and its edge's 4). In the meadow
  north-west of its former site, the crossroads of the roads from the village, Retro
  City and the gala (`TINA_JUNCTION` (0.26, 0.62), in `FORMER_SITES`: its plateau, its
  flags and billboards kept; the roads through it now name it). Placed there, rather
  than over the practice ring: south of the ring a brook (y ~13 750) and the meadow's
  stone watchtower (7 200, 14 144), west of it the city; north of the village road the
  meadow is open, 130 px clear of the road, 165 px of the farms' fields east. Start
  (6 863, 11 999) px on its south straight heading west, seen from the village road;
  spur road `[TINA_ROAD, TINA_BEND, TINA_TRACK]` (last in ROADS) from the village road
  (7 062, 12 755) north to the track's south-east corner, ~170 px before the start.
  Flat: the square set on the meadow's median round it, 64 px (-46..+5 px: a knoll at
  its south-east cut down, eased over BLEND). Its sprites as props: flags `tinaprop` 4
  (89 %), tyre stacks `tinaprop` 2 (67 %); its map's buildings (five walled stands,
  boxes 96 and 160 px) as grandstands (`buildings` in its CIRCUITS entry, new: hub type
  `tinastand` 1, scaled so the model's 76 units match the box's long side, 84 and 140 %,
  turned toward the nearest point of the track; `track_px` gives a circuit's
  centreline in the island). 64 props, 5 of its flags and tyres removed under the
  venue (`tina_ring.py`). The decals' atlas: 14 decals, page 2 now 2816 x 1280.
  Compared with before (two exports, every prop, height, water, road and biome cell,
  island.json's roads, rivers and tunnels): nothing changed outside the square and its
  blend (24 cells round it), the spur's band (10 cells) and 1 400 px round the former
  site (the ring's ground and pieces gone), but 3 signposts in the city whose arrow to
  Circuit Tina points to its new start (a new distance, one arrow's scale). Streams,
  rivers, bridges, trails, tunnels, the other sites and the woods identical.
- Frost Peak (`frost-peak`, a `built` track): x0 15936, y0 5152, 1 turn, biome snow,
  road half 48 (its half 44 and its edge's 4). On the slope south of the pass, under
  its station (the bowl and the mountain north of the pass have no flat 80 cells; the
  plain further south is the glowing mushroom forest): `tilt`, the square laid on the
  least squares plane of the island's ground round it (its 2-cell ring: 9.3 %, +1.23
  px a cell east, -0.82 south; base 129 px at its middle; the track 80 to 181 px)
  instead of a flat median (a ~50 px cut and fill). Start (16 175, 5 344) at its
  north-west corner, heading east along its north side (the observatory up on the
  left); its arch on the start line (the circuit's road: rotation 270°). Spur road
  `[FROST_ROAD, FROST_BEND, FROST_TRACK]` (last in ROADS) from the road up to the pass
  (15 865, 5 019) down to the track's corner (16 100, 5 344), coming in along the
  north side just before the start. The pass stays the road's point (`FROST_PASS`
  in the road to Patinoire Glacier, in `FORMER_SITES`: its plateau, its dressing, its
  tunnel and half tunnels as they were). New: `KEPT_PLACES` / `kept_places()` (the
  plateaus, the race buildings' sites, the desert, coast and mountain sites, the
  parapets and the half tunnels still see Frost Peak at the pass, in its turn among
  the sites: no plateau at its start); `place_mountain_sites(late=)` (no
  CIRCUIT_CLEAR from a circuit laid after the hamlets, and no hamlet within
  LATE_REACH 26 cells of it: otherwise the hamlet east of the square moved 700 px,
  and one more across the west); `keep_roads` (`roads_kept`: the roads not ending in
  a square keep their ground and banks, KEPT_BANKS 3 cells, where the ring is
  eased); `spill` (the snow spilt up to 16 cells round the square, a noisy edge: no
  white square on the bare rock); `swept` (its decal's flag: no weather's cover on its
  ground, `hubSwept` in hub-light.ts: under the snow biome's snow, cover 0.85, the
  track was white); per-circuit `sprites` (its tree `snowpine` 52 %, its rock `rock`
  67 %, at the sprites' 22 and 12 px; its 6 wall boxes left out). 95 props. Checked
  against an export before (check_locality.compare, squares (996, 322, 81) and the
  spur's (982, 302, 28), margin 29: the ring's corners): streams, water, the woods'
  4 867 trees, every other prop the same; ground: 2 points by 0.04 px at the ring's
  south-east corner; only the signposts' Frost Peak arrows changed (the tunnel's west
  junction: its distance; a trail post's arrow gone). Inside the ring: 9 parapets more
  on the road to Patinoire Glacier (the ground eased down beside it). Regions changed:
  r7-2, r7-3, r8-2, r8-3, r9-2 (a signpost); check_island OK (props on roads 7, wet 7,
  as before).
- Dédale Ninja (`ninja-maze`, a walled track, `built`): x0 5584, y0 4224, 1 turn,
  biome sakura, road half 52 (its half 40 and its gap 12). South of its hidden village
  (`NINJA_JUNCTION` (0.21, 0.18), in `FORMER_SITES`: the village still dressed there),
  between the road from the city (181 px off the square's north-west corner), Dojo
  Sakura's square (208 px south) and the river (east): the only room near the village,
  all of it on the hills' slope (80 to 237 px over the square). Flat: the square set on
  the ring's median, 118 px (cut up to 119 px at the north-west corner, filled up to
  38 in the south), eased over `blend` 9 cells only (short of the road from the city),
  over 38 along its spur road (`ramp`: its line, a 90 px half width, the blend fading
  back over as much again; the spur's grade 25 % at most). No plateau at its new site
  (`UNFLATTENED`: its start in the square's corner, the river's valley in the plateau's
  reach). Start (6 735, 4 400) px in its north-east corner, heading south; spur road
  `[NINJA_ROAD, NINJA_STREET, NINJA_GATE]` (last in ROADS) from the road through the
  village (a point on it, 5 985, 3 637: the road meanders ~60 px off the crossroads)
  down between the training yard and the pond's garden, then south through the gate
  (`maze.gate`: the map's tiles col 0-1, rows 16-19 opened, before it is turned) into
  the top corridor, ~500 px before the start; a signpost at its junction.
  Its walls (`maze`): the map's boxes are its grounds' closed tiles (32 px); every run of
  a closed tile's side facing an open tile or the outside becomes `dojowall` 1 sections
  (`maze_walls`: at most 64 px long, scale 178: 40 px high, solid [12, 2.2] times it;
  inset 9 px into the box, on the island's points off the corridors' road), 270 in all;
  the decal drawn on the corridors and the gate only (dilated under the walls), the
  island's grass in the walled courts, a pagoda (`dojohall` 16) in the two 256 px courts
  and a cherry tree in each other court at least 128 px across (`courts`, their own
  random numbers); its 51 lanterns as `torch` (`sprites`: a circuit's own sprite types;
  those in the gate dropped). The village: `_road_axis` skips a road starting or ending
  within SPUR_NEAR of the site (the spur), the small maze's pieces, terrace and clearing
  gone (its random numbers still drawn), the watchtower on the spur's way moved by the
  gate. The signposts now draw their scale and turn at their place (`local_rng`).
  The decals' atlas: 14 decals, 2 pages (4096 x 4096, 2816 x 1280). Compared with the
  island before (the signposts' local draws included: props per type and place,
  heights, attributes, biomes, island.json) outside x 5 100..7 400, y 2 850..5 900 px
  (the village, the square, their blend): nothing changed but the mouth of the stream
  that crossed the square (gone: 71 height points, 6 water points, 20 reeds and 6
  pebbles shifted by a px along the river) and the post at (4 565, 6 287) (its
  Dédale Ninja arrow dropped: further now); roads, bridges, trails, tunnels and the
  other sites unchanged (the trails' indices shifted by the spur road). In the game:
  the spur road down from the village, the gate, the whole loop driven; the walls stop
  the kart.
- Lava Works (`lava-works`, a `built` track with a relief: its void's heightmap, the
  lava 4 px under the track, `VOID_DEPTH`, stamped as the other heightmaps): x0 25904,
  y0 8320, no turn, biome `forgevalley` spilt 16 cells round it, road half 52 (its half
  48 and its edge's 4). In the lowland at the volcano's eastern foot, below its valley
  of forges (`LAVA_VALLEY` (0.875, 0.36), in `FORMER_SITES` and `KEPT_PLACES`: the
  valley, its canals, forges, rails and lampposts dressed there as before; the banks'
  clearance round it too), ~600 px down the slope from the valley's south-east flank
  (out of its reach: r > 1.75), 352 px east of Jungle Volcanique's square (more than
  its blend) and 680 px from the sea: closer, coast_sites.py's CIRCUIT_CLEAR (500 px)
  took coast cells out of its candidates and its global shuffle moved the four fishing
  villages (one on the coast just north-east) and the wrecks. Flat at the lowland's
  median, 47 px (25..65 under the square). The circuit's lava (its three colours: warm,
  lava) inside the loop: 2 244 lava points (the island's `lava` bit: the kart falls in
  and is put back; its 128 px border filled as ground, EDGE_FILL: the track's outside
  is cinders); its ten floating brick blocks as `forge` (`buildings` with no variant:
  the forge's 68 units on the box's long side, its furnace facing the track; `forge`
  in check_island's WET_OK); its 24 lamps as `lamppost` 67 % (turned as the valley's:
  their lamp over the track). Start (26 112, 8 480) at its north-west corner heading
  east, the valley up on the left; spur road `[LAVA_ROAD, LAVA_BEND, LAVA_TRACK]` (last
  in ROADS) from the hairpin of the road up to the valley (24 452, 8 600) east, north of
  Jungle Volcanique's track, to the track's west side (26 040, 8 690), ~250 px before
  the start; a signpost at its junction. Compared with the island before (two exports:
  heights, water, lava, roads, biomes, attributes, every prop, island.json): every
  change inside x 24 448..27 568, y 7 952..9 984 px (the square, its blend and spill,
  the spur), but the signpost at (24 840, 7 655) whose Lava Works arrow points to the
  new start; Jungle Volcanique's square, the valley, the coast, the streams, the woods,
  the other roads and trails unchanged (the trails' indices shifted by the spur and the
  track).
- Valhalla (`valhalla`, a track with relief, `built`): x0 9984, y0 4160, 1 turn, biome
  taiga, road half 50 (its half 46 and its edge 4). In the taiga's valley south-west of
  its hall (`VALHALLA_CORNER` (0.41, 0.17), the roads' corner, in `FORMER_SITES` and
  `KEPT_PLACES`: the hall, the longship, the plateau, the mountain's hamlets and the
  roads stay as they were round it; the two roads ending there now name the corner,
  the same point). Its relief laid with it: its heightmap (heightScale 4) puts its void
  (the map's lower half, the sky under the slabs) 4 px under its slabs; the void's
  colours are blue, so the island's water (a kart falling in is fished out, as the
  race respawns it), the slabs a causeway across it, set on the ring's median, 85 px,
  eased over 20 cells (no `tilt`: the water stays flat). `lake` (4, 0.7): the void's water rounded and made uneven by a noise (its own
  random numbers), never grown, its left-out ground eased up to the slabs' level within
  3 cells of it (no step along the region's straight side); 932 water points west of
  the track (its forest half east, toward the road). `swept`: the slabs seen when it
  snows. Its sprites: its 40 trees as the hall's spectral trees (`nordprop` 32, 65 %),
  its 18 runestone lamps as its runestones (`nordprop` 1, 78 %). Start (11 078, 4 400)
  px at its north-east corner, heading south; spur road `[VALHALLA_ROAD, VALHALLA_BEND,
  VALHALLA_TRACK]` (last in ROADS) from the road down to the Forêt Potage (11 694,
  4 320) west to the track's corner, ~50 px before the start: 650 px long, under the
  signposts' PAST (700), so the far posts keep their arrow to Valhalla (with the spur
  840 px long they dropped it, one post going). Placed first 320 px further north: the
  ring's ease then ran into the longship's yard terrace and its footing, a 25 px wall
  (up to 95 %); here the new slopes stay under 38 % (a few cells along the spur).
  `landmarks_hills.py` now draws at the candidates' places (`local_rng` /
  `local_uniform`: the crests' jitter, the towers' scale, the temple's score and its
  cherry trees): the square's ease removed a crest candidate near it and shifted every
  later draw (the three watchtowers' scales, the temple's trees). That alone changes
  the towers' scales and the temple's 10 trees (same places). Compared with the island
  with that change only (`check_locality.compare`, squares (624, 260, 81), (690, 266,
  20), (712, 266, 20), margin 29 cells: the ease's 20 cells diagonally): no water nor
  ground point and no tree differs outside; only three signposts' arrows to Valhalla
  (their distance, one post's order). In the game: the arch on the start line, the
  spur road, the slabs, the spectral trees and the lake.
- Route des illusions (`illusions`, a `built` track with relief): x0 19104, y0 16960,
  3 turns, biome saltflat, road half 52 (its half 48 and its edge's 4). On the salt
  flat east of its garden (`ILLUSIONS_GARDEN` (0.62, 0.85), in `FORMER_SITES` and
  `KEPT_PLACES`: the two desert roads end there, the garden, its plateau and the
  desert's sites as they were), clear of the belvedere's foot. Its relief kept,
  relative to the ring's median (base 64 px; the flat from ~87 px north to ~44 south,
  the square flat as a lake must be): its road and fake roads at 0, its void at its
  heightmap's -4 px; `pools`: only the void its track encloses is water (its surface
  at -5: two mirror pools, 1 606 points; falling in respawns, as the void does in the
  race), the void reaching the map's sides the salt flat's ground (the decal
  transparent there). Start (19 296, 17 999) on its west side heading north (the
  garden and the belvedere on the left); spur road `[ILLUSIONS_GARDEN,
  ILLUSIONS_MIRRORS, ILLUSIONS_STAIR, ILLUSIONS_TRACK]` (last in ROADS, 1 637 px,
  51..60 px) from the garden's middle out between two of its mirrors (68 and 72 px
  off), between its monoliths and north of its lower stair to the track's south-west
  corner; a signpost at the garden. Props (26): its 16 mirrors as `monolith` 2 (60 %,
  its sprites' 18 px, `facing` the track), its 8 floating boxes as `floatrock`
  (`floating`: 2.2 % a px of their side, tints at random), its two fake walls
  (circuit_specs.py `fake_walls`, driven through in the race) as arches to nowhere
  (`impossible` 2, scale 330: the doorway's other sky over the whole road) across
  it; the arches' legs and the site arch's pillars on pads of ground at the road's
  level (`arch_legs`, 26 px). Laid late: the desert's ruins, oases, statues and
  camps, the salt flat and canyon and the coast's sites draw their places in turn
  from the free cells of the whole desert and coast (a permutation, a noise per
  candidate), so a square or a road there before them moved them all (first try: the
  ruins, the oases, the coast's villages and wrecks reshuffled). `LATE_CIRCUITS` are
  stamped after `place_props` and `LATE_ROADS` (the last roads of ROADS) get no band
  in `generate`'s relief nor a profile in `finalize`: `lay_late_roads` lays them then
  as `finalize` does (a smooth profile at ROAD_GRADE at most, the road and its
  shoulder, the road's distance where nearer; no water crossed), the props under the
  square and within LATE_ROAD_CLEAR cells of the road removed. Compared with an export
  before (props per type and place, heights, water, road, lava and biome cells)
  outside the square and its ring (22 cells), 1 100 px round the garden and 12 cells
  round the spur: nothing changed but the crossroads' signpost east of Cratère (its
  arrow to Route des illusions dropped: further now) and the trail's post at
  (16 507, 17 141) (its distance); the garden identical. In the game: the spur from
  the garden, the start under the arch, the pools, the arches driven under; the track
  flat at 64 px, the spur at 25 % at most.
- Toit Néon (`rooftop-arena`, an arena with relief, `roof`): x0 4672, y0 10016, 1 turn
  (its start on its west side, its upper deck P5 east against the hill), on the
  meadow's hillside east of the road leaving Retro City for the sakura hills (36 px
  by the road, ~70 east), across that road from its neon block (`ROOFTOP_CORNER`
  (0.15, 0.51) in `FORMER_SITES` and `KEPT_PLACES`: the road through it, the plateau,
  the city's lots and the block's dressing as they were; the arch's former point on
  the road, SITES_ON_ROAD, kept for the dressing and as the spur road's start).
  `roof`: the deck (its map's 640 px square and its parapet, `edge` 328 px from its
  middle) at the ring's median (base 55 px) + `height` 40 + its relief (the upper
  deck +18, the helipad +10, the kickers, ramps between: the deck 95..113 px), its
  walls falling to the ground over `fall` 8 px (a sheer drop: from the deck's last
  ring of points, 320 px from its middle, straight to the ground's at 336; 26 px high
  at least, ~60 on the city side) behind its building's façades (`ROOF_SHELL`,
  `_shell`: `roofshell` sections 32 px long on that ring, at the deck's height,
  turned outward, each side laid in runs of one level (a segment between two of the
  ring's points at the higher of its ends: the upper deck's two steps on the east
  side given to its level, their section's top over the step's cell of slope; whole
  sections centred on a point of their run's level, a half section, `roofshell` 8,
  16 px, where a run's length is odd: `_shell_run`), 19.5 px deep over the slope, their face carried 84 px down under the
  ground; a pillar on each corner; their two patterns of lit windows drawn by
  position, `local_random`, SEED + 2062, passed by `stamp_circuits(seed=)`; none
  across the ramp: out to its walls' inner face, 37 px, either side of it); the kart is stopped at
  the deck's edge and at their foot (SOLID_VARIANTS); nothing changed in the square
  beyond the façades (ground, biome, flags, props: the city's lots near its
  south-west corner; the island's props under the façades removed, the square's mask
  out to them); the deck's biome `rock` (the city's sites are signed apart,
  signposts.py), its walls and the ramp's sides `city` grey; no gate cut. The arch's
  passage leaves the façades (`arches.py` FLOOR_OK `roofshell` 1, 2, 4, 8, 16: the deck's
  edge, 41 px west of the arch). The spur road (appended to ROADS
  after SITES_ON_ROAD, a late road: 393 px) from the former arch east to the start
  (4 777, 10 400); its last `ramp` 340 px raised along it (`_ramp`: a straight slope
  from the ground at its foot, 33 px, to the deck, 95 px: 18 %, 34 px half wide)
  between its walls (`ROOF_RAMP_WALL`: sheer sides, no slope of earth): level across
  out to them (every point of a facet reaching within their inner face, 37 px from
  its centreline), its one facet of slope down to the ground behind their face (77.5
  px: the 16 px grid's facets are ~19 px across the ramp's way, twice; `_ramp` prints
  how far the slope reaches, 75.4 px, and asserts it within); 21 sections
  (`roofshell` 16, 32 px long, from where their end leaves the deck's last ring down
  to the foot, the last few px there under the parapet's height left sloping), their
  origin on the ramp 34 px from its centreline (the ramp's height there), turned
  along it (+x outward), leaning with it (island.ts `SLOPED_PROPS` `roofshell` 32:
  their grade, ±18 hundredths, and a lift of a few tenths of px to the ramp's level
  in their hue over the variants' span; check_island's `ON_ROAD_VARIANTS`); their
  cells in the square's mask (the island's props there removed) and in
  `fin["roof_walls"]` (neon_rooftop.py's dressing keeps off them). A cut across the
  ramp (4 563, 10 453), heights every 8 px from -96 to +96 across: before 34 34 34
  34 34 34 43 55 60 63 64 ... 64 58 49 43 37 34 34 ... (the earth sides from 34 px
  out to 50); after 34 34 34 34 46 60 64 ... 64 56 41 34 ... (level to 40-48 px
  out, the slope hidden in the walls, 37..77.5 px), within the walls 64.0..64.2.
  Compared with an export before: heights changed outside 360 px of the deck's
  middle only along the ramp (4 384..4 688, 10 368..10 528); 21 walls and a half
  section added, a flower under a wall removed, the neon block's two road signs that
  stood in the walls' way placed again by the dressing ((4 502, 10 541) -> (4 516,
  10 549), (4 632, 10 364) -> (4 672, 10 507)); nothing else. Its map's light is the night's (RGB: ambient, lamps'
  pools, neon): `rooftop_arena_map.baked_light` paints it again from its seed, the
  decal divides it out by colour and draws the albedo at `night` 0.9; `night_light`
  (the lamps and neon alone) is the deck's glow at night (`night_glow`, a 16th light,
  `check_island.py`). Props (63 on the deck, its circuit's own): its cars as
  `roofprop` 2/4 (warm paints pink), barriers 8, AC units 16, lamp posts 32 at the
  map's size (VARIANT_SCALES), crates and barrels; its stairwell (`roofgear` 1, its
  door the map's front: FACING_TYPES), water tower (2) and the two radio masts on its
  deck (4); the masts off its deck, its vents, cones, walls and outer towers left
  out. With them its building: 78 façade sections (2 of them half sections, beside the
  upper deck's steps) and 4 corner pillars (96 px cut by the ramp). Laid late (the city's buildings are placed
  over the whole city). Compared with an export before (props per type and place,
  heights, attributes, biomes): outside the deck, its walls, the ramp and the block's
  dressing nothing changed but one signpost's arrow (4 565, 6 287: its distance) and a
  tree at the walls' foot turned plain oak (woodland's draw); a signpost at the
  spur's junction. In the game: up the ramp from the road, through the arch on the
  deck (Entrée: the battle starts), the walls' drop; at night the deck lit purple, its
  lamp posts', cars' and barriers' neon. The façades (compared with an export before):
  heights changed within 336 px of the middle only (the walls' second ring of points
  back to the ground), biomes within 352, the flags nowhere; 81 `roofshell` and 4
  `roofgear` added, 3 flowers and a bush back on the ground the old walls covered, one
  woodland variant at the façades' foot (5 423, 10 242) drawn a plain birch; nothing
  else. A cut through the deck shows the façades' faces upright over the whole drop.
- `roofshell` (PARTS bits, SOLID_VARIANTS; hub-props.ts `roofShellParts`, its top at
  the prop's ground, the deck's edge, its front +y outward): 1 and 2 a section (half
  10.7 × 13 from the edge: its wall from the edge down to -56, a kerb with hazard
  paint, a pink neon band under the edge, six floors of concrete bands over dark open
  levels, a few bays lit warm, cyan or pink: two patterns), 4 a corner pillar (13 × 13,
  the floors on both faces, a cyan neon strip down its edge), 8 half a section (half
  5.3), 16 a section of the ramp's walls (along y, half 10.7; from its origin on the
  ramp a concrete parapet 2.4 thick and 4 high with hazard paint on top from x 2, the
  wall's top out to its face at x 29, a pink neon band under its edge and the floors'
  bands down its face to -56; sheared with the ramp, SLOPED_PROPS). Two types, not one: the
  81 façades draw only their own light parts, not the deck's pieces.
  `roofgear` (`roofGearParts`): 1 the stairwell (half 9.3 × 12, 15 high: its door
  under a cyan light at +y, its sides' windows lit, a green EXIT sign on its roof), 2
  a water tower on four legs (`roofWaterTower`, a cyan neon ring; its solid its legs
  only: the kart drives under its tank), 4 a radio mast (~34 high: three braced legs,
  red lights, a dish; a base 2.6 round).
- Neon Harbour (`harbour`, hand drawn by tools/harbour_map.py: `unlit`, its
  centerline that script's `centerline`, densified): x0 1344, y0 8192, 1 turn, biome
  city, `bare`, road half 52. On the west coast just north of the bay, across the
  river's mouth from its container port (`HARBOUR_PORT` (0.115, 0.53), in
  `FORMER_SITES` and `KEPT_PLACES`: the road from the south still ends there, the port
  dressed as it was, coast_sites.py's HARBOUR_CLEAR still round it). `sea`: set at
  `base` 5 px (not the ring's median: the slope behind rises to ~40 px, cut down and
  eased over BLEND), its water (its heightmap has none: the map's water colours) at
  the sea's level (WATER_SURFACE), none filled in at the sides and flagged the sea's:
  its sea strip (the map's south) on the island's sea to the west, its canal (the
  map's east) along the square's south side, its basin and channel (1 894 points).
  `deck`: the channel goes on under its bridge (the painted deck's rect, the decal
  transparent there): the deck's points get both bits (fin["deck"], the island's
  bridges' way: the kart rolls on it, the water drawn under it), level at its
  heightmap's 12 px (17 px) from span end to span end, ramps of 70 px on the relief's
  band (+-70 px) instead of the race's hump; two `bridgedeck` spans (175 %: 105 px,
  their rails at the road's half). `headings`: its 4 gantry cranes (`portcrane` 1,
  125 %, booms over the sea and the canal), its ship (`portcrane` 2) and 16 bollards
  (`portprop` 8) turned the way their rotation says; `boxes` by facade: its 10
  containers as stacks (`portprop` 1 / 4, two a box, 333 %), its 6 warehouses and the
  office as `portcrane` 4 (pieces along the box, their doors toward the track), the
  lighthouse (`lighthouse`); its pink lamps as `lamppost`, its floodlights as the
  port's masts (`portprop` 16, facing the track, lit on the glow map with the port's).
  Left out: the container tunnels, the parked cars, the gates and booths, the anchor.
  Start (2 649, 9 142) on its east side heading north along its warehouses. Spur road
  `[HARBOUR_ROAD, HARBOUR_BANK, HARBOUR_SLOPE, HARBOUR_SHORE, HARBOUR_EDGE,
  HARBOUR_STUB]` (last in ROADS, 3 291 px, 65 down to 5 px) from the road north of the
  river's bridge down its west bank to the stub off the roundabout's east side. Laid
  late (the city's lots and streets draw in turn over the whole city), and its road
  after it (`LATE_ROADS_AFTER`: on the ground eased round the square, no step at its
  side); the city's lampposts and streets laid without the late roads, then
  `lay_lampposts` along them and `clear_late_ground`: the buildings whose lot's ground
  the late square and roads moved (LATE_MOVED) or which reach the road removed (43),
  the streets' decal transparent on the square and the road. Compared with an export
  before (heights, water, sea, biome, road, lava, bridge, attrs, props per type and
  place) outside the square and its ring (23 cells) and 12 cells round the spur:
  nothing changed but one signpost (4 565, 6 287: its arrows to the harbour, now at
  the spur's junction); road_dist (the distance to the nearest road) differs far off,
  as with any new road; the river's banks within 1 px. check_island: props_wet 11 and
  props_on_road 25 as before. In the game: the spur down to the roundabout, the arch
  on the start line between the warehouses, the bridge's ramps and deck (17 px) over
  the channel, the cranes over the ship; at night the warehouses' windows, the lamps
  and the arch lit. The deck's ribbon takes the island's bridge colour (brown), as
  the island's own `bridgedeck` crossings.

Decals: `MAX_DECALS` is 6 (hub-decals.ts and island1_map.py); the island uses 5 (3
circuits, 2 fields' groups). (Since then 8, all used: 4 circuits, 2 fields' groups,
the gardens' paths, the city's streets; now packed into an atlas, 32 at most: see
"The decals' atlas".)

## The decals' atlas (`decal_atlas.py`)

The ground decals' images (the circuits', the fields', the paths', the streets') are
no longer one image each (a sampler each in the ground's fragment shader: 8 at most,
all used) but packed by `export` into a few atlas pages, `decals-<k>.png`
(`island.json` `decalPages`: [{image, width, height}]); each decal keeps its
rectangle there (`page`, `rect`: x, y, width, height texels; its map place, size and
fade as before). The images are copied byte for byte.

- Pages: ATLAS_MAX 4096 texels a side at most (every WebGL 2 phone and tablet takes
  it; 2048 would hold a single 1280-texel circuit a page, too many samplers for the
  circuits still to lay), cut down to what they hold (WebGL 2 needs no square nor
  power of two). Packing: the biggest first, each at the lowest place along the page's
  skyline, then the leftmost, on an ATLAS_ALIGN (64) texel grid; a new page when
  full. Today: 8 decals in one 4096 x 3840 page, 98% filled (6.6 MB; the 8 separate
  images were 5.8 MB).
- No bleeding between decals: each image starts on the 64 grid and is padded up to a
  multiple of 64 by its last row and column, so the mipmaps (2 x 2 averages) do not mix
  two decals up to level 6; the shader (`hub-decals.ts`) clamps its reads inside the
  rectangle (a texel of the mip level read, at least half a texel) and samples with
  `textureGrad`, the gradients its own image would have (from the map's derivatives,
  taken before the decals' branches): same mip level, same anisotropy, the same look
  (before/after captures identical on the ground: Jungle Volcanique, the village's
  fields).
- Limits: MAX_DECALS 32 (2 vec4 uniforms each) and MAX_DECAL_PAGES 4 (a sampler
  each), in `decal_atlas.py` and `hub-decals.ts`; `export` refuses more and
  `check_island.py` checks them (each page there, its size, each rectangle on its page
  and on the grid). Texture units: the ground's fragment shader reads its noise, the
  glow map and its index (3) and the pages (4 at most): 7 of the 16 every WebGL 2
  device has (iPhone and iPad included).
- Budgets kept as they were (the island unchanged): FIELD_DECALS 2, GARDEN_DECALS 1,
  STREET_DECALS 1 in island1_map.py.
- `export` removes the older single images (`circuit-*.png`, `fields-*.png`,
  `paths-*.png`, `streets-*.png`) and the older pages before writing.

## Runtime data (`--export`)

    .venv/bin/python tools/hub/island1_map.py --export   # -> src/assets/hub/island1/

Deterministic (SEED): rerun it to regenerate everything (preview included). Point
(i, j) of the grid is at map px (x = i * 16, y = j * 16), x east, y south.

- `island.json`: `format` 2 (the region files' layout below; absent = 1), `cell` 16, `cols` 1792, `rows` 1280, `region` 128 cells,
  `regionCols` 14 x `regionRows` 10, `heightUnit` 0.1 px; `biomes` (index = the
  points' biome byte: id, name, colour, `ground` speed factor, 1 = road), `roadColor`,
  `roadGround`, `bridgeColor`, `lavaColor`, `waterColor`, `iceColor`; `sites` (id, name,
  `kind` race / arena / village, x, y px, `h` height px); `spawn` (x, y, `direction`:
  0 = +y south, 90 = +x east, 180 = north, 270 = west: x += sin, y += cos); `roads`,
  `rivers` (polylines, int px, a point every ~64 px; the circuits' roads closed loops,
  a point every ~15 px), `roadHalves` (each road's half width px: 26, the circuits'
  wider); `propTypes`; `minimap` and
  `minimapScale` (map px per minimap px).
- `r{rx}-{ry}.bin`: the points i in [rx*128, rx*128 + 128], j in [ry*128, ry*128 + 128]
  inclusive (129 x 129: the last row / column is the next region's first; clamped at
  the island's last point), little-endian, row-major (j outer, i inner):
  `Int16[129*129]` heights (units of 0.1 px), then `Uint8[129*129]` flags, then
  `Uint8[129*129]` biomes, then `Int8[129*129]` the smooth shore (the water mask
  blurred: 0 on the waterline, > 0 in the water, < 0 on land; the engine cuts the shore
  facets there): 5 bytes a point, 83 205 bytes a region. The biome byte: an index in
  `biomes` (up to 254 biomes; 255 = none). The flags: 16 water (sea, river, lake, pond:
  falls in), 32 road, 64 bridge (drivable deck), 128 lava (falls in); bits 0-3 are FREE
  (always 0, kept for future flags). Format 1 (before, 4 bytes a point): no biome byte,
  the biome in the flags' low 4 bits (at most 15 biomes, 15 = none); the engine
  (`decodeRegion`, `island.ts`), `far_terrain.py` and `check_island.py` still read it,
  but the island is meant to be regenerated. In memory the engine keeps a 16-bit word
  per point: the biome in the low byte (`ATTR_BIOME` 0xff), the flags byte in the high
  byte (`ATTR_WATER` 0x1000...). Water + bridge (16 + 64) = a real bridge's deck
  over the water (`bridges.py`): the kart rolls on its height, never falls in; the
  chunks draw the water there (its level read from the water within 6 cells), the
  bridge itself is a prop. A bridge alone (64) is the old kind (a road's edge on the
  water), drawn as the deck's ground.
  Water points carry the water SURFACE (sea 0, lakes flat, rivers going down
  smoothly, always below their banks: the land within 4 cells of the water is shaped
  last, at least 2.5 px above its surface (1.5 px by the sea), at most 4 px more on the
  first ring and rising by 10 px per cell beyond, no pit of sea inland, no speck of water;
  on the sea's cliffs the cut first ring is smoothed: no lone column of cliff left on
  the beach, no lone notch cut into the cliff); lava points the lava's surface; bridge points
  the deck (>= 8 px above the water, linking both banks). Frozen water (the glacier's
  lake and stream) has the `snow` biome: water + snow = ice.
- `r{rx}-{ry}.props.json`: `[type, x, y, scale, rot]` (type = index in `propTypes`, x / y
  int px, scale in hundredths, rot degrees; a lamppost's rot is perpendicular to its
  road). Never on water, lava, bridges, within 40 px of a road's centerline (lampposts
  aside) nor 320 px of a site.
- `landmarks.json`: the props standing out on the horizon (`LANDMARK_TYPES`: the
  desert's giants, the lighthouses, the alien ship, the cable car, the windmills, the
  towers, the bridges...), all of the island's, `[type, x, y, scale, rot, hue, z,
  biome]` (as the props, plus the ground's height in px and the biome index); the
  engine draws them beyond the props' range (`hub-landmarks.ts`), none when missing.
- `minimap.png`: 1 px per 32 map px (896 x 640), biomes, hillshade, water, roads.
- `far.bin` (`far_terrain.py`): `Int32` cols, rows, step; `Int16` heights; `Uint8`
  flags; `Uint8` biomes (format 2), a point every 8 cells.

Adding a biome (index 15 and beyond): `BIOMES` (its colour; its place in the dict is
its index: append it, the others keep theirs), `BIOME_LABELS`, `GROUND` and its seeds /
rules in `island1_map.py` (its props: `ground_details.py` `DETAILS`...); in the engine,
optional looks by its id: `LOOKS` (`hub-ground.ts`), `GRASS_BIOMES` (`hub-grass.ts`),
`BIOME_WEATHERS` (`weather/hub-weather-catalog.ts`), `BIOME_DRIFT` / `BIOME_SPORES` /
`BIOME_STARDUST` (`weather/hub-weather.ts`). The shaders' biome slots follow `biomes` by themselves
(`setHubBiomeCount`, `hub-light.ts`: the island's biomes + 1 without weather); every
slot costs a uniform vector per array (8 arrays in the ground's fragment shader), so
keep the island under ~30 biomes for the phones.

Roads are ~3 points wide (1.75 cells from the centerline), flat across, smoothed along,
never steeper than 30 % (cut through the passes, raised to meet the sites' plateaus).

## Buildings and small plants (`place_buildings`, `GROUND_COVER`)

- Their own random numbers (SEED + 900 / 950): the trees and rocks stay where they were.
- `FOOTPRINTS` (model units, the model's front facing its +y) must match the engine's
  `SOLID_PROPS` (island.ts): the kart is stopped on the whole footprint.
- The city: lots every `CITY_LOT` px in the city biome, facing the nearest road (snapped
  to 90°), `CITY_ROAD_CLEAR` px from the roads; the village: rings around the square,
  the hamlet along the roads leaving it, `FARMS` barns with a windmill (its sails turn
  in the hub's vertex shader: `SPINNING` in `hub-props.ts`, no extra prop type).
- The ground under a building is flattened to its median height (a 3 cell ring blends
  in), before the region files are written.

