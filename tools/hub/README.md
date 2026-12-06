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

## Runtime data (`--export`)

    .venv/bin/python tools/hub/island1_map.py --export   # -> src/assets/hub/island1/

Deterministic (SEED): rerun it to regenerate everything (preview included). Point
(i, j) of the grid is at map px (x = i * 16, y = j * 16), x east, y south.

- `island.json`: `cell` 16, `cols` 1792, `rows` 1280, `region` 128 cells,
  `regionCols` 14 x `regionRows` 10, `heightUnit` 0.1 px; `biomes` (index = the biome
  id of the attributes: id, name, colour, `ground` speed factor, 1 = road), `roadColor`,
  `roadGround`, `bridgeColor`, `lavaColor`, `waterColor`, `iceColor`; `sites` (id, name,
  `kind` race / arena / village, x, y px, `h` height px); `spawn` (x, y, `direction`:
  0 = +y south, 90 = +x east, 180 = north, 270 = west: x += sin, y += cos); `roads`,
  `rivers` (polylines, int px, a point every ~64 px); `propTypes`; `minimap` and
  `minimapScale` (map px per minimap px).
- `r{rx}-{ry}.bin`: the points i in [rx*128, rx*128 + 128], j in [ry*128, ry*128 + 128]
  inclusive (129 x 129: the last row / column is the next region's first; clamped at
  the island's last point), little-endian, row-major (j outer, i inner):
  `Int16[129*129]` heights (units of 0.1 px), then `Uint8[129*129]` attributes:
  bits 0-3 biome, 16 water (sea, river, lake, pond: falls in), 32 road, 64 bridge
  (drivable deck, never water), 128 lava (falls in).
  Water points carry the water SURFACE (sea 0, lakes flat, rivers going down
  smoothly, always below their banks); lava points the lava's surface; bridge points
  the deck (>= 8 px above the water, linking both banks). Frozen water (the glacier's
  lake and stream) has the `snow` biome: water + snow = ice.
- `r{rx}-{ry}.props.json`: `[type, x, y, scale, rot]` (type = index in `propTypes`, x / y
  int px, scale in hundredths, rot degrees; a lamppost's rot is perpendicular to its
  road). Never on water, lava, bridges, within 40 px of a road's centerline (lampposts
  aside) nor 320 px of a site.
- `minimap.png`: 1 px per 32 map px (896 x 640), biomes, hillshade, water, roads.

Roads are ~3 points wide (1.75 cells from the centerline), flat across, smoothed along,
never steeper than 30 % (cut through the passes, raised to meet the sites' plateaus).

## Buildings and small plants (`place_buildings`, `GROUND_COVER`)

- Their own random numbers (SEED + 900 / 950): the trees and rocks stay where they were.
- `FOOTPRINTS` (model units, the model's front facing its +y) must match the engine's
  `SOLID_PROPS` (island.ts): the kart is stopped on the whole footprint.
- The city: lots every `CITY_LOT` px in the city biome, facing the nearest road (snapped
  to 90°), `CITY_ROAD_CLEAR` px from the roads; the village: rings around the square,
  the hamlet along the roads leaving it, `FARMS` barns with a windmill.
- The ground under a building is flattened to its median height (a 3 cell ring blends
  in), before the region files are written.

