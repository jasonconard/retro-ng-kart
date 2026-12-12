# Gorge rouage — resume notes (step 1: relief and biome)

Reference: docs/nuit/gorge-rouage/releve.md, trace.png (main checkout). Branch: the
worktree's (`worktree-agent-ab044530dc94ec4db`), on top of `ile/gorge-rouage`.
Throwaway files: /private/tmp/claude-501/s/642677966186/scratchpad/gorge1/ (`base`:
the island before, `exp3`: the last export, `diff.py`: what changed off the zone,
`dev.py`: the relief alone without an export).

## Numbers (px)

- plateau 270, low level 50, massif summit 360 (364 laid), machinery terrace 120
- west wall: face between columns x = 19 264 (top, 270) and 19 280 (foot, 50),
  y 17 888..18 432 (the plan's 17 927..18 387 and a margin)
- springs' ledges 205 (65 px under the rim: the falls keep their heights, 100 / 93 /
  119 / 95, and the river its levels: 105 and 112 at the head falls' foot, 45 at the
  confluence, 22 under the stone bridge)
- future circuit's square: corner (19 008, 16 768), 1 792 px
- assets: 27 292 KB before, 27 172 KB after

## Done

- the illusions off the island (generator, engine, tests), biome `gorge`, site `gorge`
  (kind `place`), notebook page `gorge-rouage`, a save's unknown pages ignored (test)
- gorge.py: relief, plants, features (slopes, pit), check, views; plugged into
  island1_map.py, circuit_features.py, check_island.py
- full export + far_terrain + circuit_races + check_island OK; tsc, lint, tests OK
- tools/hub/README.md

## Step 2 (water and high falls): done

Throwaway files: /private/tmp/claude-501/s/642677966186/scratchpad/gorge2/ (`base`:
the island before step 2, `exp2`: the last export, `dev.py`: the gorge alone,
`diff.py`: what changed).

- waterfalls.py `lay_fall` / `plunge_gaps` (type `plungefall`, last of PROP_TYPES, a
  landmark too), check_island's `high falls`
- gorge.py water: springs' clefts, pools, TW, the mouth to the sea at (19 439,
  19 360), `waters`, `tints`, `river_sections`, the check's `water`
- engine: the `plungefall` model, 3 water tints (`setWaterTints`), tests
- falls laid: west head 98 px, east head 91, west cliff 115, east cliff 93 (its
  spring moved to y 17 540), hairpin 51; sills 16 and 13; 9 high veils
- off the gorge's box nothing changed (the rivers' 19 veils, 61 foams, 19 mists the
  same); assets 27 172 KB -> 27 180 KB
- in the game: the gorge's water is waded everywhere (pools too), the only deep
  water is the sea (a kart is put back on the beach)

For the next steps: the beds are 4 points wide (68 px) and waded, the stone bridge's
place (19 546, 18 327) is plain river; the hairpin's fall is 2 veils at (20 216,
17 664); a gamepad plugged into the machine drives the hub's menus during the
browser checks (`navigator.getGamepads = () => []` before opening the hub).

## Left (after step 1)


Step 1 is finished (in the game: the ramp driven up in 16 s, a fall from the plateau
onto the low terrace lands and drives out by the mouth, the wall not climbed).

For the next steps:

- step 2 (water): the beds are dry channels (gorge.py RW, RE_UP, TE, RE_LOW); the
  west arm's bed stops at the zone's south edge, ~250 px short of the sea (the beach
  and the desert there were left alone); the springs' ledges are at 205, not at the
  rim (fill them to have falls of the full height)
- steps 3 and 4: the gorge's rims move by up to ~40 px round the plan's lines (the
  walls' unevenness), but never under the plan's abutments (ABUTMENT); the access
  road ends 130 px from the wall's foot, the ramp and the road are provisional
- step 5: the wall's top and foot are level over 2 columns either side only as far
  as the access road's shoulder allows (the road's end at 19 400, 18 432)
