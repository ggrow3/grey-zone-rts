# GZ-4: Squads carry drones

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Simulation (`client/src/game/sim/commands.ts`, `units.ts`), selection panel, controller |

## Summary

A drone that lands beside an infantry squad rides on it. A player can stow drones on purpose: they stay aboard at
full charge, out of reach, until the squad launches them.

## User story

As a commander, I want to march a squad forward with its drones aboard, so that they arrive with full batteries
and the enemy does not see them coming.

## Requirements (EARS)

- **GZ-4-R1** (Event-driven) When a player orders an airborne battery drone to stow and it has a place to land, the game shall accept the order and fly the drone there.
- **GZ-4-R2** (Unwanted behaviour) If a player orders a drone to stow that is not airborne or has no place to land, then the game shall ignore the order for that drone and leave it as it is.
- **GZ-4-R3** (Event-driven) When an airborne drone lands beside an infantry squad, the game shall put it aboard that squad, and shall mark it stowed only if it was ordered to stow.
- **GZ-4-R4** (State-driven) While a drone is aboard a squad, the game shall move it with the squad.
- **GZ-4-R5** (State-driven) While a stowed drone is aboard a squad, the game shall keep it aboard as time passes and when its battery swap ends.
- **GZ-4-R6** (Event-driven) When the battery swap ends for a drone that is aboard a squad and not stowed, the game shall put it back in the air, unless snow is keeping small quads on the ground.
- **GZ-4-R7** (Event-driven) When a player orders the drones aboard a squad to launch, the game shall accept the order and put each of them in the air, not stowed, with at least a quarter of its flight time.
- **GZ-4-R8** (Unwanted behaviour) If a player orders a launch for a drone that is not aboard a squad, then the game shall say there is no carried drone to launch and leave the drone where it is.
- **GZ-4-R9** (State-driven) While a drone is aboard a squad, the game shall keep guns, jammers and nets from acting on it.
- **GZ-4-R10** (Unwanted behaviour) If the squad that carries a drone is destroyed, then the game shall put the drone off the squad where it fell, no longer stowed, to fly again once its battery swap has ended.
- **GZ-4-R11** (Ubiquitous) The page shall show the number of drones aboard beside each carrying squad.
- **GZ-4-R12** (Ubiquitous) The page shall offer Stow and Launch as buttons and on the I key.

## Acceptance criteria

- Given an airborne FPV, when it is ordered to stow, then it flies to a squad, lands, and is aboard and stowed (GZ-4-R1, GZ-4-R3).
- Given a landed drone, when it is ordered to stow, then nothing about it changes (GZ-4-R2).
- Given a stowed drone, when a minute passes and its squad moves, then it is still aboard, at the squad's position, with a full battery (GZ-4-R4, GZ-4-R5, GZ-3-R4).
- Given a drone that landed on a squad by itself, when its swap ends, then it is airborne again (GZ-4-R6).
- Given a squad with a stowed drone, when launch is ordered, then the drone is airborne with at least a quarter of its flight time (GZ-4-R7).
- Given a drone landed at the works, when a launch names it, then it stays landed (GZ-4-R8).
- Given a carrying squad, when it is destroyed, then its drone is no longer aboard and not stowed (GZ-4-R10).

All are run by `npm run spec:check` in `client/`.

## Notes

- GZ-4-R9 holds because every weapon, jammer and net skips a landed drone. It has no check of its own.
