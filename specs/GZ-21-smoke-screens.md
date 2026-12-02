# GZ-21: Smoke screens

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Simulation (`client/src/game/sim/commands.ts`, `units.ts`, `combat.ts`, `vision.ts`, `game.ts`), controller, selection panel, renderer, bot |

## Summary

A howitzer can fire a smoke round. Where it lands a cloud stands for half a minute, and whatever is on the ground
inside it is hidden from all but the closest eyes, and nearly blind itself. It works the same for both sides.

## User story

As a commander, I want to put a screen between my assault and the enemy's guns and drones, so that I can cross
open ground that would otherwise be a killing field.

## Requirements (EARS)

- **GZ-21-R1** (Event-driven) When a player orders howitzers to lay smoke on a point, the game shall have each of them that has a shell fire one smoke round at the point and then wait for orders.
- **GZ-21-R2** (Event-driven) When a smoke round lands, the game shall make a smoke cloud of radius 110 there, and shall hurt nothing.
- **GZ-21-R3** (Event-driven) When 30 seconds have passed since a smoke cloud was made, the game shall remove it.
- **GZ-21-R4** (State-driven) While a ground unit is inside a smoke cloud, the game shall let the other side see it only from within 60.
- **GZ-21-R5** (State-driven) While a ground unit is inside a smoke cloud, the game shall let it see 40 percent as far as it otherwise would.
- **GZ-21-R6** (Ubiquitous) The game shall let an aircraft be seen and see as usual whatever smoke lies below it.
- **GZ-21-R7** (State-driven) While a point is inside a smoke cloud, the game shall fire artillery on that point with the scatter of unobserved fire.
- **GZ-21-R8** (Unwanted behaviour) If a player orders smoke from rocket artillery, or from a howitzer with no shells, then the game shall fire nothing and say why.
- **GZ-21-R9** (Unwanted behaviour) If a player orders smoke from a howitzer that a teammate holds, then the game shall ignore the order for that howitzer.
- **GZ-21-R10** (Ubiquitous) The page shall offer Smoke screen as a button and on the J key for selected howitzers, and shall take the next click as the place for the cloud.
- **GZ-21-R11** (Ubiquitous) The page shall draw a smoke cloud on the map and the minimap for both sides.
- **GZ-21-R12** (Optional feature) Where the computer has a howitzer with at least three shells in range, the computer shall lay smoke short of the objective when it sends an attack column with infantry.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- Given a howitzer with 12 shells and a point 300 away, when smoke is ordered, then it has 11 shells, a cloud of radius 110 stands within 20 of the point, a squad standing there has lost no health, and the gun is idle (GZ-21-R1, GZ-21-R2).
- Given that cloud, then it is still there after 29 seconds and gone after 31 (GZ-21-R3).
- Given a squad in the open seen by an enemy squad 100 away, when smoke covers it, then the enemy no longer sees it; an enemy 50 away does (GZ-21-R4).
- Given a squad inside smoke, then its circle of sight is 40 percent of what it was (GZ-21-R5).
- Given a drone over a smoke cloud in sight of the enemy, then the enemy still sees it (GZ-21-R6).
- Given rocket artillery firing on a point its side can see, when smoke covers the point, then its salvo is laid with the unobserved scatter (GZ-21-R7).
- Given rocket artillery, or a howitzer with no shells, when smoke is ordered, then no round is fired (GZ-21-R8).
- Given a howitzer one player holds, when the other orders smoke from it, then it fires nothing (GZ-21-R9).

Seen in the browser: J and a click lay the cloud; it is drawn on the map and minimap and fades at the end
(GZ-21-R10, GZ-21-R11).

## Notes

- Smoke hides units, not buildings: a building inside a cloud can still be fired on.
- A drone that already has a target when the cloud arrives loses it, because it can no longer see it.
- GZ-21-R12 has no check of its own.
- GZ-32 adds hills: "in sight" here now also means "with no hill in between".
