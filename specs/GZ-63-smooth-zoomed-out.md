# GZ-63: Smooth when zoomed out

| Field | Value |
|---|---|
| Type | Bug |
| Status | Done |
| Component | `render/gpu/frame.ts` (the far copy of the map, the air pass), `render/gpu/shaders.ts` (`GROUND_FS`, `AIR_FS` (new), `FINAL_FS`), `render/renderer.ts` (heat haze, the far flag), `render/quality.ts`; `components/game/ManualPanel.vue` |
| Numbers | `FAR_ZOOM`, `FAR_GROUND` and `FAR_GROUND_ZOOM` in `render/quality.ts` |

## Summary

After GZ-62 a battle at the normal zoom held 60 frames a second on a laptop's built-in graphics. Zoomed out, it did
not: the wide view cost more than the close one. Three things made it so:

- **The ground was read from a map 7560 pixels across.** At a quarter zoom every screen pixel covers six of its
  texels. The ground pass read four of them, scattered across a picture of 130 MB, so the card spent the pass waiting
  on its memory.
- **Heat haze looped over every pixel.** Each fire, wreck and moving engine in view added a loop step to every pixel
  of the last pass. Zoomed out there can be 16 of them, and their shimmer there is smaller than a pixel.
- **The slow fields of the air were worked out for every pixel.** Five noise fields changed over tens to hundreds of
  map units: the cloud shadows, fog banks, the fog of war's drifting edge, its tint and the gusts over the fields.
  They were worked out per pixel, at every zoom.

The fix:

- **A far copy of the map.** The map is also kept at a third of its size, about a ninth of the memory. Below zoom
  0.4 the ground is read from it with two taps. Craters and ploughed lanes are painted into both copies.
- **The air at a quarter size.** The five fields are worked out once per frame into a picture a quarter of the
  screen's size. The last pass reads them back, smoothed. This helps at every zoom.
- **Far detail left out.** Below zoom 0.5 three things change:
  - heat haze is not drawn;
  - the shading where tall things stand beside the ground takes 4 samples instead of 8;
  - the flicker on the wheat is left out.
  None of them is bigger than a pixel there.

## User story

As a player on an ordinary laptop, I want the wide view to run as smoothly as the close one, so I can watch the whole
front and still command at once.

## Requirements (EARS)

- **GZ-63-R1** (State-driven) While the camera is zoomed out below 0.4, the page shall draw the ground from a copy of the map at most a third as wide, whose texels are no bigger than one and a quarter screen pixels at that zoom.
- **GZ-63-R2** (Ubiquitous) The page shall work out the slow fields of the air (the cloud shadows, the fog banks, the fog of war's edge and tint, and the gusts over the fields) at a quarter of the screen's size, not for every pixel.
- **GZ-63-R3** (State-driven) While the camera is zoomed out below 0.5, the page shall leave out the heat haze and the wheat's flicker, and take half the shading samples.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- The far copy is a third as wide. At zoom 0.4 on a screen of pixel ratio 1.5, a texel of it spans at most 1.25
  screen pixels. The ground shader reads it only below that zoom (GZ-63-R1).
- The last pass has no noise left of its own, except two cases: the puddles on a wet day and the opening's cloud
  deck. It reads all four air fields from the quarter-size picture, and the air shader works them out (GZ-63-R2).
- The heat haze is gathered only at or above zoom 0.5, and the last pass takes 4 shading samples when far
  (GZ-63-R3).

Measured on Intel UHD graphics in the browser:
- window 1600 by 900, pixel ratio 1.5, drawn at 1.0;
- 10 minutes into a battle;
- each frame drawn and waited for on the card, best of 12.

The card is noisy: the same frame varies by 5 ms from run to run.

| View | Before | After |
|---|---|---|
| Zoomed out (0.25) | 25 ms | 16 to 19 ms |
| Normal (1.0) | 18 ms | 14.5 ms |

The ground pass alone at zoom 0.25 went from 5.7 ms to 3.0 ms.

The wide view now costs about what the normal one does. The resolution governor (GZ-62) holds 60 frames a second there
at nearly full resolution.

Seen in the browser:
- zoomed out, the ground, roads, craters, cloud shadows and fog look as before;
- a crater stamped on the map shows in the far copy at once.
