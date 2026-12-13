# GZ-62: Snappy on a laptop's built-in graphics

| Field | Value |
|---|---|
| Type | Bug |
| Status | Done |
| Component | `render/resolution.ts` (new), `render/renderer.ts` (`renderGpu`, `drawNormals`), `render/gpu/frame.ts` (the card's timer), `render/structures.ts` (painted bodies), `render/vehicles.ts`; `components/game/ManualPanel.vue` |
| Numbers | `RES_STEPS` and `RES_TUNE` in `render/resolution.ts`; `BODY_PIXELS` and `bodyScale` in `render/structures.ts` |

## Summary

On a laptop with Intel UHD graphics and a screen of pixel ratio 1.5, a battle ran at 10 to 20 frames a second, with
stalls of up to half a second, so every click and scroll felt late. The game logic was not the cause: it took 0.6 ms
a tick. Each frame was taken up by drawing:

- **The battlefield was drawn at the screen's full resolution.** On a 1600 by 900 window that is 2400 by 990 pixels,
  through a dozen passes on the graphics card.
- **The vehicle drawing left the browser's costly smoothing on.** Every vehicle picture was drawn with the high-quality
  filter for shrinking pictures. It stayed on the battlefield canvas for everything drawn after: houses, soldiers and
  effects.
- **Every building was drawn stroke by stroke, every frame.** That meant roof, walls, art and rims; about 75 buildings
  were in a wide view.

The fix:

- **Resolution that follows the card.** The battlefield is drawn at the resolution the card keeps up with.
  - It starts at one render pixel per screen point.
  - It steps down, as far as 0.6, when frames run late.
  - It steps up, as far as the screen's own pixel ratio, while the card has room.
  - It reads the card's own timer where the browser offers one, and the time between frames always.
  - A step up that makes frames late is not tried again for a minute, so the picture does not flicker between two
    sizes.
  - The top bar, panels, selection and orders are drawn on their own canvas and stay sharp.
- **Plain smoothing.** Pictures are drawn with the browser's plain filter. They are painted half as fine again as
  they are shown, so they stay sharp.
- **Buildings painted once.** A finished building that does not move is painted into a picture at the zoom it is seen
  at, in steps of the square root of two, and drawn from it after. Pictures hold at most 24 million pixels together;
  the least recently drawn go first. What changes stays live: the shadow (it follows the sun), flags, damage and
  smoke, the label and the health bar. The radar, the drone works and the power plant animate and are drawn live as
  before.

## User story

As a player on an ordinary laptop, I want the battle to run smoothly and answer my clicks at once, so I can command
in real time.

## Requirements (EARS)

- **GZ-62-R1** (State-driven) While the graphics card takes longer than a frame at 60 a second, the page shall draw the battlefield with fewer pixels, down to 0.6 per screen point, and while it has room, with more, up to the screen's pixel ratio.
- **GZ-62-R2** (Unwanted behaviour) If a step up in resolution makes frames late, then the page shall step back down and not try that step again for a minute.
- **GZ-62-R3** (Ubiquitous) The page shall draw a finished building that does not move from a picture painted at least a quarter finer than it is shown, at most 1024 pixels across, and draw its shadow, flag, damage, label and health live.
- **GZ-62-R4** (Ubiquitous) The page shall draw the battlefield's pictures with the browser's plain smoothing.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- A card that needs 31 ms a frame at full size settles at 0.7. One that needs 4 ms climbs to the screen's 1.5. A
  screen of pixel ratio 1 is never drawn finer than 1. Without the card's timer it still settles. A hidden tab moves
  nothing (GZ-62-R1).
- A card whose timer misses the 2D drawing steps up, misses frames and steps back, at most twice in two minutes
  (GZ-62-R2).
- Buildings are painted in at most 12 steps from zoomed out to close up, never coarser than 1.25 times what is shown
  and never over 1024 pixels. A trench's picture has room for its zigzag (GZ-62-R3).
- No file in `render/` sets the high or medium smoothing filter (GZ-62-R4).

Measured on Intel UHD graphics, window 1600 by 900 at pixel ratio 1.5, 10 minutes into a battle, each frame drawn
and waited for on the card:

| View | Before, full size | After, full size | After, at 1.0 | After, at 0.8 |
|---|---|---|---|---|
| Zoomed out (0.3) | 55 ms | 30 ms | 19.5 ms | 16 ms |
| Normal (1.0) | 48 ms | 27 ms | 14.6 ms | 11.8 ms |
| Close (2.0) | not measured this way | 25 ms | 14.7 ms | 12 ms |

Seen in the browser: the headquarters, armour plant, radar, apartments and school look the same with the painted
pictures on and off.
