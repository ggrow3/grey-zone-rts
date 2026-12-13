# GZ-65: The first zoom into a new town as smooth as the second

| Field | Value |
|---|---|
| Type | Bug |
| Status | Done |
| Component | `render/pictures.ts`, `render/houses.ts`, `render/renderer.ts`; `components/game/ManualPanel.vue` |
| Numbers | `PAINT.maxPixels`, `PAINT.maxNew` and `AHEAD` in `render/pictures.ts`; `TILE` in `render/houses.ts` |

## Summary

After GZ-64, zooming over a place already seen ran smoothly. The first zoom into a town did not. On a laptop's built-in
graphics, the first zoom into a town still averaged about 21 ms a frame, with frames of 41 to 44 ms. The same zoom over
a town seen before averaged about 12 ms, with a worst frame of 18 to 22.

GZ-64's budget counted only the script's time to paint a picture. It did not count most of the cost:

- **Raster and upload.** The graphics card rasterizes each new picture and takes it up as a texture later in the
  frame.
- **Its size.** That cost grows with the picture's pixels and with each new canvas.
- **Big tiles.** A town block was 256 world units across. Close in, one tile was a canvas of up to a million pixels.
- **Measured.** Frames that painted 1 to 3 million new pixels in 3 ms of script took 15 to 25 ms more on the card.

The fix:

- **Pixel and picture budgets.** Besides 3 ms of script, a frame may paint 400,000 pixels of new pictures (about 30
  vehicles close in) and 12 new pictures. Past either budget, a picture waits as it does past the time (GZ-64-R2).
  Blocks with no houses paint nothing, so they no longer count against the budget.
- **Smaller town tiles.** Tiles are 128 world units across. At the finest step one is 512 by 512 pixels, which fits
  in one frame's pixel budget.
- **Painting ahead.** While the view rests, the frame's spare budget paints what a zoom in under the pointer would
  show:
  - when: after 20 still frames, and only on frames that painted nothing of their own;
  - what: the buildings, the ground units and the houses;
  - how far: at every quarter octave out to four times in.
  
  A zoom into a town then finds its pictures waiting. It takes less than half a second of rest for a town of houses
  and a few dozen units.

## User story

As a player on an ordinary laptop, I want my first look into a town to be as smooth as the next, so the game never
catches when I check a new place.

## Requirements (EARS)

- **GZ-65-R1** (State-driven) While a frame has painted 400,000 pixels or 12 pictures that are not blank, the page shall leave any further new picture for a later frame, as it does once the frame's painting time is spent.
- **GZ-65-R2** (Ubiquitous) The page shall paint the houses of a town in blocks small enough that one block at the finest step fits within a frame's pixel budget.
- **GZ-65-R3** (State-driven) While the view has rested for 20 frames, the page shall use what is left of each frame's painting budget to paint the buildings, ground units and houses a zoom in under the pointer would show, step by step out to four times in.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- After 400,000 pixels, or after 12 pictures, there is no room. A missing step then waits and a held step stands in.
  A blank picture adds nothing to either count (GZ-65-R1).
- A block of houses at the finest step has no more pixels than one frame's budget. A block with no houses paints
  nothing (GZ-65-R2).
- The renderer paints ahead after drawing the frame. It does so only after `AHEAD.rest` still frames, and only on a
  frame that painted nothing of its own.
  - It paints buildings, ground units and houses, in the view a zoom about the pointer would show.
  - Its steps reach at least four times in, each at most a quarter octave from the last (GZ-65-R3).

Measured on Intel UHD graphics in the browser:
- window 1600 by 900, pixel ratio 1.5, drawn at 1.0;
- 10 minutes into a battle;
- 3 seconds of rest over a town not yet seen close, then a zoom from 1.2 to 3.75 over 31 frames, each drawn and waited
  for on the card.

The table compares that first zoom with the same zoom made again at once. The second zoom finds every picture
painted.

| Town | First zoom: mean, 90th percentile, worst | Zoom again |
|---|---|---|
| Kupiansk | 12.3, 15.3, 18.8 ms | 12.2, 13.7 ms |
| Staryi Saltiv | 15.7, 18.9, 28.4 ms | 13.6, 14.9 ms |
| Lyptsi | 17.4, 20.9, 27.7 ms | 19.8, 23.2 ms |
| Shebekino | 19.3, 24.1, 28.4 ms | 20.9, 24.9 ms |

The first zoom now costs what the second does, within the run-to-run noise of about 4 ms.

- **Without painting ahead** (the new budgets only), the first zoom into Shebekino averaged 25.2 ms against 17.7 ms
  for the second, with a worst frame of 40.3 ms against 22.5.
- **What is left is a town's own steady cost.** At 1.0, a fight in the streets with smoke and fires can take 20 to 30
  ms a frame. GZ-62's resolution governor answers that by drawing with fewer pixels.

Seen in the browser: houses, buildings and units look as before close in, with no seams at the smaller tiles' edges.
