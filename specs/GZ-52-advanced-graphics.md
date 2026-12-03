# GZ-52: Lit units and buildings, smoke shadows, a filmic finish, living water and fields

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Drawing only: `client/src/game/render/normals.ts` (the shape layer), `render/renderer.ts` (drawing it, spray), `render/particles.ts` (`spray`, kind 11), `render/gpu/frame.ts` (the shape texture, the smoke-shade, `ldr` and FXAA passes, the float scene), `render/gpu/shaders.ts` (`WORLD_FS`, `PART_VS`, `PART_FS`, `GROUND_FS`, `FINAL_FS`, `FXAA_FS`), `render/gpu/masks.ts` (`fieldMask`, `bakeFields`), `sim/setup.ts` (`SITE_R`, shared, unchanged), `components/game/ManualPanel.vue` |
| Numbers | `NORMAL_HEIGHT` in `render/normals.ts` (48); `FIELD_SCALE` in `render/gpu/masks.ts` (16); the rest in the shaders |

## Summary

On the graphics card, on High and Ultra:

- **Lit units and buildings.** Beside the 2D art, the page draws a second picture of the shapes: a rounded hull for
  each vehicle, a dome for each soldier, and each building's roof, walls and edges with their heights. The card
  lights the art by it:
  - the sun rounds hulls and helmets and catches roof edges by day;
  - a fire beside a tank lights the side that faces it, strongest at night;
  - the far side stays dark.
  - On High the shape picture is half size; on Ultra, full size.
- **Smoke that casts shadows.**
  - Smoke from fires throws a soft, drifting shadow on the ground and the units, away from the sun, fading at dusk
    and gone at night.
  - Each puff is darker on the side away from the sun.
  - On Ultra, thick black smoke has a dense, dark core.
- **A filmic finish.**
  - The scene is kept in high precision (a float buffer where the card has one). Bright light from fires, flares and
    lightning rolls off softly to white instead of clipping.
  - Ground beside buildings and wood edges is shaded where the sky is hidden (ambient occlusion: 8 taps on High, 12
    on Ultra).
  - The edges of the picture are smoothed (FXAA).
- **Living water and fields.**
  - Rivers move in small waves with the wind and throw a glint of sun. They are darker in the deep middle and have
    foam along the banks.
  - The reflections of fires, lamps and flares on a river bend and break on the same waves. They run out in long,
    shivering streaks along the current, more broken in rain.
  - Gusts of wind run across the wheat fields and, more softly, the open grass.
  - Vehicles driving through soaked ground, along a river bank or on a wet road throw up spray.

The game itself is unchanged: this is all drawing. Low and the plain canvas fallback draw as before.

## User story

As a player, I want the battlefield to look solid and alive: tanks lit by the fires beside them, smoke shading the
ground, water and wheat moving in the wind. I want this without the game playing any differently.

## Requirements (EARS)

- **GZ-52-R1** (State-driven) While the graphics are on High or Ultra on the graphics card, the page shall draw each vehicle, soldier and building it shows into a shape layer of surface directions and heights, and shall light the art by it from the sun and from nearby fires and lights.
- **GZ-52-R2** (State-driven) While the sun is up on High or Ultra, the graphics card shall cast a shadow from fire smoke onto the ground and units, offset away from the sun, and shall darken each puff on its side away from the sun.
- **GZ-52-R3** (Ubiquitous) On High and Ultra, the graphics card shall roll bright light off softly toward white instead of clipping it, shade the ground beside tall things and wood edges, and smooth the picture's edges.
- **GZ-52-R4** (State-driven) While the graphics are on High or Ultra, the graphics card shall move the water in waves with the wind, with a glint of sun and foam along the banks, and shall bend and stretch its reflections of fires and lights by the same waves.
- **GZ-52-R5** (State-driven) While the graphics are on High or Ultra, the graphics card shall run gusts of wind across the wheat fields and the open grass, and not across woods, towns or water.
- **GZ-52-R6** (Event-driven) When a vehicle the player can see drives through soaked ground, along a river bank or on a wet road, the page shall throw spray from its tracks or wheels; a dry vehicle throws none.
- **GZ-52-R7** (Ubiquitous) These effects shall change only the drawing, so the simulation's state is the same with them or without.
- **GZ-52-R8** (State-driven) While the graphics are on Low or the page draws without the graphics card, the page shall draw as before.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- A vehicle's shape points straight up in the middle and outward at the rim, and stands tallest in the middle
  (GZ-52-R1).
- The shaders hold:
  - the shape lighting in the world pass;
  - the smoke-shadow offset away from the sun and the self-shadow;
  - the highlight shoulder, the ambient occlusion and FXAA;
  - the wave glint and foam;
  - the field gusts (GZ-52-R1 to R5).
- The field mask marks the wheat circles and the open grass, and leaves other ground empty (GZ-52-R5).
- Spray comes from a moving vehicle on wet ground and not from a dry one, nor a parked one (GZ-52-R6).
- Drawing the shapes, the fields and the spray leaves the game's hash unchanged (GZ-52-R7).

Seen in the browser (1600×900, Intel UHD integrated graphics):

- **Fire rim.** At night, a tank beside a burning wreck is 44 to 52 levels brighter on the fire's side; its far side
  is unchanged.
- **Flare.** With the shoulder, a flare leaves no pixel clipped to white; without it, 245 pixels clip.
- **Smoke shadow.** A burning barracks darkens the ground downwind of the sun.
- **FXAA.** It softens the edges.
- **Bent reflections.** A fire on a Donets bank is mirrored in broken, rippling streaks instead of a smooth band. At
  the same moment, the bent and flat mirrors differ by 8.3 levels per pixel, against 2.2 of noise between frames. The
  reflection shivers about 40% more between frames. It costs about 0.15 to 0.35 ms when water fills the view.
- **Cost.** About +0.9 ms of GPU time per frame on High and +1.3 ms on Ultra.
- **Fallback.** Turning the graphics card off still draws the canvas fallback, with no errors (GZ-52-R8).
