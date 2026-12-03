# GZ-42: Graphics on the graphics card

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Drawing only: `client/src/game/render/gpu/` (WebGL2: `frame.ts`, `shaders.ts`, `masks.ts`, `gl.ts`, `camera.ts`), `render/sun.ts`, `render/quality.ts`, `render/renderer.ts`, `render/particles.ts`; `desktop/main.js` asks for the fast graphics card. The simulation is not touched |
| Numbers | `sunAt` in `render/sun.ts`; the particle caps in `Renderer.render`; `pickCamera` and `videoNoise` in `render/gpu/camera.ts` |

## Summary

On a machine with WebGL2 (almost every browser and the desktop app), the graphics card now composes the frame. The
top-down art is unchanged, drawn by the same code into an off-screen picture. The card lays that picture over a lit
ground and adds the light, the weather, the fog of war and the after-effects in one pass a frame, at a fixed cost
for each pixel on screen.

What it adds:

- **The sun:**
  - it crosses the sky over the day, and its light warms at dawn and dusk;
  - the hills are lit by their slope;
  - units, aircraft, buildings, trees and hills cast shadows that swing and stretch with the hour;
  - a cool moon lights the night.
- **Weather on the ground:** rain wets the ground and leaves puddles that ripple, and snow lies thicker in the open
  than on the roads. Vehicles leave ruts in mud that fade over three minutes.
- **Blasts:**
  - a flash of light on the ground;
  - a rolling fireball;
  - glowing sparks and embers, with up to eight times as many;
  - bloom round anything bright;
  - for big blasts, a shock wave that bends the picture;
  - on Ultra, heat shimmer over fires and wrecks.
- **The piloted drone's camera:**
  - daylight, thermal (white-hot, from a heat picture of units, engines and fires) or night vision;
  - analogue snow and tearing near enemy jammers and at the edge of the link;
  - a slight fisheye in an FPV dive.

Without WebGL2, or if the card's context is lost, the game draws on the 2D canvas exactly as before.

## User story

As a player, I want the battlefield to look alive (light, weather, blasts and the drone's own camera) without the
game slowing down, so that the war reads at a glance on any machine.

## Requirements (EARS)

- **GZ-42-R1** (Optional feature) Where the browser offers WebGL2 and the player has not turned it off, the page shall compose each frame on the graphics card: the 2D art over a lit ground, then the light, fog of war, weather and after-effects.
- **GZ-42-R2** (Unwanted behaviour) If the browser has no WebGL2, the player turns the graphics card off (`?gpu=0`, or `gz.gpu(false)` in the console), or the card's context is lost, then the page shall draw on the 2D canvas alone, and the game shall go on.
- **GZ-42-R3** (Ubiquitous) The page shall move the sun with the game's day cycle:
  - it rises in the east, stands in the south at noon and sets in the west;
  - shadows are long and the light warm at dawn and dusk, and shadows are short and the light white at noon;
  - at night there is a faint, cool moonlight.
- **GZ-42-R4** (Ubiquitous) The page shall cast the shadows of units, aircraft and buildings away from the sun, longer when it is low. On the graphics card it shall also cast the shadows of hills and woods, and light the hills by their slope.
- **GZ-42-R5** (State-driven) While the ground is wet, the graphics card shall darken it and show puddles, with rings while it rains. While snow lies, it shall cover the open ground first and the roads last. While the ground is soft, the page shall draw ruts behind moving vehicles that fade over three minutes.
- **GZ-42-R6** (Event-driven) When a blast goes off and the graphics card is drawing, the page shall:
  - flash light on the ground round it;
  - draw a fireball, sparks and embers;
  - make bright things bloom;
  - on High or Ultra, for a blast of radius 22 or more, send a shock wave through the picture;
  - on Ultra, add heat shimmer over fires and wrecks.
- **GZ-42-R7** (State-driven) While the player pilots a drone and the graphics card is drawing, the page shall show the drone camera's picture:
  - by day, daylight;
  - after dark, thermal if the side has the thermal upgrade, and night vision if it has not;
  - the C key cycles auto, daylight, thermal and night vision, and thermal without the upgrade falls back to night vision or daylight.
- **GZ-42-R8** (State-driven) While the player pilots a drone, the page shall break up its video with snow, rolling bars and tearing:
  - growing from 1.6 times an enemy jammer's radius inward;
  - growing past 72% of the operator's reach;
  - a little always on an FPV;
  - and a slight fisheye in an FPV's dive.
- **GZ-42-R9** (Ubiquitous) The page shall hold the particles under a cap: 700 on the 2D canvas, 3,000 on the graphics card on High and 6,000 on Ultra. On the graphics card, blasts shall throw three (High) or six (Ultra) times the sparks and embers.
- **GZ-42-R10** (Ubiquitous) The graphics setting shall cycle Low, High and Ultra and be kept between games. The developer overlay (F9) shall show which renderer drew the frame, the graphics card's name, the card's time a frame and the particle cap.
- **GZ-42-R11** (Ubiquitous) The drawing code, the graphics card folder included, shall use its own random sources and never Math.random or the game's dice, so the simulation's state is the same with the graphics card on or off.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- With no WebGL2, no graphics card frame is made (GZ-42-R2).
- The sun's shadows point west at dawn, north at noon and east at dusk. They are more than twice as long low as at
  noon. The light is gold low and white at noon, and the night is cool and dark (GZ-42-R3).
- The camera picks daylight by day, and thermal or night vision after dark by the upgrade. Thermal without the
  upgrade falls back (GZ-42-R7).
- The video is clean next to the operator, and broken up at 95% of the reach and at half a jammer's radius. An FPV
  always has some snow (GZ-42-R8).
- The particles stay under a cap of 200 through 100 blasts. The graphics card's blasts throw more. `pack` writes the
  particles in view and none outside it (GZ-42-R9).
- No file under `render/`, `render/gpu/` included, uses Math.random or `g.rng` (GZ-42-R11; also `npm run validate`).

Seen in the browser:

- the lit ground, shadows through the day, rain, puddles, snow, ruts, blasts, the shock wave and bloom (GZ-42-R1, R4
  to R6);
- the camera modes and the video breaking up (GZ-42-R7, R8);
- the F9 overlay (GZ-42-R10);
- a lost context falling back to the 2D canvas (GZ-42-R2).
