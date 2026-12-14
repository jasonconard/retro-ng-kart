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

## Step 5 (the vertical wall and the AI karts on it)

Branch: the worktree's (`worktree-agent-a1e0a4dc75c4fcafd`), on top of
`ile/gorge-rouage`. Throwaway files: /private/tmp/claude-501/s/642677966186/scratchpad/gorge5/
(`exp5`: an export; `patch_*.py`, `split.py`: how the engine was patched and part A's
commit cut from part B's).

The choice: NO hidden corridor. The wall's sheet lies unfolded where it stands, UNDER
the plateau, from the fold's edge at the wall's foot (x 19 296) straight west at the
terrace's height (50 px); only a kart whose ground is at that height is on it
(`fold.under`, FOLD_UNDER_LEVEL 24 px: the karts of the plateau are 220 px higher, as
two tunnels crossing). Why: the plateau behind the wall is driven (the cornice), a
corridor far away would take the chunks, the weather, the maps and the wildlife with
the kart; here the kart on the wall is at most 206 px west of where it is seen, north
to south nothing moves. No seam at the foot (the terrace runs into the sheet: any kart
on the track climbs, the whole width), ONE seam at the top (+206.3 px east, h 50 ->
270), both ways in a stroll, up only in a race.

Numbers (px): edge x 19 296, sheet y 17 915..18 399 (484) x 310.3 (BEFORE 40, pipe
r 16 = 25.1, straight 188, bend 25.1, AFTER 32); lane 104 wide (the track's), 537 long,
in at y 18 327, out at y 17 987, two bends of 80 degrees, radius 102.7 (inner edge
50.7), a straight of 172 between them climbing at 10 degrees; the lap 6 530 with the
wall (493 of it on the wall from WALL_FOOT). The line goes on 24 px along `high-west`
(WALL_STUB: the lane's flat end lies over the track's first straight px).

Done, part A (commit "feat(hub): le mur ouest de la gorge roulable en balade"):

- tools/hub/gorge_wall.py: `fold` (features.json, the gorge's group's `antiGravity`:
  `under`, `lane` {half, points [t, d]}), `clear` (props under the sheet's foot),
  `texture` (src/assets/img/maps/gorge-wall.png, 968 x 621, 48 colours, 36 KB, alpha
  off the lane on the flat ends), `line` (the lap's line and the seam), `check`,
  `views` (etape5-face.png, etape5-dessus.png), `--write` (the fold into an exported
  features.json without an export), `--test`
- gorge_track.py: `lap(…, wall)`, `seam`, `check(…, groups, props)` (the whole lap,
  the seam counted), WALL_STUB, the low wall at the top from 52 px (was 24: a kart out
  along the lane's north border hit its end); island1_map.py, circuit_features.py,
  check_island.py plugged
- engine: antigravity.ts (`under`, `lane`, `pose(…, level)`), antigravity-rig.ts,
  antigravity-view.ts (alpha test, neon along the lane's borders), hub-climb.ts
  (levels, borders, the top's seam, `guide`), hub-antigravity.ts (`settle`'s rail:
  a kart stopped by a border is turned along the lane, `onWall`), hub-tunnels.ts
  (overlay by level), hub.service.ts (seam with a height, lights and trample off)
- tests: hub-gorge-wall.spec.ts (13)

Done, part B (commit "feat(race): …"):

- racing-line.ts `seams`, `seenFrom` (ai-driver.ts, speed-plan.ts, respawn.ts read
  the line through it), hub-race-data.ts (`seams`, `sheets`, `mapLine`, `sheetLevel`),
  hub-race.ts (`host.seam`, `resetHeight(racer, level)`), hub.service.ts (`raceSeam`
  up only, `raceSeen`, the sheet a road, objects stopped by the lane's borders),
  antigravity-place.ts / powers.ts (surfaces by level), hub-minimap.component.ts
- tools/hub/gorge_bench.py -> src/app/engine/hub/race/testing/gorge-bench.json (the
  lap as a race's entry: 1 088 points, 13 checkpoints, one on the wall, one past its
  top; NOT in races.json)
- tests: race/gorge-bench.spec.ts (6: 7 AI karts bridge -> wall -> cornice, the whole
  lap, a respawn on the sheet), powers.spec.ts (a slick on the wall)

Left for step 7 (the race): declare it (circuit_races.py, arch, dome, music); a racing
line better than the centre line (gorge_bench.py's); item boxes (Powers.addBox asks the
surface without a level: a box on the cornice over the sheet would be drawn on the
wall); the magnet carries a kart to a wall's point through the plateau's air (drawn at
the map's place, then put on the sheet); the provisional ramp, road and stakes to
remove.

Added after the first trials in the game: the lane's chevrons are bright too (neon
strips over the image's: lit at night); the bench's entry has `heights` (the line's
ground's height at each point: `lineLevel`, a kart put back on a deck is put on the
deck, it was put on the island under it and wedged there) and a clearance of 14 px by
the lacets' two openings (the AI karts fell through them); a deck counts as road in a
race (HubService's race host `isRoad`: every kart was carried back « off the road »
after 3.5 s on the north-east viaduct and the lacets).

Cost: the sheet ~4 150 triangles, its neon borders and chevrons ~830, 3 draw calls
(sheet, sides, neon), no shader, no prop type; gorge-wall.png 36 KB; features.json
+2.6 KB; the bench's fixture 31 KB (tests only, not served).

In the game (keys held by a script; port 4317, Chrome):

- the grid -> the stone bridge -> the wall -> the cornice: 50cc 23.5 s, 150cc 17.1 s,
  200cc flat out 14.5 s (2 touches of a border, turned along by it, never stopped),
  200cc braking 13.5 s (no touch); one seam each (19 027 -> 19 232, h 50 -> 270)
- 200cc flat out WITHOUT steering from the bridge: the borders alone take the kart up
  to the plateau (3 starts, y 18 290 / 18 327 / 18 365)
- down the wall at 150cc from the cornice: 9.2 s to the bridge; a U-turn in the
  middle of the S and back down: 6.5 s; stopped 2.5 s in the foot's pipe, in the
  middle of the S and in the top's bend: 0.00 px moved each time, driven on after
- the WHOLE lap at 150cc: 66.9 s, no border touched, no fall, one seam
- the bench's race (7 AI karts, 150cc, started by script: `H.races.push(course)`,
  `H.startRace('gorge-bench', …)`): bridge -> wall -> cornice, 7 on the wall at once,
  none carried back; the whole lap: 68.6 to 78.1 s, none carried back
- captures: docs/nuit/gorge-rouage/etape5-jeu-*.jpg (main checkout)

Places to start from (x, y, rotation): the track before the wall (19 380, 18 327,
270); the grid (20 125, 18 327, 270); the low terrace, the wall seen whole (19 760,
18 300, 285); beside the lane's foot, to watch karts climb (19 322, 18 283, 262); the
plateau before the lane's flat end, drive on east to go down (19 200, 17 987, 90); the
cornice north of the wall's top (19 132, 17 800, 0).

Known faults: a kart's sprite on the wall seen from the terrace right in front is
small and foreshortened (it stands out of the wall, toward the viewer); the first
capture taken ON the stone bridge showed the deck's grey side filling the view (step
8's « face traversable des ponts »); at 200cc a clumsy line touches the borders in the
two bends (inner radius 51 px: brake, as in the lacets' hairpin); going down, only
driving forward onto the flat end takes the kart into the wall (not backing onto it);
a kart leaving a race started while on the wall comes back on the plateau over the
sheet (HubReturn has no height).

## Step 6 (a fix, the shortcut, the machinery, the stands)

Branch: the worktree's (`worktree-agent-a996f39a47a40d2e6`), on top of
`ile/gorge-rouage` (427e2ec). Throwaway files:
/private/tmp/claude-501/s/642677966186/scratchpad/gorge6/ (`base`: the island before;
`grid.py x0 x1 y0 y1 [step]`: the relief's heights printed, `~` water, `=` road).

The fix (commit "fix(hub): …"): gorge_track.py WALLS, the low wall at the wall's top
from 112 px (was 52), WALL_EXIT and its check. In the game: out of the wall without
steering from y 18 290 / 18 327 / 18 365, at 150cc and 200cc: over the plateau at
y 17 936, 0 tick stopped.

The shortcut (decks.py `gorge-raccourci`, GRADES, `rim`, the profile's `"deck"`):

- (20 392, 17 526.6) -> (20 392, 17 673.9), 147 px, half 20, no rail, 210.2 -> 126.0,
  57 % on average, 63 % at most; one bent at (20 392, 17 600), legs at x 20 374 and
  20 410; the wheel at (20 392, 17 553), scale ~95 %
- why so steep: the lacets' edges are 143 px apart and 84 px one over the other
  where they are open (x 20 361..20 463); 23 % would take ~390 px of planks, as long
  as the hairpin; moving both ends west lowers the drop by 0.27 px a px and the gain
  as fast; a dogleg makes a kart in the air miss the planks. A straight chute keeps
  the gain and catches a kart at any speed
- measured in the game (keys held by a script, from x 20 463 on the upper lacet to
  x 20 473 on the lower one): 100cc 8.45 s by the hairpin, 4.70 s by the planks;
  150cc 7.33 s by the hairpin, 4.11 to 4.37 s by the planks braking on their lower
  third, 5.3 s flat out (the far rail hit), 6.4 s when the entry is missed (the
  lacet's rail's end hit first). Up the planks: 4.6 s at 100cc, 4.0 s at 150cc
- the entry: the kart turns in ~70 px at 100cc, ~80 at 150cc; from the lacet's
  north side (y ~17 445), start turning at x ~20 462 (100cc) or ~20 496 (150cc)
- a fall: at 150cc a kart leaving the planks' side half way still lands on the
  lower lacet; at 50cc, off the east side: the tributary's terrace (110 px) in 3 s,
  off its cliff onto the low terrace in 6.4 s, on the start straight at (20 545,
  18 281) in 17.7 s, never stopped; off the west side at 100cc: the same terrace
  and cliff (my script then drove it into a trestle's leg at (20 334, 17 669))

The machinery (gorge_works.py; hub-props.ts gorgeWorksParts, gorgePropParts,
worksMaterial; island.ts SOLID_VARIANTS): 10 big pieces and 33 small ones, see
tools/hub/README.md. Model: 1 735 + 778 triangles; near the terrace about 3 200 +
4 000 triangles shown (17 350 + 25 700 through the vertex shader, the hidden variants
folded), 2 draw calls; the shortcut's deck ~130 triangles, 1 call.

Traps met:

- a prop's turn: 0 its front to the NORTH, 90 to the west (not the kart's rotation)
- raw `npx prettier --write` reformats the whole file against the linter's own
  options: `npx ng lint --fix` only
- the browser's tab pauses the hub when it loses the focus: the driving scripts
  call the page's `resume()` (`ng.getComponent(…)`), and `H.teleport` puts the kart
  on the island's ground, off the water: onto a deck, set `player.x`, `y`,
  `terrain.attend(h)`, `racerService.resetHeight(player)`
- a solid has no height: nothing solid wider than a deck under it, or a kart
  leaving the deck stops in the air
- features.json's `slopes` stopped a kart climbing a deck steeper than 50 % over a
  cliff (fixed: `perched`)

For step 7 (the race):

- a fall from the shortcut costs nothing in a stroll (the low terrace leads to the
  start straight): the race must make it cost (the kart carried back off the road
  after 3.5 s does; a checkpoint across the lower lacet east of x 20 480 and one on
  the great bend keep a fallen kart from cutting to the straight)
- the racing line may take the planks or not: the AI karts keep 14 px off the
  lacets' two openings today (gorge_bench.py) and never take them; a line through
  them needs the entry above and a brake before the lower lacet's far rail
- item boxes: none on the planks (40 px)
- the stands' crowd and the paddock are props: the arch, the dome and the grid's
  karts come with the race

For step 8 (finishing): the lanterns glow but light no ground (no entry in
glow.png); the big wheels are not landmarks (they appear with the props, ~1 000 px);
the propellers' and the wheels' solids are their feet only; the pipes' risers end in
the rock at their own height (30 units), whatever the cliff's; the wheel under the
planks is seen edge on from the lacets; the west arm's wheel is far from any road.

## Step 7 (the race « Cité rouage »): done

Branch: the worktree's (`worktree-agent-a050a0acfb1a930ae`), on top of
`ile/gorge-rouage` (436f77e). Throwaway files:
/private/tmp/claude-501/s/642677966186/scratchpad/g7/ (`abut.py`: the gorge's slopes
of an exported features.json with the decks' abutments cleared, no export).

The choices:

- NO map apart: the race is made from the island as exported (gorge_race.py
  `race_data`), added to races.json by circuit_races.py; its id `gear-city`, its site
  the last of island.json's sites (`unsigned`: the signposts' arrows' names follow
  SITES, then SIGN_PLACES: a site more among them shifted Skjaldvik's), its arch over
  the start line (20 119, 18 327). hub-page.component.ts: a race of the island alone
  is playable when races.json has it (3 laps, the menus' circuit left alone).
- The racing line: K1999 within the track less 26 px, but never outside the axis in
  a bend, 10 px inside it on a deck's bend, on the railed side by the lacets'
  openings, on the axis through the wall's seam. The AI karts brake for 0.62 of the
  line's bend (speed-plan.ts BEND_DRIVEN: they are meant to cut inside the line): on
  a full K1999 line (out to the outer edge at a bend's exit) they ran wide, hit the
  west hairpin's outer rail at 200cc, backed off it and drove out through the lower
  opening.
- Levels, in the common engine, all opt-in (nothing changes for a race without):
  `Checkpoint.h` (models/checkpoint.ts `onLevel`, 40 px: RacerService
  manageCheckpoints, missed-checkpoint.ts wrongGate), `RacingLine.heights`
  (ai-driver.ts findLineIndex and MissedCheckpoints' own search keep to the points
  of the kart's level), Powers' `spots[].level`.
- The shortcut: ONE checkpoint line across the hairpin and the planks (y 17 560, x
  20 080..20 416). A kart off the planks' side in the air still validates it if it
  crosses that line over the planks' 40 px; it is then put back on the hairpin.
- A fall: `falls: "checkpoint"`, HubRace `backPoint`: a kart put back from a ground
  more than FALL_DROP (12 px) off the line's there, or onto the wall's sheet, goes to
  the last checkpoint validated; else the nearest point (the plateau's grass). No
  rule apart from missed-checkpoint.ts's respawn (`MissedCheckpoints.respawn`).
- No AI kart takes the shortcut (one racing line; the planks are 40 px wide at 57 %).
- The provisional ramp, its road and its stakes are gone (gorge.py `RAMP = []`,
  island1_map.py LATE_ROADS 3, decks.py `WAYS = []`): the wall is driven both ways in
  a stroll (10.7 s up, 10.6 s down, forward key only), the lacets too.

Traps met:

- features.json's `slopes` stop a kart « climbing » onto the island's ground where it
  comes up over a deck's roadway (the abutments: the ground 0.7 px over the
  north-west viaduct's east end, a cliff's edge beside it): `clear_abutments`.
- A row of item boxes 150 to 400 px before a bend sends the AI karts' boosts into it.
- A parapet along a straight traps a kart that ran wide before it on its wrong side:
  it must start at the bend.
- `low_walls` took a negative start as 0 (walls stacked at the piece's start).
- The race's `start` is the grid's front (GRID_FIRST px behind the start line), as
  every race's (gridPlaces); the line's first point half a step past the start line
  (a point ON a checkpoint's line is driven through by no step).
- Driving by script: `H.tick(now)` called in a loop with `performance.now` moved on
  16.67 ms a call runs the real race 100 times faster (the page's own loop goes on
  after); `H.controls.getAction = () => actions` drives the player (MoveAction: 1
  forward, 3 left, 4 right, 5 straight, 0 lift, 8 both pedals).

In the game (Chrome, port 4312, final export; the hub's own physics stepped by
script, 60 ticks a second of race, see above):

- 7 AI karts, 3 laps, the player left on the grid (the AI karts far ahead ease off
  5 %): without objects none carried back at 50, 100, 150 and 200cc (84 laps; laps
  92..107 s, 77..88 s, 66..78 s, 42..49 s; no wall touched but one kart in the
  tunnel or the west hairpin at 200cc in some runs); with objects about one kart
  carried back every 20 to 40 laps (poisoned karts wander off the plateau's open
  bends, a knock).
- The player's kart on the racing line, keys by script: a lap in 50.3 s at 150cc,
  the 15 checkpoints validated, no touch; a race of 3 laps launched from the arch
  (« Jouer »), finished first, the results, « Retour à l'île »: back at the arch.
- The planks: the hairpin's checkpoint validated on them (h 193..204), then the
  lower lacet's: no kart carried back.
- Falls at 150cc: off the upper lacet's opening beside the planks: 3.5 s on the
  terrace, the magnet, back on the lacets' first bend: ~10.5 s lost; off the planks
  past their checkpoint or through the lower opening: back on the hairpin; off the
  cornice into the west arm: carried over the plateau back to the cornice's
  checkpoint.
- Captures: docs/nuit/gorge-rouage/etape7-*.jpg (main checkout).

For step 8 (finishing), met on the way:

- an AI kart on the wall seen from its foot is a speck (small, foreshortened);
- from the stone bridge the deck's grey side fills the view;
- a kart carried by the magnet FROM the wall's sheet is drawn at the map's place,
  under the plateau (the target is never on the sheet any more);
- a poisoned AI kart has no wall to keep it on the plateau's bends (the top of the
  wall, the cornice): it is carried back, as on any open ground;
- the race's arch (hub-markers.ts) stands 16 px before the grid's pole: fine in a
  race, its pink column is in the view on the grid;
- HubReturn has no height (a race left while on the wall: step 5's note);
- the item boxes on the lacets' last ramp (13 % grade) are sprites: fine; a cube on
  the wall never happens (no row there).

## Step 8 (finishing): done

Branch: the worktree's (`worktree-agent-a3db76f8c77e0e911`), on top of
`ile/gorge-rouage` (b21f77a). Throwaway files:
/private/tmp/claude-501/s/642677966186/scratchpad/g8/ (`grid.py`: the relief's
heights printed; `inject.py`: the stone decks' `ground`, the decal's `crisp` and the
sections' soot bit written into an exported island, to look at the engine before an
export; `shots.py`: the captures copied to docs/nuit/gorge-rouage/etape8-*.jpg).

Done (the task's 14 points):

1. Stone decks, what is seen is what stops (hub-decks.ts `stone`): no face across the
   roadway at a deck's two ends (it went up to the parapets' top all across: the
   grey wall driven through); with the ground under its two edges (decks.py
   `_edges_ground`, island.json's `ground`, stone decks only) its side comes down to
   the ground where a kart cannot pass (under PLATFORM_HEADROOM 14 px) and its soffit
   stays 20 px over the ground where it can (the stone bridge: a flat lintel over the
   river, no haunch drawn through the kart's way; the high viaduct keeps its
   arches).
2. Headlights (hub-light.ts `hubHeadlight`): nothing on a ceiling (a facet over the
   lamps whose normal, facing the eye, looks down). COMMON to the island: Valhalla's
   and the pass's tunnels' vaults are no longer lit by the lamps either (their floor
   and walls are, as before).
3. AI karts on the wall (hub-antigravity.ts `seenOnWall`, hub.service.ts renderRace):
   seen by a camera that is not on the wall, a kart's plane is laid against the wall,
   its picture's up the kart's way, turned toward the eye round that way (1.1 rad at
   most), its back view: true size, nose up the lane. Bordered lanes only (the
   gorge's wall: `climbs.guide`), Toit Néon's façade and Circuit Tina's sections as
   before. A kart is 7.5 px wide on a lane of 104: small from the terrace, as any kart
   300 px away, but no longer edge on.
4. The magnet from the wall (`drawnPlace`, HubRaceHost `drawn`, hub-race.ts
   startCarry): the carry starts where the kart is drawn (the wall's face, 8 px out
   of it), not from the sheet under the plateau.
5. LEFT: a kart leaving the planks in the air past their line still validates it.
   A rule « not while airborne » would refuse the karts that fly over the chute's
   head (every kart from 100cc on) and carry them back as having missed it; the
   planks' own share of the line cannot be told from the hairpin's without a second
   line per checkpoint. No gain today (the kart is put back on the hairpin).
6. gorge_race.py: the line held to the tunnel's own room (4 px) from 72 px before
   its mouth to 72 px past it (TUBE_NEAR), DECK_INSIDE 12 (was 10). In the game, 5
   races of 3 laps at 200cc without objects: no touch at the west hairpin nor in the
   tunnel (3 ticks against the wall's lane's top border in 2 of them); before: none
   in 3 races either (the fault is rare: not measured as better, measured as not
   worse); 50, 100, 150cc: 3 laps each, none carried back, no touch.
7. The tight bend before the lacets (radius 74, the track unchanged): three chevron
   boards outside it (`gorgeprop` variant 64, gorge_works.py SMALL), read from the
   viaduct. The camera at the wall's foot: NOT reproduced (150cc, forward key only,
   a capture every 0.5 s through the pipe and up the S: the kart in view all the
   way); left as it is.
8. Tunnel: a lining of sooty brick, dark kerbs, a brass rib (`tunnelsection` bit 16,
   gorge_track.py SOOT), its setts in the shade: dark at noon, its lanterns the only
   light. No shadow in the hub: a tube is as dark as it is painted.
9. Setts: the decal is `crisp` (hub-decals.ts: a `smooth` decal whose mix is kept to
   its texels' edges up close, a quarter of a texel at least, two screen px at
   most; one clamp more in the shader). A kart is 5 px wide and the decal a texel a
   px: sharper joints, not finer ones. Weight: the gorge's decal is 1 792 x 1 792
   texels in page 0 (4 096 x 3 840, 5.0 MB of PNG; ~17 MB of GPU memory for its
   share with the mipmaps, ~84 MB for the page). It does NOT follow hub-profile.ts
   (no profile reads the decals' size: the three pages are loaded whole on every
   device). Left: a page halved on the mobile profiles.
10. Stone decks' dress, no prop type: a brass string course, a keystone at each
    arch's crown, a brass collar and a medallion at each pier, amber lanterns on the
    parapets (glowing vertices: lit at night), every 6 segments or so.
11. Lanterns light the ground: gorge_works.py `light` (the terrace's, the paddock's
    and the stands' lanterns, the stone decks' parapets': decks.py `lantern_spots`),
    one more box in the glow map (22 lights: check_island.py GLOW_LIGHTS).
12. `gorgeworks` among LANDMARK_TYPES (its wheels, propellers, tower and gear block:
    LANDMARK_VARIANTS 1 | 2 | 4 | 8, not its stands): drawn beyond the props' range
    (1 700 px on a phone, 2 600 on a PC) in their own model (1 735 triangles, no
    poorer one needed). HONEST: from outside the canyon they are hidden by the
    plateau (270 px, the tower's top at ~280); the gain is from the beach and the
    rims on the small profiles.
13. Water: gorge.py `trim_lips`: a lone point of a ledge's stream at its edge, off
    the fall's line (standing out past the lip: the west cliff's turquoise band; set
    back behind it: the east cliff's), is the ledge's dry rock again (3 points).
    Deep pools: LEFT. A pool under a great fall would be deep water under the
    north-west viaduct, the north-east one or the lacets' hairpin, where a kart
    fallen from the track lands and drives back: every one is on a way back.
14. Met on the way: the grass through the north-east viaduct's slabs at its west
    abutment (the plateau 0.7 px over the roadway on its north side): the slabs' edge
    lifted over it (hub-decks.ts SLAB_LIFT, 1.5 px at most). The east cliff's fall's
    band (13).

Cost: no prop type, no draw call near the track but the lanterns' glow (none: the
glow map is one texture); stone decks +828 triangles (viaduc-ne 540 -> 1 000, pont
340 -> 708, counted in the game); a few dozen triangles more in the models of
`tunnelsection` (its lining) and `gorgeprop` (the board; not counted); island.json
+0.7 KB, glow.png +5.9 KB (646 x 646, as before), landmarks.json +0.3 KB; one draw
call in the far pass while a `gorgeworks` landmark is in view beyond the props.

Checked in the game (Chrome, port 4313, the last export): 1, 2 (under the stone
bridge, on its deck, under the lacets, under the planks, at night), 3 and 4 (a race
at 150cc watched from (19 400, 18 290); the carry forced by script on three karts up
the wall), 7 (chevrons), 8 (noon and night), 9, 10, 11 (night), 13, 14: looked at,
captures docs/nuit/gorge-rouage/etape8-*.jpg (main checkout). By script (the hub's
own physics stepped 60 ticks a second of race): 6 and the races at the four
cylinder classes; a race of 3 laps at 150cc with objects launched from the grid,
the player driven along the racing line by script: first in 2:33.78 (laps 53.1,
50.4, 50.3 s), the results, « Retour à l'île »: back at the arch. By tests: the
decks' ends, sides and lanterns, `seenOnWall`, `drawnPlace`, the carry from where
the kart is drawn, the crisp decal's shader, the chevron board. 12: the landmarks
placed (6 of them 3 000 px east), not seen (behind the plateau).

Traps met:

- the export's glow map is made before the decks and the works are laid: a light
  from them must come from their constants (and island1_map.py runs that line
  twice: `gorge_lit`);
- a water point lowered to the pool beside a ledge is a height spike for
  check_island.py (the median of its 3 x 3): dry it instead;
- the dev server's page keeps glow.png and the regions from the browser's cache
  after an export: fetch them with `cache: "reload"` before reloading;
- Difficulty is not the cylinder class: cc50 180, cc100 150, cc150 130, cc200 80.


## Décor enrichi (machinery on the cliffs, pipes, steam): done

`tools/hub/gorge_machines.py`, laid by island1_map.py after the works
(`lay_gorge_machines`, SEED + 3700), checked by check_island.py (`gorge machines`);
`python tools/hub/gorge_machines.py DIR [--write]` re-lays them on an exported copy
in 2 s. Nothing on the race: races.json and gorge-bench.json are unchanged by the
export; no new piece on the track, the decks, the wall's sheet or in the water.

Pieces (74): 17 `gorgeworks`, 27 `gorgeprop`, 30 `gorgesteam`.

- **Great gears on the cliffs** (`gorgeworks` CLIFF 64 + PINION 128 / IDLER 256,
  FRAME 512 for a free-standing frame): a big toothed wheel half set in the rock,
  with its meshing pinion and idler (same pitch, pitch circles touching, opposite
  turns, whole turns in TIME_WRAP), bearing blocks.
  8 of them: west cliff (19 352, 17 740) and wall corner (19 300, 18 462), east
  cliff (20 775, 17 360 / 17 900 / 18 235), the massif (19 870, 17 845), the tunnel
  (19 770, 17 128), a framed one on the plateau (20 900, 17 140). No solid (they hang
  18 px or more over the ground, flat against the rock: checked 92–100 % of their face
  out of the rock, rock behind).
- **Pipes**: `gorgeprop` WALLPIPE 128 (72-unit brass/copper runs on brackets, 27 px
  up, along the west and east cliffs and the cornice), DROP 256 (a pipe down the
  cliff with a valve and a side steam jet), GAUGE 512 (a dial on a stand, its needle
  rocking), VENT 1024 (a floor vent).
- **Gantries** (`gorgeworks` GANTRY 4096): lattice towers off the road, a girder and
  two mains over it, valve, gauges, two lanterns; the lowest pipe 68 px over the
  road (check: ≥ 40), towers 62+ px from the axis (track half 52). Three: start
  straight east of the bridge (19 840, 18 327), before the tunnel (19 714, 17 001),
  cornice (19 132, 17 620).
- **Stacks** (STACK 1024, a brick chimney 88 units high), 4; **beam engines**
  (ENGINE 2048: rocking beam ROCK, rods SLIDE_Z, flywheel), 2; **boilers**
  (`gorgeprop` BOILER 2048, firebox lit at night), 3; **horizontal engines**
  (PISTON 4096: crosshead SLIDE_X, flywheel), 3.
- **Steam** (`gorgesteam`, the one new type): puffs (low-poly blobs) baked at each
  mouth, `hubPuff` = mouth + kind + phase; the vertex shader (steamMaterial) moves
  each puff along its life: born at the mouth, rises (ease-out), drifts downwind
  (the hub's wind), grows then shrinks to nothing; translucent (0.42), no depth
  write, soft shading. Kinds (STEAM_KINDS): plume (6 s, stacks, tower, block, engine,
  boiler stack), jet (1.5 s, opens 30 % of a 9 s cycle: gauges, gantry valve, boiler
  dome), vent (4 s), side jet (1.2 s, 35 % of 8 s: the drops). Every period divides
  TIME_WRAP. No particles, no texture.
- **Moving**: `worksMaterial` (now shared by gorgeworks AND gorgeprop) reads
  hubTurn.z: < 50 turn, 50–200 wind, ROCK 200+ω swing ±0.3 rad, SLIDE_Z 300+ω /
  SLIDE_X 400+ω slide (hubTurn.x amplitude, .y phase).
- **Solids** (island.ts SOLID_VARIANTS): stack 7.5, engine, gantry towers, boiler,
  piston, drop foot, gauge, vent at their drawn size; cliff gears and wall pipes 0.
- **Landmarks**: `gorgeworks` 64 | 1024 (great gears, stacks) and `gorgesteam` 1 (the
  stacks' plumes). **Lights**: gantry lanterns and boiler fires in gorge_works.py
  `light` (same glow box: GLOW_LIGHTS still 22).

Cost: one new type (steam: +1 draw call where steam is in view); gorgeworks' model
1 735 -> 3 117 triangles, gorgeprop 778 -> 1 484, gorgesteam < 800 (every instance
runs the whole model: triangles = model × instances). Measured in the game
(renderer.info, base export vs this one, same spots): +37 % (grid) to +50 %
(cornice) triangles, +1 to +2 draw calls; 116–129 fps after on the dev machine
(not measured before, not a phone). Data: +5.2 KB (props +2.1, landmarks +0.6, glow +2.5).

Seen in the game (Chrome, port 4314): every section of the lap driven in a race of
3 laps at 150cc (the player on the racing line by script): 3:23.23 (laps 70.1, 65.4,
67.7 s), no carry, no fall, one wall hit at the tunnel's west portal (not a new
piece); the gears turning (two captures 3 s apart), the plumes and jets moving; noon
and night. Captures docs/nuit/gorge-rouage/deco-*.jpg (main checkout). By script:
the placement check, the gantries' clearance, the gears out of the rock.

Left: the steam is lit like the props at night (grey puffs, not glowing); no steam
over the lacets' hairpin (no host there, only gears on the cliffs).

## Lieux et faune (places and wildlife): done

`tools/hub/gorge_places.py`, laid by island1_map.py last of the props
(`lay_gorge_places`, SEED + 3800), its sites appended last to island.json
(`unsigned`, `quiet`: no beam); checked by check_island.py (`gorge places`);
`python tools/hub/gorge_places.py DIR [--write]` re-lays them on an exported copy.
races.json, gorge-bench.json and island-places.ts are unchanged by the export.

| Place | Site (x, y) | Seen | How to get there | Viewpoint (x, y, kart cap) |
| --- | --- | --- | --- | --- |
| Les Tourelles | 17 960, 17 150 | 5 tower-houses (2 on the first tiers), 2 cottages, 2 footbridges, 3 gardens, 5 lanterns, a canvas turbine, crates, barrels | the access road's crossroads (17 777, 17 408), north along the lowland | 17 790, 17 060, 75 |
| Source de Laiton | 19 570, 16 650 | the brass spring-house (pump, gauge, green dome), railings, 2 lanterns, a garden | the north plateau from the lacets' top, west to the cleft's head | 19 420, 16 700, 120 |
| Belvédère des Lacets | 20 850, 17 408 | flagstones, bench, spyglass, 3 railings, 2 lanterns over the hairpin | the east plateau, to the rim | 20 870, 17 330, 20 |
| Fonderie froide | 21 420, 18 010 | the ruined hall, its cold chimney (43 units), furnace, rusty cog, 2 wagons on rails, scrap | the east plateau, south | 21 300, 18 130, 140 |
| Moulin à toile | 21 360, 17 470 | 2 canvas turbines on the butte, 1 at its foot, the keeper's cottage, lantern, garden | the east plateau, north-east (the butte is not climbable) | 21 220, 17 560, 125 |

The check found the five reached from the roads (17 536, 17 152), (19 104, 17 056)
and (20 608, 16 976); 10.6 px of unevenness at most under a piece.

Wildlife (hub-wildlife.ts; carnet group `gorge`): `marmot` « Marmotte des plateaux »
(7 pairs with their burrow on the plateaus' grass), `dipper` « Cincle des cascades »
(7, on a stone by the torrents), `falcon` « Faucon cuivré » (3, circling over the
rims, by day). None on the track, the decks or the wall's sheet; no foot in the water.

Cost: one new decor type (`gorgehouse`: 11 variants, 5 031 vertices = 1 677 triangles
per instance, 38 instances), 3 species types (350, 114 and 77 triangles); +1 draw
call where the places are in view, +1 per species in view. Data: +2.5 KB (props
+1.7, island.json sites +0.7, landmarks +0.1: the 4 new canvas turbines are
landmarks like every `gorgeworks` propeller). Carnet photos: 5 webp (~9–12 KB each,
cropped from the game's captures).

Seen in the game (Chrome, port 4315): the « Lieu » panel at each of the five, and
each place's carnet entry (« Nouvelle découverte »); the hamlet by day and at night
(windows lit); the three species added to the carnet by driving near them (marmot
near the foundry, dipper in the gorge, falcon over the south-east rim), their
thumbnails and the Faune tab (« Gorge rouage 3/3 »). Captures:
docs/nuit/gorge-rouage/lieux-*.jpg, faune-*.jpg. Only by script: the reach of each
place by driving (flood fill), the falcon's flight seen only in its carnet
thumbnail, the dippers' flight not watched.

Left: the new lanterns have no ground glow (the glow box would grow); the marmots
are small from the kart's height; the Source's spring-house is on the plateau's edge
above the spring's water (205 px), not down at it.

## Petits restes (after 0.1.17): done

- **Lanterns**: the gantries' lanterns and the boilers' fires were already in the glow
  map (gorge_machines.py `light_spots`, checked on the exported glow.png: 150-160 of
  255 under each); the places' ten lanterns (Les Tourelles 5, the Source 2, the
  Belvédère 2, the Moulin 1; the foundry has none) now too: gorge_places.py
  `light_spots` (the lamp under its arm, model (0, 2.4)), added to gorge_works.py
  `light` (same tint, power, spread x scale). Still ONE box (GLOW_LIGHTS 22), grown
  from 1 824 x 1 760 px to 3 680 x 2 048 (17 7xx..21 5xx): a box costs nothing in the
  game (only lit tiles are stored): 370 lit tiles, the glow image 646 -> 680 x 646.
- **Steam at night**: steamMaterial adds, times uNight, a pale grey-blue (STEAM_NIGHT
  0.11, 0.13, 0.19: a little over the night sky's horizon) and 0.6 more of the glow
  map under the puff (the lanterns' amber round them). Two lines of GLSL, no texture.
- **Marmots**: MARMOTS scale 40-46 -> 54-60 % (~4.6 px long, standing about the
  kart's height); same places (the scale is drawn after the place).
- **Setts on a phone**: hub-profile.ts `decalScale` (phone 0.5, others 1);
  hub-decals.ts draws each page on a canvas at that share before it is uploaded, its
  rectangles and page sizes scaled the same (the shader, the masks and the
  anti-gravity surfaces read them so): pages 4 096 x 3 840 -> 2 048 x 1 920 (the
  gorge's setts 1 792² -> 896² texels, ~17 -> ~4 MB; ~175 -> ~44 MB for the three
  pages). Every decal halves on a phone, not the gorge's alone (a page is one
  texture). Nothing changes on the other profiles.

Seen in the game (Chrome, port 4316, the export of this branch): Les Tourelles and the
Belvédère at 23:00 (their lanterns' pools), the steam over the stacks at 23:00
(grey-blue against the sky, not glowing), the marmots near the foundry (21 591,
18 106) from 55 px at noon (one standing, one on all fours, readable), the setts on
the phone profile (the three pages loaded as canvases of 2 048 x 1 920, 1 984 x 2 048,
1 920 x 768). By script: the glow map's values under the ten lanterns (142-155 of
255). Captures: docs/nuit/petits-restes/1-*, 2-*, 3-*, 4-* (main checkout).

## Accès arrière (the back way in): done

`gorge_back.py`, called by island1_map.py's export right after `lay_gorge_tunnel`
(its random numbers `SEED + 4000`; nothing else moves: not one of ROADS).

- **Road**: BACK_ROAD, from the desert road at JUNCTION (21 720, 15 509) south, east
  then south of the Oasis de Saffraya (its pond 21 4xx-21 6xx, 16 060-16 290: ~90 px
  kept), west along the flank's foot to FOOT (21 077, 16 470, z ~145), arriving along
  the tunnel's axis. Laid by `lay_late_roads` (the island's road generator: profile
  smoothed, 30 % envelope, no water) at the tunnel's step, its props removed, exported
  among the approaches (a ribbon, not a ROADS entry: no other road's index, site,
  trail or landmark moves). 1 523 px, 26 % at most, 83..144 px high.
- **Tunnel**: one straight axis FOOT -> TOWARD (21 020, 17 370) at GRADE 14 %: the
  low cutting FOOT..LOW (240 px), the tube LOW..HIGH (422 px: low portal (21 061,
  16 709, 178.2), high portal (21 035, 17 130, 237.3)), the high cutting HIGH..head
  (the head (21 019, 17 370) on the plateau at ~270, 902 px up the axis). The rock
  raised to floor + COVER 60 over the tube (274 points, up to 40 px: the gorge's own
  zone shaped, `own=gorge_mask`, never the track, a deck, a road nor water), the
  cuttings cut (191 points, down to 37 px) and relaxed, the faces capped, the flags
  road / tunnel / portal set, keep set. Props: the gear portal (GORGE | GEAR) high,
  the plain gorge portal (GORGE) low, 9 sections (GORGE | SOOT, LAMP every other one),
  all sheared on the grade (SLOPED_PROPS tunnel / tunnelsection 32).
- **Engine**: `tunnelFloor` no longer clamps the floor to the portals: it extrapolates
  the line (the approaches on the same grade enter on it); tests in
  hub-tunnels.spec.ts (a tunnel on a grade, its leaning portals and sections).
- **Signposts**: `place_signposts(road_places=...)`: the back way's top is a node of
  the site `gorge`; its dead end makes no fork (`_spurs`), and the place is named only
  at its own crossroads (the posts further keep their arrows): the post at (21 728,
  15 445): « Gorge rouage » 2 420 px, Vaisseau alien 3 125, Station orbitale 3 687.
  No oasis arrow: the oases are never on posts (one arrow per branch).
- **Carnet**: a new place « Tunnel d'Ouarzim » (`tunnel-3`), appended; nothing else
  moves in island-places.ts.
- **Race**: `gear-city` unchanged (races.json, gorge-bench.json identical). The head
  is ~290 px from the lacets' lower parts: at the race dome's edge, normal.
- **Footprint**: TUNNEL_BAND (gorge_back.py); clear of the other tunnels and of the
  future mine at (19 620, 17 242) (~1 400 px west).
- **Check** (check_island.py "gorge back way", `gorge_back.check`): grade <= 15 %,
  rock >= 50 px over the floor, the approaches on the line (2.3 px), 2 portals, no
  other tunnel's band crossing; the road's ends, grade <= 32 % over 48 px, no water.
- **Fauna**: gorge_places.py's scatter skips a point whose stored (whole px) foot
  rounds into a cell outside its mask (a dipper had landed in the water).

Seen in the game (Chrome, port 4318, 150cc, noon): crossroads -> road -> low mouth ->
tunnel -> high mouth -> plateau in ~30 s, then ~7 s to the lacets' head (the track's
high level); back plateau -> foot ~19 s, foot -> crossroads ~17 s. Heights logged
every second follow the line (178.8 at the low portal, 238.1 at the high one, 270.9
on the plateau); no fall, no block on the route, the camera inside the tube. Note: the
plateau has an old notch (190 px) at (20 830, 17 290) beside the Belvédère, and the
track's parapet blocks a straight line from the track to the head: go by the gap at
the lacets' head. Captures: docs/nuit/gorge-rouage/acces-*.jpg (main checkout).

## Petits restes du plateau (Task 1): done

- **Notch**: the east cliff under the Belvédère des Lacets had a half-way ledge at
  190 px (gorge.py's ledges) a kart fell into from the plateau and never drove out
  of. `NO_LEDGE` (gorge.py) leaves no ledge in (20 770..20 870, 17 230..17 350): the
  cliff sheer there as beside it. In game: the old notch points read 270..272.
- **Plateau path**: `gorge_back.plateau_path` (PLATEAU_PATH, a trail 398 px, its
  natural props cleared 22 px round) from the back way's head (21 019, 17 370) west to
  the Belvédère, then north-west to the lacets' head (20 760, 17 160). A late path
  (island1_map.py `late_paths`, after the approaches, style trail). Off the track.
  Driven in game at 150cc: 6.5 s, heights 270..277.

## La Mine de la Veine rousse (the copper mine): done

`gorge_mine.py`, called by island1_map.py's export right after the back way
(`SEED + 4100`; its galleries appended last to the tunnels: no index moves). Site
`gorge-mine` (quiet, unsigned), carnet `veine-rousse`.

- **Mouth**: on the west arm's east bank at ENTRY (19 620, 17 242), the galleries'
  floor FLOOR 102 (the bank there ~100, the water at ~95 west of x 19 584). The
  approach (APPROACH 60 px) flattened to the floor, the face capped over the mouth
  (HEAD 72 / HEAD_HALF 52), the strip flagged portal, the bands tunnel; nothing in
  the water. The mouth piece: rock face, timber frame and hood, two lanterns, a board
  with crossed picks, rails out onto the bank; a loaded wagon outside (the one solid).
- **Galleries** (engine tunnels, `open` with `roof` 40 and `shut` ends):

  | name | a -> b | lane / band | what |
  | --- | --- | --- | --- |
  | tronc | (19 676, 17 242) -> (20 090, 17 242) | 26 / 40 | 414 px east, 3 junctions, veins at its end |
  | filon-acces | (19 922, 17 242) -> (19 922, 17 198) | 26 / 40 | north from the 2nd junction |
  | filon | (19 922, 17 203) -> (19 922, 17 143) | 40 / 72 | vein room: glowing veins, a loaded wagon, tools |
  | puits | (19 790, 17 242) -> (19 790, 17 413) | 26 / 40 | south from the 1st junction: the air shaft (daylight down it) |
  | wagons-acces | (20 006, 17 242) -> (20 006, 17 334) | 26 / 40 | south from the 3rd junction |
  | wagons | (20 006, 17 329) -> (20 006, 17 389) | 40 / 72 | wagon room: 3 wagons on sidings, tools |

  841 px in all. Rock over them 68 px at least (the puits and wagons rooms under the
  222 tier; the trunk 117, the vein room 169).
- **Engine** (hub-tunnels.ts): a `roof` tunnel is a floor only for a kart (or a read)
  within `roof` of it: a kart on the rock or the track above never enters it. Its
  ground is `galleryGround`: the floor inside any roofed gallery's lane (the junctions'
  union: a branch opens the trunk's wall), the island out of a non-`shut` end, a wall
  elsewhere. `follow`/`attendAlong`/`openNear`/`passageAxis` skip them (no passage, no
  respawn floor). chunks.ts cuts no portal facets at a shut end.
- **Model**: one new type `gorgemine` (TUNNEL_PROPS: stands on the floor), 16 bits
  (hub-props.ts GORGE_MINE: seg, lamp, end, veins, shaft, junction, arrows, room,
  room veins, mouth, cart, ore, tools, outside). 5 067 vertices (1 689 triangles), 20
  instances: ~34 k triangles, in 1-2 draw calls (the chunks it spans). The lantern
  pools are glowing floor faces in the model (the glow map is 2D: it would light the
  plateau above): no GLOW_LIGHTS, no glow box. Solid: only the wagon outside
  (SOLID_VARIANTS 45 056).
- **Fauna**: gorge_places.wildlife keeps out of the mine's footprint (+ MARGIN 48).
- **Check** (check_island.py "gorge mine", `gorge_mine.check`): 6 galleries, level,
  open; rock >= COVER 60 over them; the bank within 3 px of the floor; the footprint
  (+ margin) off the roads, the decks, the wall's sheet, the other tunnels and the
  water; its pieces on the bands; no animal; the site. The generic tunnel check
  skips shut ends and expects the mouth piece as the portal.
- **Race**: `gear-city` unchanged (races.json, gorge-bench.json identical).

Seen in the game (Chrome, port 4319, 150cc): bank -> mouth -> trunk -> shaft -> vein
room -> wagon room -> trunk's end -> out by an autopilot in 45 s (a player ~35 s),
floor 101..102 all along, no block; a kart teleported over the galleries stays on the
rock (171..302), one driven across the trunk on the rock follows it (271 -> 198). The
carnet logs the place on arrival; the « Lieu » panel shows the name. Not seen: the
big map (M) (the site is the same kind as the five other places). Captures:
docs/nuit/gorge-rouage/mine-*.jpg (main checkout).

### Retouches (retours du joueur): done

The position, the plan, the galleries and the race are unchanged.

- **Real lights** (hub-lamps.ts): the shaders have no three.js lights (MeshBasicMaterial
  lit by `litByHub`): a three.js PointLight would light nothing. So the lanterns are
  local lights in the hub's shared shader, as the kart's headlights: `uLocalLights`,
  a FIXED array of HUB_LOCAL_LIGHTS = 6 (never a recompile), the first `uLocalOn.x`
  in use: the profile's `localLights` (phone 3, tablet 4, desktop and ultra 6).
  HubLamps hangs them on the lanterns nearest the kart (GORGE_MINE.lanterns, looked up
  every 0.5 s / 24 px in the regions loaded), each fading in or out over 0.45 s as the
  kart drives (no jump). Amber (1, 0.6, 0.27), reach 140 px, falling with the distance
  (k² / (1 + 0.00018 d²)), the facet's incidence; nothing over the rock (z cut). On
  only within 180 px of the galleries' box and under its top (h <= floor + roof + 20):
  a kart on the rock or anywhere else pays one uniform test per fragment. Under the
  rock (the galleries' box, `uUnderBox`, soft 24 px inward, not past the mouth) the sun
  and moon are kept out (12 %) and the ambient lowered (42 %): the lanterns make the
  light by day as by night; out of it (the mouth's two lanterns on the bank and the
  cliffs) their light is 20 % by day, all of it at night. The kart's sprite is tinted
  the same way (`tint`). The painted pools are gone.
- **Rubble** (bits 16..20 of `gorgemine`, no new instance: drawn in the pieces' own
  frames): heaps at a segment's wall's foot (left / right), blocks in two of the three
  junctions' corners, rock fallen in both rooms' back corners and blocks by their
  walls, the trunk's end caved in at its corners (piles up to 21 px, taluses, a broken
  cap, a hole in the roof with rocks hanging over the kart's head). Their parts over
  2 px are within the capsules GORGE_MINE.rubble / gorge_mine.RUBBLE, all >= 1.5 px off
  every lane (check: 26 capsules, 2.0 px); only low gravel reaches a lane. No solid in
  the mine (nothing to stop the kart). `SEED + 4200` for the choices.
- **Ore**: no glowing streaks: small clusters (a rock boss half in the wall, 4-6 dull
  copper nuggets with a lighter tip, one of verdigris now and then), 2 per segment
  wall, 6 + 4 in the vein room. More walls with ore (the shaft's first segment, the
  wagons' gallery).
- **Wagons** at the kart's scale (its sprite 7.5 px): tub 7 x 9 units (10.5 x 13.5 px),
  rim 5.1 units (7.7 px, was ~13), its load ~9 px; the rails' gauge unchanged (±3). The
  wagon outside's solid [3.9, 5] (was [4.4, 6.2]). The Fonderie froide's wagons are
  another model (gorgehouse `wagon` on minecart rails): not touched.
- **Cost**: the model 9 168 vertices (was 5 067), 20 instances: +27 k triangles drawn
  wherever the mine is in range (the hidden parts degenerate), the same draw calls.
  Measured (desktop, Chrome, 120 Hz screen): in the mine 121 fps / 81 calls, on the
  gorge's track 121 fps / 90 calls, before and after (vsync-bound both); triangles
  522 k -> 549 k.

Seen in the game (Chrome, port 4320, 150cc): the whole mine driven by a scripted
autopilot (waypoints, the heading set each frame), along its lanes' middles and their
edges, into the rooms' and the caved-in end's corners: never stuck, floor 100-102.
The lights followed the kart (logged: slots fading 0..1, the kart's tint changing by
0.07 at most per 50 ms). Captures (main checkout): docs/nuit/gorge-rouage/
mine2-avant-*.jpg, mine2-apres-*.jpg.

### Cinq défauts (retours du joueur, 2nd round): done

The position, the plan, the galleries, the pieces' places and the race are unchanged
(races.json, gorge-bench.json identical); no new type.

- **Floor seen through at the mouth**: the island's facets of the portal's strip
  (STRIP: vertices flagged A_PORTAL at 12 px out of the face to 20 px in, cell 16 px)
  are left out by chunks.ts, but the mouth piece laid no ground out of its face: a
  12 px band of nothing between the bank and the hood's floor (the sky, the water seen
  under it). The mouth now lays an apron (GORGE_MINE.apron: ±31 x 9 units, rising
  from the hood's floor to the bank's level, the props standing 0.5 px low, its edge
  sunk under the bank's facets), the ground under the reveal beside the hood's floor,
  a back wall behind the reveal's top over the hood's roof; every gallery floor goes
  0.4 under its walls (no hairline at their feet).
- **Slits at the rooms' ways in** (the wagon room's, seen turning round at the far
  end; the vein room's): a room's front wall stood at half - 0.5 (0.75 px inside the
  room) while the gallery's walls and roof (or the trunk's) stopped at its floor's
  edge: a 0.75 px slit up both sides and across the top. The room now closes its
  opening with a reveal (jambs and soffit) back to its floor's edge. Every other joint
  (segments, junctions and their branches, the mouth's hood, the shut ends) was exact.
- **The shaft's daylight**: the two crossed opaque cream sheets and the painted spot
  are gone. hub-shaft-ray.ts draws (one mesh, ~110 triangles, added light, no depth
  written, one draw call, only when near) the sky at the shaft's top, a soft 10-sided
  cone from the hole to the floor (fading down and toward its edges as seen), its pool
  on the floor, 22 dust motes drifting down it; and HubLamps hangs a real cold light
  (DAYLIGHT_COLOR, a local light of negative strength in the shared shader) under the
  hole, on the floor and walls round its foot. Both follow the sun's light (its
  luminance / 0.55: dimmer at the twilights and in a storm); at night only a moonlight
  glow of 6 %. The shaft's top in the model is dark (the sky drawn over it).
  Also found there: the chunk edge at map y 17 408 crosses the shaft's segment, and
  the chunks' skirts (60 px) hung from the rock (170 px) into the gallery as a banded
  panel; over a tunnel's tube (ATTR_TUNNEL) a skirt is now TUNNEL_SKIRT (20 px) deep.
- **Switches**: the curve was three 4-sided prisms offset along y (crossing,
  overlapping « sausages »). mineSwitch: a quarter circle round (-wall, wall) from the
  trunk's track to the branch's, each rail 16 pieces end to end (head and inner side as
  mineRails'), the blade tapering from nothing at the points, sleepers every 6 along
  the curve, a lever by the wall. The only curves of the mine (the rooms' sidings and
  the other rails are straight).
- **Check** (gorge_mine.py PORTS / `joints`, in check_island.py's "gorge mine"): the
  openings of every piece (a segment's ends, a junction's ends and branch, a room's
  way in, the mouth's, the shaft's) turned onto the map; each must meet another
  piece's facing it within JOINT_NEAR, the widest gap <= JOINT_GAP (0.05 px). Now: 24
  joints, the widest 0.00 px (with the old room front: 0.75 px). hub-props.spec.ts
  checks that the model's shells reach those openings (GORGE_MINE.ports, their four
  corners), the switch's rails on their circles end to end, the apron over the strip.
- **Cost**: the model 9 558 vertices (was 9 168: switches, apron, reveals, the beam
  sheets gone), +2.6 k triangles drawn for its 20 instances; the ray 294 vertices (98
  triangles) and one draw call, only near the shaft by day; the shader adds a sign
  test per local light. Not measured in fps (the change is small).

Seen in the game (Chrome, port 4321, positions set by script, before / after the same
view): docs/nuit/gorge-rouage/mine3-<n>-avant.jpg, mine3-<n>-apres.jpg (main
checkout): 1 the mouth (out, and in), 2 the wagon room's way in at night, 3 the vein
room's, 4 the shaft by day and at night, 5 the first switch.

### La bouche fermée, les poutres sans scintillement (retours du joueur, 3rd round): done

The position, the plan, the galleries, the pieces' places, the relief and the race are
unchanged (the export gives the same island, races.json and gorge-bench.json
identical); no new type.

- **The mouth open at its sides** (retour-mine-6/7): the island's facets of the
  portal's strip are left out only where their three points are flagged (chunks.ts),
  so the hole runs from 12 px out of the face to 20 px in, 42 px north and 38 px south
  of the axis (the grid's points, 16 px). Its rims beside the way in are the cliff's
  steep facets rising from the bank's points (at the floor, 12 px out) to those behind
  the face (174 px): in front of the face (t -12..-0.6) they stood out of it with
  nothing under them, and nothing closed the hole's top over the face's (75 px): from
  the forecourt, hugging the frame, the sky, the bank and the cliff's back were seen
  under them and over the face. The mouth now lines the hole (GORGE_MINE.lining /
  gorge_mine.LINING, model units): a cheek of rock either side of the way in (25.3 to
  33 out, from the face to 8.4 in front of it, its top sloping from the face's top 50
  to 14 at its front; flat on its side toward the way in: the lanterns hang by it), a
  lid of rock over the face's top back to 20 behind it, the face 48 wide (was 44: its
  sides and the lid's now 6.9 px inside the relief). The mouth's two lanterns 24.1 out
  (was 24.4), the fallen rocks at the cheeks' foot.
- **Check** (gorge_mine.py `lining`, in check_island.py's "gorge mine"): the facets as
  chunks.ts draws them (two per cell, left out when their three points are A_PORTAL);
  every point of the edges between one left out and one drawn must be within the
  lining: in front of the face within a cheek and under its top, or on the floor
  under the apron; behind it under the lid; and the ground over the face's and the
  lid's sides and the lid's back edge over the lid. Now 0 points out, the edges 6.9 px
  in the relief (without the cheeks and the lid: 77 points out). hub-props.spec.ts
  checks LINING and APRON against the model.
- **The beams flickering** (retour-mine-8/9: the rooms; also the sets' caps, the
  junctions'): `box` draws no bottom face and the props' materials are two-sided, so a
  beam seen from below showed its top from inside, flush with the roof over it (the
  rooms' beams: exactly; the caps: 0.05 under it): the depth buffer could not tell
  them apart. mineBeam draws the underside; the beams go 0.5 up into the roof, the
  posts up into the beams, the posts thinner than the caps along them. The same check
  found more faces flush over each other, all fixed: a junction's floor going 0.4 under
  its walls over a branch's or a room's floor (now every floor's edges slope down under
  the walls), the switches' rails and sleepers 0.04 over the trunk's (now 1 and 0.45),
  the wagons' rails in the rooms on the sidings' (only the wagon outside has its own:
  `outside` bit), a wagon's bands on its tub, the mouth's rails' sleepers crossing the
  apron (they follow it now), the posts' faces in the lintel, the board's arrow and
  glow on their boards, the lanterns' sides on their posts (0.6 off them now: the
  lights moved with them, GORGE_MINE.lanterns), gravel and taluses' feet 0.05 over the
  floor, the hole in the cave-in's roof 0.1 under it, the shaft's ladder in its top.
- **Check** (hub-props.spec.ts, "never lays two faces flush over each other"): the 20
  pieces read from the exported regions, each drawing its variant's parts, turned and
  scaled as PropPlacer does (map px); any two triangles within 2° of parallel, nearer
  than MINE_FLUSH (0.15 px) to one plane and over each other by more than MINE_OVERLAP
  (0.02 px²) fail it. Before: 277 pairs; now 0. (The camera's near is 1 px, its far
  ~3 900 px; no polygonOffset on the props: none needed now.)
- **Capture 9's red striped wall**: not a hole. From the vein room's way in, down the
  trunk, the mouth's opening 250 px away shows the gorge's far cliff (its stripes, a red
  tree): the way out.
- **Cost**: the model 10 092 vertices (was 9 558: the lining, the beams' undersides,
  the floors' edges); the spec's bound 11 000.

Seen in the game (Chrome, port 4322, dawn 6 h, positions and the camera set by script;
also the kart driven by the arrow keys into both cheeks and along the face): no sky or
cliff seen through round the mouth from in or out, near or high (the sky drawn magenta
to look for it); the rooms' and the trunk's end's ceilings steady over small moves.
Captures (main checkout): docs/nuit/gorge-rouage/mine4-<n>-avant-*.jpg,
mine4-<n>-apres-*.jpg (1-5 the mouth, 6 the vein room, 7 the wagon room, 8 the trunk's
end, 9 the kart against the cheeks, 10 the way out seen from the vein room).

### La vie dans la mine (bats, a rolling wagon, drips, the lift): done

The position, the plan, the galleries and the race are unchanged (races.json,
gorge-bench.json identical); no new type; nothing solid added.

- **Bats** (gorge_mine.py COLONIES, `colony`, `SEED + 4500`): 3 `bat` props (the
  island's species: the same model and notebook entry), hue CAVE_BAT 2 (grey, the
  trunk's end: x 20 060) or 3 (brown, the vein room's two bays between its beams: y
  17 162 and 17 184), scale 58-64 (a bat ~5 px across): 12 bats. propGround puts a cave
  bat on its gallery's floor (hub-tunnels.ts, `isCaveBat`); the fauna meshes carry
  the hue (`hubHue`). In the shader (hub-wildlife.ts CAVE_BAT_MOTION): hung head down
  at their roost (CAVE_ROOST) under the roof (CAVE_BATS: 33 / 45 px), wings folded;
  scared, they fly fast wandering loops within their box (the trunk's ±22 x ±14 px,
  11-27 px high; the room's ±16 x ±26, 12-37: under the beams, off the walls) and
  back to the roost after CAVE_FLIGHT 7 s, one after the other. hub-mine-bats.ts
  (MineBats, only while HubLamps is on or a cloud is out) finds the colonies near the
  kart (every 0.5 s / 24 px) and tells the shader each one's take-off (uCaveBats: 4
  slots, the hub's clock): a kart within SCARE_REACH 50 px and under the roof; held
  flying while it stays. Out at any hour for the notebook (faunaAround), its mirror on
  their roost (caveBatTrack). No solid: the kart drives through the cloud.
- **Rolling wagon** (`rolling`, bit 2 097 152): the wagon room's east siding (its
  static wagon replaced, its piece now 3 px north: the run's middle). The trunk is too
  narrow for a track off the lane (lane 26 px + a kart 4, walls 33), so the siding:
  its wagon at 46 px and more from the room's middle, the lane plus a kart 44. ±8.5
  units (12.75 px) along it, a round trip every 48 s, resting 0.4 of each half,
  smoothstep (slows to a stop); wheels turned by -travel / r, a pale bar on each to
  show it. No sound: the game's only squeal (drift.wav) is the kart's own loop (one
  instance, it would cut the kart's drift).
- **Drips** (`drips`, bit 8 388 608: the trunk's middle segment, the shaft gallery's
  second, the wagon gallery's): 2 per piece, a drop (8 triangles) swelling under the
  roof then falling, a ripple (a thin ring) spreading on its puddle; cycles 2.4 / 4 s,
  30 % of them skipped (a hash of the cycle). The puddles: 0.13 over the floor, pale
  (#55646c: the lanterns' light on them), their color stirred ±22 % in the vertex
  shader (a glint). Off the sleepers (4.4) and the heaps' gravel.
- **Lift** (`lift`, bit 4 194 304, the shaft's piece): a timber cage 7.8 x 8.4 x 7
  slung by four chains from a hook, its cable up to a pulley (axle along y) under a
  beam across the shaft's top, the cable's other fall up out of it. Its floor 24 px
  over the gallery's at its lowest (a kart's camera ~21 px), up 18 units in 40 s
  cycles (rests 0.3), the pulley turned by rise / r; the cable's points under its cut
  move with the cage. In the daylight's ray, off the ladder.
- **Shader** (hub-props.ts `mineMaterial`, `hubMine` per vertex: motion, two numbers,
  a phase): the gorgemine meshes moved from partMaterial to it. Every cycle divides
  TIME_WRAP (3 600 s); each piece at its own moment (a hash of its foot).
- **Check**: gorge_mine.check counts 3 colonies in the bands, one rolling wagon, one
  lift, 3 dripping pieces; the flush faces spec (hub-props.spec.ts) 0 pairs (the cage,
  slats, spokes kept 0.15 units apart), the joints 24 at 0.00 px. New specs: the life
  parts (out of the lane, the cage over the camera, the puddles off the rails), the
  bits' match with gorge_mine.py, hub-mine-bats.spec.ts.
- **Cost**: the model 11 766 vertices (was 10 092: +558 triangles per piece, 23 pieces
  drawn whole); the bats 3 instances of the bat model; no new draw call for the mine
  (the bat type's mesh: one call where it is near). Measured in Chrome (desktop,
  120 Hz, 150cc): 120-123 fps in the mine (vsync-bound), 82-89 calls, 551-580 k
  triangles; CPU: MineBats.update 0.002-0.006 ms a frame, HubLamps 0.008-0.015.

Seen in the game (Chrome, port 4323, noon, positions set by script; the kart driven
by the arrow keys under the trunk's colony): the bats hung, flying in the gallery
and the room, back on their roost 7 s after; the wagon moved between two captures;
a drop falling, the ripples, the puddles; the cage coming down under the roof then up
out of sight. Captures (main checkout): docs/nuit/gorge-rouage/vie-*.jpg.

### La cage et la poutre, la découverte des chauves-souris (retours du joueur): done

The position, the plan, the galleries, the pieces' places and the race are unchanged
(the export gives the same island; races.json, gorge-bench.json identical); no new type.

- **The lift through a beam**: the shaft's segment drew its timber set at its middle
  (y 0), right under the hole: its cap (z 20.1-22.5 units, across the gallery) cut
  through the cage at every height of its run (its floor 16 to 34, its top 23 to 41).
  The set now stands toward the shaft's way in (GORGE_MINE.shaft.set: y 10, map
  ~(19 790, 17 380)), off the hole (±6) and the cage (±4.2): the cage comes down the
  hole into an open gallery. The cage itself unchanged (its floor 24 px over the
  gallery's at its lowest, over a kart's camera).
- **Check** (hub-props.spec.ts, "runs its lift's cage clear..."): the shaft piece's
  variant (SHAFT | END | HEAP_L | LIFT), every face standing still clipped by the box the
  cage sweeps from its lowest to its highest (floor, posts, chains, hook, 0.15 units
  round): 0 faces in it (the beams, the lining, the ladder, the roof, the pulley and
  the cable's still fall). With the set back at y 0: fails (the cap).
- **The bats' discovery**: the notebook found the mine's bats hung, from anywhere
  within FAUNA_RADIUS (220 px), the rock over the mine included, and the mirror aimed at
  a hung bat from its usual orbit, lifted over the island's ground (the rock: the
  camera in it or over it). Now (only the mine's bats: `isCaveBat`; the island's bats
  and every other species unchanged):
  - found only flying: faunaAround takes `caveBatSeen` (hub.service: MineBats
    `seenFlying`): the colony scared, flying SEEN_FLYING 0.8 s at least (all four off
    the roost) and not yet coming back (CAVE_FLIGHT - 1.8), the kart's ground in its
    gallery (from its floor - 10 to under its roof): never from the rock over it;
  - the mirror on the cloud: caveBatTrack follows the flight (CAVE_BAT_MOTION's places,
    the hub's clock and the colony's take-off: MineBats `flight`), the tracker watches
    the cloud's middle (FaunaTrack `cloud`: the 4 bats' mean, the radius holding them,
    CAVE_CLOUD 9 px at most: a camera ~25 px away), its camera kept in a box of the
    gallery (CAVE_BATS `hall`, px from the colony's foot: the trunk's end -64..12 along,
    ±24 across, 8-26 over the floor; the vein room ±22, ±40, 10-36), never lifted over
    the island's ground (hub-mirror.ts mirrorView, `focus.hall`).
- **Specs**: hub-mine-bats.spec.ts (found only flying, not from the rock, not coming
  back; the cloud's middle in its box, the camera in the hall for every turn, under
  40 px), carnet.service.spec.ts (faunaAround: the mine's bats only when told).

Seen in the game (Chrome, port 4324, noon, positions set by script, the kart driven by
the arrow keys): the cage from its lowest (under the roof) to out of sight up the
shaft, past no beam (the set now in front of the hole); on the rock over the trunk's
colony (h 270) nothing found; driven east in the trunk under the colony: the take-off,
the notebook's « Chauves-souris » 0.87 s later, the mirror in the gallery on the cloud.
Captures (main checkout): docs/nuit/gorge-rouage/vie-fix-*.jpg (1-4 the lift, 5-7 the
discovery and its mirror, 8 the rock over the mine).

## Matières pixel art, essai (step 2 of the player's textures): done

Only the engine and one image; the island, its export, the race and the mine's
galleries are unchanged (no .py of the island touched, no new type, no new face).

- **The motifs**: six of the sixteen PixelLab 32 x 32 tiles (docs/nuit/gorge-rouage/
  textures/, the ones repeating without a visible seam): wood t1, brass t3, verdigris
  copper t8, riveted iron t9, brick t12, streaked rock t14, copied to
  tools/hub/textures/src/ and packed by tools/hub/gorge_textures.py in
  src/assets/hub/textures/gorge-materials.png (their grain only: luminance / mean).
- **The engine** (hub-materials.ts): a `DataArrayTexture` (R8, 6 layers, RepeatWrapping,
  NearestFilter up close, LinearMipmapLinearFilter afar: no atlas seams, no moiré);
  `withMaterialGrain` chains onto a parts material (worksMaterial, mineMaterial, a new
  houseMaterial for `gorgehouse`): the vertex shader keeps the vertex's place at rest in
  its model (`position`, see the fix below) scaled to world px; the
  fragment (HUB_ALBEDO) picks the face's main axis from the derivatives, reads one texel
  with textureGrad (the derivatives out of the branch) and multiplies the albedo by
  mix(1, 2 × texel, 0.7 × fade), the fade by the texels a screen pixel spans (0.8 to
  2.5). Not on a glowing face (the builder never marks them, the shader skips them),
  nothing read on an unmarked one. `hubMaterial` (a float per vertex) only on the
  models that have some; the grained types get zeros otherwise.
- **The pieces**: by color (MINE_GRAIN: MINE_TIMBER(_DARK), MINE_PLANK, MINE_SLEEPER
  wood, MINE_TUB and MINE_IRON iron; WORKS_GRAIN on worksGearBlock, worksTrain, the
  pipe and riser bits: brass, copper, iron, wood; FOUNDRY_GRAIN: WORKS_BRICK brick,
  WORKS_IRON iron). Rock (t14) is in the image but on nothing yet.
- **Cost** (Chrome, M-series Mac, the mine's trunk at noon, GPU timer queries over 4 s
  each, on / off twice): 2.39-2.44 ms vs 2.45-2.46 ms per render, the noise; 97 draw
  calls, 573 k triangles either way (no new mesh). Kept on in every profile (phone
  included: one texture read on the marked faces only); `materialGrain: false` in a
  profile turns it off (no image loaded, the branch skipped).
- **Spec**: hub-materials.spec.ts (which models carry which materials, none on the
  steam, never on a glowing face; the grain read from the model at rest in every
  grained material's vertex shader; the wood's grain along posts and beams).
- **To extend**: give a `materialOf` table (or `b.material = ...`) to the other
  builders (the stack, the boiler, the tower-houses' stone, the wheel, the stands), the
  rock (t14) to the gorge's boulders and the mine's walls (they are `gorgemine` already:
  add MINE_ROCK to MINE_GRAIN), and `withMaterialGrain` to any other material drawing
  parts. Still one scale for all the motifs (0.6 px a texel).
- **Fix: the grain stood still on the turning gears.** The vertex shader read the grain
  from the place *after* the motion (`transformed` once turned): a motif computed from
  where the face now is is fixed in the model's frame, so it stayed put on the screen
  while the teeth turned through it (same on the wagon, the lift's cage, the pistons).
  The attributes were right (`hubTurn` on every brass vertex: zeroing it stops the
  gears). Now `vHubGrain = position * scale` (the rest pose, no ordering against the
  motions' text left), any motion carrying it; spec'd on the four materials' assembled
  shaders.
- **Wood along its length**: LowPolyBuilder.grainAlong (the hub's props: wood) adds
  GRAIN_ALONG (8) to a face's material when it is longer along its projection's second
  axis; the shader turns the motif a quarter there: the posts' grain up them, the beams'
  along them (bricks and plates as drawn).
- **Dark colors**: under a linear luminance of 0.12, the motif's swing is also *added*
  (at most 0.12 × (texel - 1) × strength): the wagons' near-black iron keeps its rivets,
  the mean unchanged.

Captures (main checkout, 0.5 scale): docs/nuit/gorge-rouage/texture-*.jpg (avant / apres:
engrenages-pres, engrenages-moyen, mine-entree, mine-galerie, mine-wagonnets, mine-nuit,
fonderie-pres, fonderie-moyen; mine-galerie-telephone with the phone profile).
After the fix: docs/nuit/gorge-rouage/grain-fix-*.jpg (engrenages-t0/t5 5 s apart, the
plates turning with the gears; wagonnet-roule-t0/t3; monte-charge-t0/t5; mine-poteau).


## Matières pixel art sur tout le décor de la gorge (the essay extended): done

Only the engine; no .py of the island, no new type, face, draw call, material or
motif; the ground's shaders untouched (hub-shader-budget.spec.ts passes).

- **The tables** (hub-props.ts, by color, each model drawn inside `grained`, which now
  restores the table it found): WORKS_GRAIN for `gorgeworks` *and* `gorgeprop` (brass,
  copper, iron, wood, WORKS_BRICK brick, TUNNEL_STONE(_DARK/_LIGHT) brick: the stone
  beds and plinths in courses); HOUSE_GRAIN for `gorgehouse` (HOUSE_STONE(_DARK)
  brick: the tower-houses' stone in courses, HOUSE_TIMBER(_LIGHT) wood, brass, copper
  and HOUSE_ROOF_GREEN copper (the green domes and roofs), iron, HOUSE_RUST(_DARK) and
  HOUSE_ROOF iron (rusty wagons and cogs, slate-blue roofs' sheet), WORKS_BRICK);
  MINE_GRAIN for `gorgemine` (as before, plus MINE_RAIL iron (rails, the pulley's
  spoke), MINE_ROCK, MINE_ROCK_DARK, MINE_FLOOR, MINE_GRAVEL rock, MINE_COPPER(_DARK),
  MINE_VERDIGRIS, MINE_ORE copper). FOUNDRY_GRAIN is gone (in HOUSE_GRAIN).
- **Left plain** (in no table): glass (HOUSE_GLASS), lanterns and all that glows
  (never marked anyway), water, drops, puddles, steam, canvas and crowds, chevron
  boards, gauges, the mine's sign boards and arrows, holes, cable, the ore's sheen,
  plaster, soot, soil, greens and flowers. Spec'd (hub-materials.spec.ts: which
  materials each model carries, and those colors unmarked).
- **The rock (t14)**: at the wood's scale and contrast the mine's walls and floor read
  as planks (as the tower-houses' stone did: their stone is in brick courses instead).
  The shader now draws the rock's texel 2x larger (GRAIN_ROCK_SCALE) at 0.6 of the
  strength (GRAIN_ROCK_STRENGTH): wide soft strata, like the gorge's banded cliffs. A
  step and a mix more per marked fragment, no read more.
- **Cost** (Chrome, M-series Mac, GPU timer queries over 2 x 4 s, noon, 1160 x 819):
  the mine's gallery (19 735, 17 242, cap 90): 2.19 / 2.11 ms per render before,
  1.95 / 2.05 after (the noise), 87 calls, 569 982 triangles both; the cornice's wide
  view (19 150, 17 700, cap 100): 2.06 / 2.25 before, 2.04 / 2.01 after, 103 calls both
  (583 600 vs 590 641 triangles: the weather had changed between the runs, the
  particles; the models' triangles are unchanged). ~8 ms a frame both.
- **Where to look** (x, y, cap; cap 0 = south): machinery (the beam engine, the stack)
  20 390, 18 190, 180; Les Tourelles 17 935, 17 135, 80; the stands 20 060, 18 345, 20;
  the mine's gallery 19 735, 17 242, 90 (teleport to 19 600, 17 242 then move the kart
  in: the teleport lands on the rock over the galleries); the cold foundry 21 330,
  18 110, 140; the wide view from the cornice 19 150, 17 700, 100.

Captures (main checkout, 0.5 scale): docs/nuit/gorge-rouage/grain-gorge-*-avant.jpg and
-apres.jpg (machinerie, tourelles, tribunes, mine, fonderie, large), and
grain-gorge-tourelles-telephone.jpg (phone profile). Seen in the game: the stack's
bricks and brass bands, the beam engine's timbers along their length, its riveted
cylinder; the stands' boards (the crowd and the bunting plain); the tower-houses'
stone courses and slate roofs; the mine's soft strata; the foundry's rusty riveted
wagons; afar the grain fades out (no shimmer seen on stills; not judged in motion).

## Dirigeable et horloge (the player's step 3, part 1): done

Branch: the worktree's (`worktree-agent-a0f1cc05457834edc`), on top of `ile/gorge-vie`
(4359063). Throwaway files: /private/tmp/claude-501/s/642677966186/scratchpad/airship/
(`h.py`: the heights round the gorge and a free spot for the foot; `before/`: the
branch before, served on another port for the "before" measures).

- **The airship** (tools/hub/gorge_sky.py, one `gorgeworks` piece AIRSHIP 8192 at the
  loop's centre (19 784, 17 656), scale 150, turn 0): hub-props.ts worksAirship
  (~2 200 vertices), moved round its ellipse in worksMaterial (GORGE_WORKS.airship: a
  392, b 312, z 166 model units = 1 764 x 1 404 px, envelope 491 px high; a lap 240 s;
  lean 0.06 + sway, pitch; propellers 2π rad/s). Its own mesh (SPLIT_VARIANTS) and
  left out of the other pieces' model (LOOSE_VARIANTS, new: also its sphere, centred
  at z 166, radius the loop + 48). No solid, a landmark. gorge_machines.py's filters
  now stop at AIRSHIP (`64 <= variant < 8192`). The check: gondola >= 60 px over the
  ground within its half length of the loop (87 px, over the massif at (19 982,
  16 971)).
- **The clock** (engine only): the tower (gorge_works.py TOWER) now ends in a stone
  belfry shaft (41.4 -> 58) and a clock stage (half 11, 58 -> 78, copper pyramid,
  finial), four dials radius 8 at z 68 (GORGE_WORKS.clock), brass frames and 12 brass
  marks, the hands at rest at 12 marked hubTurn = (0, z, HAND + 2 x face + minute)
  (faces +y, -y, +x, -x); worksMaterial turns them by `uHubHour` (HUB_TIME, set by
  advanceHubTime from the clock's hour, forced or not), clockwise as each face is
  seen (sign + for +y and -x). Dials and portholes NIGHT_LIT (480): a warm glow fading
  in with uNight (no lamp() lottery: they are always lit). The stack runs up through
  the roof to 97 (the tower's steam puffs moved there). The first stage on the tank
  (z 41..59) was hidden from the start straight by the gear block: raised.
  The tower is drawn in its own mesh too (LOOSE_VARIANTS null sphere): the main
  `gorgeworks` model went from ~9 350 to ~8 630 vertices (spec < 8 800).
- **Cost** (Chrome, M-series Mac, noon, 1160 x 819, mean per frame over 4 s, the branch
  before vs after, the weather not the same): machinery view (20 390, 18 190, cap 180)
  148 -> 152 calls, 717 921 -> 710 402 triangles, 8.1 -> 8.0 ms; cornice (19 150,
  17 700, cap 100) 133 -> 134 calls, 656 904 -> 648 075 triangles, 8.0 -> 8.0 ms (the
  frame rate is the screen's). +1 call for the airship's mesh, +1 for the tower's.
- **Seen in the game** (port 4328): the airship from the mouth (19 750, 18 800) and
  from the west plateau (18 400, 17 600) moving between captures 3-4 s apart, its tail
  propeller's blades turned between two zooms; at night its portholes and lantern lit;
  the clock from the start straight (19 930, 18 200, cap 180) at 9:00 (hour hand at 9)
  and 15:30 (minute hand down, hour between 3 and 4), the east face from (20 760,
  17 640) at 15:30 (right too), lit at 21:45. Captures
  docs/nuit/gorge-rouage/etape3-dirigeable-*.jpg, etape3-horloge-*.jpg,
  etape3-nuit-depart-21h45.jpg (main checkout).
- Left: the clock is hidden from the plateaus (its stage under their rim) and from
  just south of the gear block; the airship's position cannot be told by the player
  (no carnet entry); a forced hour (`H.clock.force`) freezes the airship like the rest.

## Brume du matin (the player's step 3, part 2): done

Branch: the worktree's (`worktree-agent-a580bf89a3e8c2ee8`), on top of `ile/gorge-vie`
(d6d625b). Engine only: no .py, no export (src/assets/hub/island1/ unchanged).

- **hub-mist.ts** (`GorgeMist`, GORGE_MIST, `gorgeMistAt`, `gorgeMistField`,
  `gorgeMistGeometry`; spec hub-mist.spec.ts): built from the island's points the
  first time it is wanted (the gorge's box, 9 regions), not from exported data. Per
  32 px grid point: floor (min within 192 px, blurred 96), rock (max within 32 px),
  zone (the `gorge` biome, minus tunnels/portals, smoothed; 0 over a floor above
  150..215). The sheets stand at floor + lift + thick x (k + 0.5) / n: they follow the
  river's fall (105 at the heads, 22 at the mouth), fade over 4..34 px of air above the
  rock (no cut line on the cliffs), near the camera (30..240 px), into the fog.
- **Hours** (`gorgeMistAt`): from 3:30, full 5..7:36, gone by 10 (11:12 at full
  wet); lift 0 -> 95 px and thick 72 -> 132 from 6:24; dusk 18:36..22:24 thin (6 px
  over the floor, 46 thick, 0.38 of the strength). Strength x (0.8 + 0.25 clouds +
  0.5 wet - 0.35 wind) x 2.2, at most 3 (sunny dawn 1.76, rainy 2.8).
- **Profile**: `mistSheets` 3 / 4 / 5 / 6 (phone / tablet / desktop / ultra), each
  sheet's alpha 1 - 0.15^(5 / n); 0 with the weather setting "off".
- **Cost** (Chrome, M-series Mac, 1160 x 819, 6 h, mean over 4 s, on/off alternated
  twice, GPU timer queries on the near pass): track (19 760, 18 327, cap 90) 83 -> 84
  calls, 489 869 -> 597 169 triangles, 3.4-3.5 -> 3.4-3.6 ms; floor (19 930, 18 200,
  cap 180) 102 -> 103 calls, 598 348 -> 705 648 triangles, 3.6-3.7 ms both; frame
  8.3 ms both (the screen's). Phone profile (×1.25): 65 -> 66 calls, +64 380
  triangles, 4.4-5.0 ms both (noise). Hidden the rest of the day: no draw.
- **Seen in the game** (port 4330): the floor (19 930, 18 200, cap 180) at 5:30
  (a bluish veil under the stars), 7:00 (pink, the far canyon veiled), 8:30 (lifted,
  white wisps against the upper cliffs), 10:00 (none); on the track (19 760, 18 327,
  cap 90) at 7:00 (road and kart clear); in the rain at 6:30 (dense); from the east
  rim (20 850, 17 950, cap 270: the kart's camera pitches down over the drop) at 7:00
  (the canyon full of pink mist); the biome's west edge from the desert (16 950,
  17 408, cap 90): a soft band, no edge; the phone profile at 7:00; the dusk layer
  at 20:18 (faint). Captures docs/nuit/gorge-rouage/etape3-brume-*.jpg (main
  checkout). By script: the field's numbers, the hours, the cost.
- Left: the plateaus give no good view down into the canyon (the kart's camera stays
  level until the very rim); the mist ignores props (a deck or a gear crossing a
  sheet is cut by it, softened only by the noise and the sheets' low alpha); the
  sheets' streaks show at grazing angles from inside the mist.
