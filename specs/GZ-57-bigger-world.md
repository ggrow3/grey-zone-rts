# GZ-57: A bigger world: everything drawn half as large again

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | `client/src/game/zoom.ts` (new), `controller.ts` (the opening zoom, the wheel, the pilot's view), `cinema/director.ts` (shots), `views/GameView.vue`, `terrainCanvas.ts` (`res`), `render/renderer.ts`, `render/gpu/frame.ts` (`buildGround`), `render/houses.ts` |
| Numbers | `ZOOM` in `client/src/game/zoom.ts` |

## Summary

Everything on the battlefield is drawn half as large again: troops, vehicles, drones, buildings, towns, houses,
woods, roads and rivers, all in the same proportion to each other. Drawing everything bigger in proportion is the
same as bringing the camera half as close again, so that is how it is done:

- **The battle opens half as close.** The opening zoom is 1.5. The scale bar still reads 1.0x there.
- **The wheel goes further in.** The closest zoom is 3.75, half as close again as the 2.5 it was. The farthest is
  0.25 as before, so the whole front still fits on the screen.
- **Cutscenes keep their framing.** The briefing's descent, the settle on the headquarters and the moments are all
  half as close again. The overview from above the clouds is not.
- **A sharper map.** On High and Ultra the map is painted at 1.5 pixels a unit, so fields, woods, roads and towns
  stay sharp at the closer view. On the graphics card it is limited to the largest texture the card can hold.
- **Sharper houses at the closest zoom.** A house can be painted at up to 4 pixels a unit (GZ-56).

The game is unchanged: distances, ranges, speeds and the map are the same. Only the camera is closer.

## User story

As a player, I want everything on the battlefield bigger on my screen, in proportion, so I can see the troops,
vehicles, towns and houses without squinting.

## Requirements (EARS)

- **GZ-57-R1** (Event-driven) When a battle starts, the page shall show the battlefield at zoom 1.5, half as large again as before.
- **GZ-57-R2** (Ubiquitous) The page shall let the player zoom out to 0.25 and in to 3.75, and frame each cutscene shot half as close again as before, except the overview.
- **GZ-57-R3** (Ubiquitous) The game shall play the same whatever the zoom.
- **GZ-57-R4** (State-driven) While the graphics are on High or Ultra, the page shall paint the map at 1.5 pixels a unit.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- The opening zoom is 1.5, the wheel goes from 0.25 to 3.75, a cutscene shot at 1.6 plays at 2.4, the overview stays
  at 0.25, and a shot never goes past 3.75 (GZ-57-R1, R2).
- The briefing's descent ends at 1.43 and the settle on the headquarters at 1.5 (GZ-45-R1); a moment eases back to
  where the player had it (GZ-45-R5).
- Two runs of the same game are alike (GZ-57-R3).

Seen in the browser (GZ-57-R1, R4): a quick battle opens at zoom 1.5 on a map painted at 1.5 pixels a unit.
