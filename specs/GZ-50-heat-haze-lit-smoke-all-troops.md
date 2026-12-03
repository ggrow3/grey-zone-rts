# GZ-50: Heat haze, smoke lit from below, and an "All troops" button

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Drawing: `client/src/game/render/heat.ts` (the hot spots), `render/renderer.ts`, `render/gpu/shaders.ts` (the haze in the final pass, the lit smoke in the particle pass). Controls: `client/src/game/troops.ts` (`fieldTroops`), `game/controller.ts` (`selectTroops`), `components/game/TopBar.vue`, `views/GameView.vue`, `components/game/ManualPanel.vue` |
| Numbers | `HEAT` in `render/heat.ts` (at most 24 hot spots; a blast 2.2 times its radius; a burning building 1.6 times its size at 0.75; a burning wreck 46 at 0.8; a moving vehicle's engine 1.5 times its size at 0.45) |

## Summary

- **Heat haze.** On High and Ultra (before: Ultra only), the picture shimmers in the hot air over blasts, burning
  buildings and burning wrecks, and now over the engine deck at the back of every vehicle on the move. The shimmer
  rises in a plume above its source, waving as it climbs, and is stronger than before. Only what the player can see
  shimmers: their own vehicles, and enemy ones they have in sight.
- **Smoke lit from below.** On the graphics card, smoke rising from a fire glows orange on its underside, where the
  flames light it: brighter at night. Only the warm light of fire does it, so headlights and white flares do not.
- **All troops.** A button in the top bar selects every soldier and vehicle the player has on the ground, wherever it
  is. Drones and aircraft stay out (the ` key still takes the whole army, drones too), and so do squads sheltering in
  buildings, which an order would pull out; the message says how many were left in buildings. The button is not
  shown when watching the bots or a replay.

## User story

As a player, I want the air to shimmer over fires and engines and the smoke to glow from the fire beneath it, so the
battle looks hot, and I want one click to take all my troops, so I can move the whole ground army at once.

## Requirements (EARS)

- **GZ-50-R1** (State-driven) While the graphics are on High or Ultra, the page shall bend the picture in a rising shimmer over blasts, burning buildings, burning wrecks and the engines of vehicles on the move, at most 24 at once.
- **GZ-50-R2** (Ubiquitous) The heat haze shall show only what the player can see: their own vehicles, enemy vehicles in sight, and buildings they know.
- **GZ-50-R3** (State-driven) While smoke rises over a fire, the graphics card shall light the smoke's underside orange by the fire's warm light, brighter at night.
- **GZ-50-R4** (Event-driven) When the player presses the "All troops" button, the game shall select every unit of theirs on the ground that takes orders, leaving out drones, aircraft and squads in buildings.
- **GZ-50-R5** (Ubiquitous) The heat haze and the lit smoke shall change only the drawing, so the simulation's state is the same with them or without.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- A burning building, a burning wreck and a moving tank each give a hot spot, a parked tank gives none, an enemy tank
  out of sight gives none, and many fires give at most 24 (GZ-50-R1, R2).
- The particle shader reads the light below each puff and only its warm part (GZ-50-R3).
- "All troops" picks squads and vehicles, and leaves out drones and the squads in buildings (GZ-50-R4).
- Working out the hot spots leaves the game's hash unchanged (GZ-50-R5).

Seen in the browser:

- a burning barracks with its smoke lit orange from below; 13 units selected at the start, with 3 squads left in
  their buildings (GZ-50-R3, R4).
