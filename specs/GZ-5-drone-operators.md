# GZ-5: Drone operators on both sides

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Simulation (`client/src/game/sim/game.ts`, `commands.ts`) |
| Numbers | `DRONES_PER_OP` in `client/src/game/data/rules.ts`, `operator` in `data/units.ts` |

## Summary

Drones are flown by squads on both sides. Russia flies with its regular infantry and mercenaries. Only Full
autonomy frees a side's drones from its squads.

## User story

As a commander of either side, I want my drones to depend on the squads that fly them, so that killing or saving
infantry decides how many drones are in the air.

## Requirements (EARS)

- **GZ-5-R1** (Ubiquitous) The game shall let each operator in a squad fly 3 drones, and 6 once the side has researched Drone swarm control.
- **GZ-5-R2** (Ubiquitous) The game shall require an operator for every operated drone of either side until that side has researched Full autonomy, and for a fiber-optic drone always.
- **GZ-5-R3** (Event-driven) When a drone that needs an operator leaves the works and a squad has a free slot, the game shall link it to that squad and take up the slot.
- **GZ-5-R4** (Unwanted behaviour) If a drone that needs an operator leaves the works and no squad has a free slot, then the game shall keep it grounded at the works until one has.
- **GZ-5-R5** (Ubiquitous) The game shall give operators to the kinds of squad in the operator table and to no other.
- **GZ-5-R6** (Event-driven) When a player adds an operator to a squad, the game shall take one person from the pool, up to four operators a squad.
- **GZ-5-R7** (Event-driven) When a side researches Full autonomy, the game shall free its radio drones from their squads.

### Operator table

| Squad | Flies drones |
|---|---|
| Infantry squad | yes |
| Mercenary assault squad | yes |
| International Legion or Russian volunteer squad | yes |
| North Korean infantry | no |
| Mobile fire group | no |
| Motorcycle assault group | no |

## Acceptance criteria

- Given either side without Full autonomy, then an FPV needs an operator; with it, an FPV does not and a fiber-optic FPV still does (GZ-5-R2).
- Given a side without Drone swarm control, then one operator flies 3 drones; with it, 6 (GZ-5-R1).
- Given the unit table, then the squads in the operator table carry operators and the others do not (GZ-5-R5).

All are run by `npm run spec:check` in `client/`.

## Notes

- A free slot in GZ-5-R3 and GZ-5-R4 means a slot on a squad that can take the drone.
