# GZ-56: Towns, houses and buildings drawn finer

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | `client/src/game/render/houses.ts` (new), `render/ground.ts` (`paintTowns` records each house), `render/buildings.ts` (`grit` and the detail on each building), `render/structures.ts` (the civilian buildings, windows), `render/renderer.ts`, `render/normals.ts` |
| Numbers | `HOUSE_ZOOM`, `TILE`, `KEEP` and `MAX_SCALE` in `render/houses.ts` |

## Summary

Up close the towns were a blur: every house was baked into the map picture once, at one pixel a unit, and scaled up
with the camera. Buildings were flat boxes. This change draws them finer:

- **Sharp houses close up.** From zoom 1.2 (the battle now opens at 1.5, see GZ-57) each house in view is painted
  again over the map at the screen's own pixels, half as fine again on High, up to 4 pixels a unit. Houses are
  painted a square of the map at a time and the last 32 squares are kept, so panning does not repaint them.
  - Pitched roofs have a lit and a shaded side, courses of tiles, a ridge, a chimney, and solar panels on some.
  - Flat city roofs have a parapet, a stair tower, vents and a dish.
  - The south wall shows its windows. Parks have trees.
  - In the light pass each house has its roof shape, so the sun falls on it as on a real roof.
- **Military buildings.** Every one has a fine grit over its roof and walls, and more of its own detail:
  - the headquarters a ramp, a blast door, vents and guy wires;
  - the barracks doors and stove pipes;
  - the drone works a hazard-striped door and blinking pad lights;
  - the armour plant glazing and a stack;
  - the artillery depot brass fuzes under a camouflage net;
  - the silo roof seams; the aid post guy ropes.
- **Civilian buildings.**
  - Apartments: a parapet, stair towers, air conditioners and dishes.
  - The hospital: its cross, a helipad and a plant room.
  - The school: a sports ground and a pitched red roof.
  - The power plant: a fenced substation with busbars and transformers.
  - The market: a hall with striped awnings and stalls.
  - On High, apartments, the hospital, the school, the market, barracks and power plants show window panes on
    their south walls.

The game is unchanged: this is drawing only.

## User story

As a player, I want towns and buildings to look like real places when I zoom in, so the fight for a town feels like
a fight for streets and houses.

## Requirements (EARS)

- **GZ-56-R1** (State-driven) While the camera is at zoom 1.2 or closer, the page shall draw each house in view at the pixels of the screen, half as fine again on High or Ultra, at most 4 pixels a unit.
- **GZ-56-R2** (Ubiquitous) The page shall keep a record of every house it paints into a town, to draw it again close up.
- **GZ-56-R3** (Ubiquitous) The page shall draw each military and civilian building with the detail of its kind, and on High or Ultra the windows of the buildings that have them.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- At zoom 2 a house is painted at 2.5 pixels a unit on High and 2 on Low; at the closest zoom on a screen of pixel
  ratio 2 it stops at 4. Sharp houses start before the opening zoom (GZ-56-R1).
- The houses recorded for a map are the ones it was given (GZ-56-R2).

Seen in the browser (GZ-56-R1, R3): Kharkiv's houses sharp at zoom 2.5; every military building on a test sheet;
apartments, the hospital, the school, the market and the power plant in the game.
