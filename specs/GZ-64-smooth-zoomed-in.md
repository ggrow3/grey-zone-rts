# GZ-64: Smooth when zoomed in close

| Field | Value |
|---|---|
| Type | Bug |
| Status | Done |
| Component | `render/pictures.ts` (new), `render/structures.ts` (bodies), `render/vehicles.ts` and `render/soldiers.ts` (sprites), `render/houses.ts` (town tiles), `render/units.ts`, `render/renderer.ts`; `components/game/ManualPanel.vue` |
| Numbers | `PAINT.budget` in `render/pictures.ts`; the pixel limits of each cache |

## Summary

Holding still close in, the battle ran inside a 60 fps frame. Zooming in stuttered. Every building, vehicle, soldier
and town block is drawn from a picture painted once for the zoom it is seen at, in steps. Zooming in crosses those
steps, and each one wanted every picture in view painted again on the same frame. On a laptop's built-in graphics the
first zoom into a place took up to 74 ms a frame. Two things made it worse:

- **Too many pixels.** Vehicles, soldiers and houses were painted for the screen's own pixel ratio. Since GZ-62 the
  battlefield is often drawn at fewer pixels than that. On a screen of ratio 1.5 drawn at 1.0, each picture had 2.25
  times the pixels it needed, both to paint and to draw.
- **Pictures that did not stay painted.** The houses kept 32 town blocks and the vehicles 1,200 pictures, then threw
  everything away. So zooming over the same place could paint it all again.

The fix:

- **Painted for the pixels drawn.** Pictures are painted for the resolution the battlefield is drawn at. When GZ-62
  sharpens it, they are painted finer.
- **A painting budget.** Each frame may spend 3 ms painting new pictures. A picture that does not fit waits its turn.
  The nearest step already painted stands in for it, a frame or two softer or finer. With no step at all:
  - a building is drawn stroke by stroke this once;
  - the houses baked into the map show until the block is painted;
  - a vehicle or soldier is painted anyway, since it cannot be drawn without its picture.
- **Kept by size.** Each kind of picture is kept up to a number of pixels, and the least recently drawn go first:
  - buildings, 24 million;
  - vehicles, 32 million;
  - town blocks, 33 million;
  - soldiers, 16 million.

## User story

As a player on an ordinary laptop, I want zooming in on a fight to stay smooth, so I can look closely without the game
catching.

## Requirements (EARS)

- **GZ-64-R1** (Ubiquitous) The page shall paint the pictures of buildings, vehicles, soldiers and houses for the pixels the battlefield is drawn at, not for the screen's own pixel ratio.
- **GZ-64-R2** (State-driven) While a frame's time for painting new pictures is spent, the page shall draw a picture not yet painted at its zoom step from the nearest step already painted, and with none, draw a building or a town block without its picture.
- **GZ-64-R3** (Ubiquitous) The page shall keep each kind of picture up to a fixed number of pixels, dropping the least recently drawn first.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- The renderer paints for the resolution it draws at. Vehicles, soldiers and houses are given that, not the screen's
  pixel ratio. On a screen of 1.5 drawn at 1.0, a vehicle at zoom 2.5 is painted with under half the pixels it was
  (GZ-64-R1).
- With time left, a missing step is painted and its time counted. With the time spent:
  - the nearest step held stands in, the finer on a tie;
  - a building or town block with no step held is skipped;
  - a sprite is painted regardless (GZ-64-R2).
- Past its pixel limit a cache drops the least recently drawn picture. A dropped step no longer stands in
  (GZ-64-R3).

Measured on Intel UHD graphics in the browser:
- window 1600 by 900, pixel ratio 1.5, drawn at 1.0;
- 10 minutes into a battle;
- zooming from 1 to 3.75 over 41 frames, each drawn and waited for on the card.

| First zoom into | Before: mean, 90th percentile, worst | After |
|---|---|---|
| The enemy headquarters | 21.8, 28.1, 32.1 ms | 10.6, 12.0, 16.6 ms |
| A town | 27.8, 42.4, 74.5 ms | 14.5, 25.4, 29.7 ms |
| The same place again | 22.0, 29.4, 33.5 ms | 8.8, 9.7, 11.7 ms |

Holding still at the closest zoom in a fight with smoke, blasts and tracers takes 12 ms a frame at 1.0.

Seen in the browser: vehicles, soldiers, buildings and the houses of a town look as before close up.
