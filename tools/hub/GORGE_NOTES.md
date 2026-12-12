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

## Left

- in the game: drive the ramp, fall into the gorge, the 9 captures (Chrome lost its
  WebGL context once: few teleports per batch, 127.0.0.1 if localhost is blocked)
- notebook photo src/assets/img/carnet/gorge-rouage.webp (640 x 360), illusions.webp
  removed
- README.md (section Île), docs/nuit/gorge-rouage/etape1-*.png (gorge.py --views)
- ng build, final commit (races.json only of src/assets/hub/island1)
