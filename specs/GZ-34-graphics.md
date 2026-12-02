# GZ-34: Better-looking graphics in the same map style

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Drawing only: `client/src/game/terrainCanvas.ts`, `client/src/game/render/*.ts` |

## Summary

The game keeps its military-map look but is drawn with more care.

The ground has texture and light: fields at angles with hedgerows, woods lit from the north-west, rivers in their
banks, roads with edges, railways with sleepers, towns as blocks of buildings, and hills shaded with contours.
Units have soft shadows, light and rims; buildings show damage; explosions throw fire, sparks, debris and smoke; night is dark with real lights; rain, snow and fog fall in layers. A Low setting turns the extras off.

Drawing never changes the game. The simulation's digest is the same before and after.

## User story

As a player, I want the battlefield to look like a place, so that the game is good to look at as well as to play, and
I can still read it at a glance.

## Requirements (EARS)

### Drawing does not change the game

- **GZ-34-R1** (Ubiquitous) The game shall run the same simulation, to the same digest, whatever the drawing does.

### The ground

- **GZ-34-R2** (Ubiquitous) The page shall draw fields as patches at small angles with furrows and some hedgerows, and lay a grain over the whole map.
- **GZ-34-R3** (Ubiquitous) The page shall draw woods as layered crowns with a shadow to the south-east and light on the north-west.
- **GZ-34-R4** (Ubiquitous) The page shall draw rivers and reservoirs inside a bank, with a deep channel and light on the water.
- **GZ-34-R5** (Ubiquitous) The page shall draw roads with dark edges, paved and dirt roads differently, and railways with sleepers.
- **GZ-34-R6** (Ubiquitous) The page shall draw towns as blocks of buildings with roofs and shadows, with streets between them.
- **GZ-34-R7** (Ubiquitous) The page shall draw hills lit from the north-west, shaded to the south-east, with three contours.
- **GZ-34-R8** (State-driven) While the view is zoomed in past 1.3, the page shall lay a sharp grain over the ground that moves with the map.

### Units and buildings

- **GZ-34-R9** (Ubiquitous) The page shall draw each unit with a soft shadow, a dark rim under its side's edge colour, and light from the north-west whichever way it faces.
- **GZ-34-R10** (Ubiquitous) The page shall mark a selected unit or building with a faint ring and four brackets in its side's colour that turn slowly.
- **GZ-34-R11** (Ubiquitous) The page shall draw health bars framed and split into segments.
- **GZ-34-R12** (Ubiquitous) The page shall draw a building with a soft footprint shadow and a roof shaded from the north-west, with scaffolding while it is being built, cracks and thin smoke below two-thirds health, and flames and thick smoke below one-third.
- **GZ-34-R13** (State-driven) While a vehicle drives off the road, the page shall draw dust behind it.

### Combat effects

- **GZ-34-R14** (Event-driven) When something explodes, the page shall draw a flash, a fireball, sparks, flying debris and a column of smoke that drifts with the wind for four to six seconds.
- **GZ-34-R15** (Event-driven) When a round strikes the ground, the page shall throw up dirt, a spark and a little dust.
- **GZ-34-R16** (Event-driven) When a gun fires, the page shall draw a flash at its muzzle and a glowing tracer.
- **GZ-34-R17** (State-driven) While a wreck is under 20 seconds old, the page shall draw it burning and smoking, and smouldering until 40 seconds.
- **GZ-34-R18** (Ubiquitous) The page shall draw scorch marks with ragged edges and thrown clods.
- **GZ-34-R19** (Ubiquitous) The page shall keep at most 700 particles at once, letting smoke go first, and shake the view less the farther it is zoomed out.

### Light and weather

- **GZ-34-R20** (Ubiquitous) The page shall tint ground the player's side does not see a cool grey, and the hill shadows with it.
- **GZ-34-R21** (State-driven) While it is the last minute before night, the page shall warm the light; while it is the first forty seconds of day, cool it.
- **GZ-34-R22** (State-driven) While it is night, the page shall darken the view and let light through where fires burn, things explode, guns fire, buildings stand and vehicles drive, with the edges of the view darker still.
- **GZ-34-R23** (State-driven) While it rains, the page shall draw rain in three layers and drops landing; while it snows, flakes at three depths that drift; while there is fog, banks that drift over the map.
- **GZ-34-R24** (State-driven) While the day is clear, the page shall slide faint cloud shadows over the ground.
- **GZ-34-R25** (Ubiquitous) The page shall offer a High and a Low graphics setting in the menu, kept in the browser between games; Low shall leave out the particles, the lights at night, the weather layers, the cloud shadows, the close-up grain and the dust.

## Acceptance criteria

- `npm run sim:check -- --compare` against a digest saved on main reports that the digests match (GZ-34-R1).
- `npm run validate` finds no `Math.random` and no `g.rng` in the drawing code (`render/`, `terrainCanvas.ts`)
  (GZ-34-R1).
- Seen in the browser, with before and after screenshots of the base, a town close up and a hill (GZ-34-R2 to
  GZ-34-R8).
- Script time to draw a frame in the browser (120 frames, a 1024×531 view, 4 minutes into a computer-vs-computer
  skirmish, clear day):

  | Zoom | Main (ms) | Batch 1 (ms) | Batch 2 (ms) |
  |---|---|---|---|
  | 0.4 | 0.53 | 0.62 | 0.78 |
  | 1 | 0.39 | 0.46 | 0.56 |
  | 2.5 | 0.36 | 0.42 | 0.56 |

  With 690 particles on screen at once (batch 3), a frame takes 0.98 ms of script. At night with two explosions burning (batch 4), 1.05 ms on High and 0.64 ms on Low.

## Notes

- The ground is painted once when the map loads, so its detail costs nothing per frame. The close-up grain is one
  pattern fill.
- `window.gz.frame(n)` (development builds only) draws n frames and returns the average script milliseconds;
  `window.gz.fps(ms)` counts the frames the running game shows. Timing by reading pixels back was dropped: repeated
  read-backs move the canvas off the GPU and made every later frame look slow.
- The skirmish is not seeded the same each time, so the scenes differ a little between columns.
