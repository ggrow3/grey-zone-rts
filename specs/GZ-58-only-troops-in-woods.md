# GZ-58: Only troops go through woods, unless a tank has ploughed a lane

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | `client/src/game/sim/movement.ts` (`woodsStop`, `blockingWood`, the step into a wood), `sim/game.ts` (`felled`, `thickWood`, `fell`), `terrain.ts` (`onRoadAt`), `terrainCanvas.ts` and `render/gpu/frame.ts` (painting a lane), `data/modes.ts`, `components/game/ManualPanel.vue` |
| Numbers | `WOODS` in `client/src/game/data/rules.ts` |

## Summary

Woods were meant to stop vehicles (GZ-37), but a vehicle on a road through a wood could turn off the road into the
trees and then drive about inside the wood as it liked. A tank on Plow went through, but the trees it went through
stood again behind it. Now:

- **Only squads walk through woods.** No vehicle drives into standing trees: not a truck, IFV, tank, gun or robot.
  One on the road through a wood keeps to the road and its verges, 28 either side of the middle.
- **A ploughed lane stays.** A tank on Plow flattens the trees under it and 4 beyond its sides. The lane stays down
  for the rest of the battle, and any vehicle can drive it, both ways. A vehicle heading into a wood along a lane
  drives straight down it instead of going round.
- **The lane is drawn.** Torn earth with the two track ruts along it, crushed green heaped at the sides, broken
  branches, and now and then a snapped trunk pushed aside.
- **Getting out.** A vehicle caught among standing trees, because it was built beside a wood or its plough was
  lifted off the lane, drives straight out to the nearest edge, whatever its goal, and then goes round. (At first it
  could only edge outward toward its goal, and one whose goal lay across the wood was stuck there: GZ-59 found
  vehicles from factories beside woods stuck like this.)

Squads, and how woods hide and shelter them, are unchanged.

## User story

As a commander, I want woods to be impassable to armour unless engineers have cut a way through, so that a wood is a
real obstacle and a ploughed lane through it is something to plan for and to watch.

## Requirements (EARS)

- **GZ-58-R1** (Unwanted behaviour) If a ground vehicle, whether on a road or not, would drive into standing trees, then the game shall stop it at their edge, unless it is a tank in Plow posture.
- **GZ-58-R2** (Event-driven) When a tank in Plow posture drives through a wood, the game shall flatten the trees under it and 4 beyond its sides for the rest of the battle.
- **GZ-58-R3** (Ubiquitous) The game shall let any vehicle drive where trees have been flattened, and the page shall draw the flattened lane.
- **GZ-58-R4** (Unwanted behaviour) If a ground vehicle on the move is among standing trees, then the game shall drive it straight out to the nearest edge of the wood before it goes on to its goal, unless it is a tank in Plow posture.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- An IFV on the road through a wood, sent to a point among the trees off the road, stays out of the trees; a squad
  sent the same way gets there (GZ-58-R1).
- A tank on Plow crosses a wood and flattens it; an IFV and a tank not ploughing then drive back along the lane,
  through the wood and never into standing trees; the same ploughing in another game flattens the same squares
  (GZ-58-R2, R3).
- An IFV built in the middle of a wood and sent across it drives out to the edge, never goes back among the trees,
  and gets to its goal (GZ-58-R4).
- The first two checks fail on the build before this change.
- An IFV sent across a wood goes round it (GZ-37-R1); a squad walks through it (GZ-37-R2); a tank on Plow goes
  through it (GZ-37-R3).

Seen in the browser (GZ-58-R3): the lane a ploughing tank leaves through a wood near Kharkiv.
