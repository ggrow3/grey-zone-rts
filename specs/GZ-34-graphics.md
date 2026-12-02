# GZ-34: Better-looking graphics in the same map style

| Field | Value |
|---|---|
| Type | Story |
| Status | In progress |
| Component | Drawing only: `client/src/game/terrainCanvas.ts`, `client/src/game/render/*.ts` |

## Summary

The game keeps its military-map look but is drawn with more care.

The ground has texture and light: fields at angles with hedgerows, woods lit from the north-west, rivers in their
banks, roads with edges, railways with sleepers, towns as blocks of buildings, and hills shaded with contours.
Units, buildings, combat effects, night and weather follow in later batches.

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

## Acceptance criteria

- `npm run sim:check -- --compare` against a digest saved on main reports that the digests match (GZ-34-R1).
- Seen in the browser, with before and after screenshots of the base, a town close up and a hill (GZ-34-R2 to
  GZ-34-R8).
- Frame time in the browser (the frame finished by reading a pixel back, 60 frames, a 1024×531 view, 4 minutes into
  a computer-vs-computer skirmish):

  | Zoom | Before (ms) | After (ms) |
  |---|---|---|
  | 0.4 | 33.4 | 34.0 |
  | 1 | 7.5 | 6.4 |
  | 2.5 | 15.5 | 16.5 |

## Notes

- The ground is painted once when the map loads, so its detail costs nothing per frame. The close-up grain is one
  pattern fill.
- `window.gz.frame(n)` (development builds only) draws n frames and returns the average milliseconds, for timing.
