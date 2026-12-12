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

## Step 3 (curved decks): done

Branch: the worktree's (`worktree-agent-a2754c0c9b7ed2c40`), on top of
`ile/gorge-rouage`. Throwaway files: /private/tmp/claude-501/s/642677966186/scratchpad/gorge3/
(`base`: the island before step 3, `dev.py`: the decks laid on an exported island and
written into its island.json without an export (`--write`: 2 s instead of 10 min, to
tune a deck), `diff.py`: what changed since `base`).

Done:

- tools/hub/decks.py: DECKS (control line with a radius at each corner, eased profile,
  "ground" ends, bank, style, open stretches), lay_decks (points every 16 px, rails,
  piers: each foot on its own ground, moved off the deep water), deck_faults,
  way_marks (the staked provisional way), views (etape3-dessus.png,
  etape3-profil.png); plugged into island1_map.py (after lay_platforms, SEED + 3100)
  and check_island.py (`decks`)
- engine: island.json's `decks` read by PlatformSet (hub-platforms.ts: spans of 8
  segments, mitred quads, Catmull-Rom heights, rails as rims, `pier` walls under the
  deck), TunnelTerrain (piers, `perchedAt`: no pit under a deck), hub-decks.ts (one
  merged mesh a deck, `trestle` and `stone`, a twin in the far pass), hub.service.ts,
  Island.floorAt (no grass under a low deck)
- tests: hub-decks.spec.ts (14); full export + far_terrain + circuit_races +
  check_island OK; off the decks nothing changed (island.json's `decks`, 8 props
  removed under the lacets, 13 stakes added; races.json the same)

Numbers (px):

- `gorge-lacets` (trestle): 1 781 long, 271.0 -> 50.2, 13.5 % at most, bends of 124
  and 130, hairpin 113 (inner edge 61), bank 4 to 5 %, 16 bents up to 143 high, open
  stretches (no rail, inner side) at 482..578 and 1 144..1 240 along it (x ~20 415:
  the future shortcut's ends); head (20 675, 17 150), foot (20 692, 18 094)
- `gorge-viaduc-ne` (stone): 410 long at y 16 960 (the plan: 16 983), x 20 190 to
  20 600, 271 -> 267, 2 piers 160 high
- 5 480 triangles (4 940 + 540), 2 draw calls, 449 KB of GPU buffers, island.json + 5.4 KB
- the staked way: (18 900, 17 380) -> (19 000, 16 860) -> (19 500, 16 650) ->
  (20 175, 16 960), then (20 615, 16 960) -> (20 675, 17 140)

In the game (150cc unless told): the lacets down at 50, 150 and 200cc (27 s, 20 s,
15 s braking in the bends) and up at 50, 150 and 200cc (32 s, 23 s, 15 s), no fall,
never stopped; flat out at 200cc the kart rubs the hairpin's outer rail (it holds);
a fall through the open stretch of the first lacet (100 px down onto the gorge's
floor, driven on); under the first lacet between two bents (no wall), into a bent
(stopped); the stone viaduct crossed.

For the next steps:

- step 4 (the track): the decks carry no road decal nor racing line; a deck's ends
  are level with the ground as it is (the track's ribbon must come to them at that
  height: 271.0 at the lacets' head, 50.2 at their foot); the lacets' grade is 13.5 %
  (the plan's 10 % was for a wall of 160 px): to soften it the line must be longer
  (the hairpin is already against the machinery's terrace); the north-east viaduct
  is in stone to show the style: `"style": "trestle"` puts it on trestles as on the
  plan (its 2 piers then lean: check the feet); the plan's stone bridge and the
  north-west viaduct are two more entries of DECKS; the stakes and the ramp are
  provisional (WAYS)
- step 6 (the shortcut): the planks are decks too (half 20, no rails); the lacets'
  open stretches are where they leave and land
- step 7 (the race): the AI karts and the objects read the same TunnelTerrain
  (`attend`, `at`); circuit_races.py knows nothing of the decks yet (racing line,
  checkpoints, `passages`, the minimap); a kart fallen from a deck onto dry ground
  is not put back by the hub (a race must: its own rule)
- the far twin is drawn only beyond the near pass (3 008 px on a PC): the coarse far
  relief has no gorge fine enough to show the lacets' foot from afar

## Step 4 (the track, driven in a stroll): done

Branch: the worktree's (`worktree-agent-a2754c0c9b7ed2c40`), on top of
`ile/gorge-rouage` (step 3 merged). Throwaway files:
/private/tmp/claude-501/s/642677966186/scratchpad/gorge4/ (`base`: the island before
step 4; `dev.py`: the bed, the tunnel's flags and the decks tried on `base` without an
export, `--decal` draws the decal, `--views` the views; `paste.py`: the decal drawn
again into the exported atlas, a preview; `diff.py`: what changed since `base`).
NEVER edit tools/hub/*.py while an export runs (it imports island1_map.py again at its
end, place_names.py: the export fails on a module changed meanwhile).

Done:

- tools/hub/gorge_track.py: PIECES (the track on the ground between the decks and the
  tunnel; options `start`, `end`, `flat`, `half`), SPUR (the access road's end joined
  to the track), lay_bed (profile, bed, road flag; the bed 26 px under a deck's
  abutment), ribbon (island.json's roads, stopped 26 px before a portal), lay_tunnel
  (open, FLOOR 270, portals at x 19 762 and 20 014 on y 17 001: the massif spans the
  columns 19 776..20 000, a portal further in leaves a fin of rock, a height spike;
  the nose before the east one cut), low_walls (parapets), decal (setts of 12 px,
  kerbs, start line at x 20 119, a race's grid of 8), check, views; plugged into
  island1_map.py (lay_gorge_track after the gorge's late roads; lay_gorge_tunnel after
  Valhalla's passages; the decal with the circuits') and check_island.py (`gorge track`)
- gorge.py: its massif's check on the tunnel as laid (TUNNEL_LAID)
- decks.py: `gorge-pont` (stone, x 19 430..19 680 at y 18 327, span 60), `gorge-viaduc-no`
  (style `iron`, x 19 440..19 680 at y 17 001), option `span`, WAYS cut down to the
  ramp's top -> the cornice (3 stakes)
- engine: deck style `iron` (hub-decks.ts), tunnel variants 8 (setts) and 16 (the gear
  round the mouth) in hub-props.ts; tests (hub-decks.spec.ts, hub-props.spec.ts)
- full export + far_terrain + circuit_races + check_island OK (spikes 0, road_kinks 0,
  decks 0 wrong, gorge track joints 0.2 px); tsc, lint, 782 tests, build

Numbers (px): the lap 6 061 without the wall (341 between its foot (19 292, 18 327)
and its top (19 256, 17 987)): high-west 1 310, viaduc-no 240, high-mid-west 82,
tunnel 252, high-mid-east 184, viaduc-ne 410, high-east 233, lacets 1 781, low-east
1 180, pont 250, low-west 138. Levels: 270.0 at the wall's top, 270.5 at the
north-west viaduct, 270.0 in the tunnel, 270.0..270.5 before the lacets, 50.0..50.2
on the low terrace. Decks: 6 514 triangles for the four (lacets 4 940, viaduc-ne 540,
pont 340, viaduc-no 694), a draw call each. The decal: 1 792 texels a side (the third
atlas page grows from 1 792 x 1 024 to 3 840 x 1 536; +0.4 MB of PNG); DECAL_TEXELS
1 344 with a size of 1 792 px works too (blurrier setts, a third less texture).

In the game at 150cc (keys held by a script): the grid -> the stone bridge -> the
wall's foot in 12 s; the wall's top -> the cornice -> the north-west viaduct -> the
tunnel -> the north-east viaduct -> the lacets -> the great bend -> the grid in 51 s;
never stopped, no fall.

The way round until step 5: from the wall's foot back over the bridge or by the
spur (19 386, 18 372) to the access road, out by the gorge's mouth, the ramp on the
plateau's west flank up to (18 900, 17 380), 3 stakes east to the cornice at
(19 132, 17 380).

For the next steps:

- step 5 (the wall): the track's ends are WALL_FOOT and WALL_TOP (a straight stub of
  138 px at the foot heading west, the first 24 px at the top heading west before the
  bend north); the wall's face is x 19 264..19 280; the low wall inside the top bend
  starts 24 px from the rim; the gorge's check still wants the wall's top and foot
  even (0.5 px) over 2 columns either side
- step 6: the paddock's place south of the grid's straight is free (the low terrace
  down to y 18 700); the machinery's terrace untouched; the lacets' open stretches
  wait for the shortcut
- step 7 (the race): no circuit declared, no arch, circuit_races.py untouched; the
  lap's line is gorge_track.lap(info, h, cell) (pieces, decks, tunnel in order); the
  tunnel is `open` (AI karts on its floor), its lane 60 px wide; the decks are read
  through TunnelTerrain as before; the grid is painted as a race lays it (pole on the
  left, rows of 20 px) but nothing starts there yet

## Fixes after the player's try of step 4 (engine only: no export needed)

- The camera going UP a deck (the lacets from their foot: it dived at the planks):
  hub.service.ts read the ground 46 px ahead of the kart (its pitch) and under the
  camera in one go at the kart's height; a deck climbing more than PLATFORM_STEP
  (6 px) over that distance was no ground of the kart's there, the island 100 px
  under it was. Now `TunnelTerrain.heightToward`: read in steps of 8 px, each at the
  height of the one before (as the kart climbs). Going down was right (the deck ahead
  is lower: always found).
- The bents' invisible walls: a pier stopped the kart along its whole line from foot
  to foot. Now `DECK_PIER` (hub-platforms.ts), shared by the drawing (hub-decks.ts)
  and the obstacle (`PlatformSet.pier`): a trestle's or an iron bent's two legs are
  two posts (6 px round each foot), its lowest girt and braces 18 px over its higher
  foot (the kart drives between the legs); a stone pier's shaft is a wall as wide and
  as thick as drawn (16 px, 4 px past each foot). hub-decks.spec.ts compares the
  obstacle's footprint to the drawing's at a kart's height.
- In the game at 150cc: the lacets climbed in 22 s, the camera 7 px over the kart
  and its pitch 5.6 to 6.6 all the way (the first ramp, the hairpin, the last ramp);
  under the first lacet between the legs of three bents without stopping; stopped
  against a leg where it is drawn; through the iron viaduct's bent.
