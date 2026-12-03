# GZ-3: Drone batteries and charging

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Simulation (`client/src/game/sim/units.ts`, `game.ts`) |
| Numbers | `endurance` and `recharge` in `client/src/game/data/units.ts`, `SQUAD_SWAP` in `data/rules.ts` |

## Summary

Every multirotor flies on a battery. It drains in the air, the drone flies to land when a quarter is left, and a
landed drone swaps its battery: at the works in the full time, beside an infantry squad in half.

## User story

As a commander, I want drones to need a place to land and a squad to tend them, so that keeping infantry forward
keeps my drones in the fight.

## Requirements (EARS)

- **GZ-3-R1** (Ubiquitous) The game shall give each battery drone the flight time and the battery swap time in the battery table.
- **GZ-3-R2** (Ubiquitous) The game shall never hold more charge in a drone's battery than its flight time.
- **GZ-3-R3** (State-driven) While a battery drone is airborne and not diving on a target, the game shall drain its battery.
- **GZ-3-R4** (State-driven) While a drone is on the ground or aboard a squad, the game shall not drain its battery.
- **GZ-3-R5** (State-driven) While an airborne drone that is not diving has less than a quarter of its flight time left, the game shall fly it to a place where it can land.
- **GZ-3-R6** (Ubiquitous) The game shall land a drone on its own squad if that squad lives, and otherwise on the nearest of the friendly infantry squads, headquarters and drone works.
- **GZ-3-R7** (Event-driven) When a drone lands at a headquarters or a drone works, the game shall swap its battery in the full swap time.
- **GZ-3-R8** (Event-driven) When a drone lands beside an infantry squad, the game shall swap its battery in half the swap time.
- **GZ-3-R9** (Event-driven) When a battery swap ends, the game shall fill the battery.
- **GZ-3-R10** (State-driven) While it rains, the game shall drain batteries faster by how each drone is built (1.6 times for a small radio quad, less for fiber FPVs, bombers and the Lancet, not at all for the long-range fixed wings; GZ-51), and while it snows twice as fast.
- **GZ-3-R11** (Unwanted behaviour) If a drone's battery is flat and it has nowhere to land, then the game shall destroy the drone.
- **GZ-3-R12** (Event-driven) When a player presses Home, the game shall send every airborne battery drone of that side to land.

### Battery table

| Drone | Flight time (s) | Battery swap (s) |
|---|---|---|
| FPV quadcopter | 70 | 25 |
| Fiber-optic FPV | 60 | 25 |
| Mavic recon quad | 120 | 20 |
| Interceptor | 80 | 25 |
| Heavy bomber | 160 | 45 |

## Diagram

```mermaid
stateDiagram-v2
  [*] --> Airborne
  Airborne --> OnGround: lands at a headquarters or works
  Airborne --> OnSquad: lands beside an infantry squad
  OnGround --> Airborne: swap ends
  OnSquad --> Airborne: swap ends and not stowed, or launch ordered
  OnSquad --> OnGround: the squad is destroyed
```

## Acceptance criteria

- Given the unit table, then the five drones have the times in the battery table (GZ-3-R1).
- Given an airborne FPV, when ten seconds pass in clear weather, then its battery is about ten seconds lower (GZ-3-R3).
- Given a landed drone, when time passes, then its battery never falls (GZ-3-R4).
- Given an airborne FPV with 10 seconds left, then it flies to a landing place and lands (GZ-3-R5).
- Given an FPV that lands at the headquarters, then its swap takes 25 seconds; beside a squad, 12.5 (GZ-3-R7, GZ-3-R8).
- Given a swap that has ended, then the battery equals the flight time (GZ-3-R2, GZ-3-R9).

All are run by `npm run spec:check` in `client/`.

## Notes

- Swap times in the logic are in tenths of a second, so that half of 25 is a whole number.
