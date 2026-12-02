# GZ-2: The power grid

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Simulation (`client/src/game/sim/economy.ts`, `structures.ts`) |
| Numbers | `POWER` in `client/src/game/data/rules.ts`, `power` and `demand` in `data/structures.ts` |

## Summary

Buildings run on electricity. Sources feed a grid, buildings draw on it, and a building far from any source runs
on nothing until pylons or a generator reach it. The first level shows this with a field hospital.

## User story

As a commander, I want a forward base to need a power line, so that a pylon is worth defending and worth cutting.

## Requirements (EARS)

- **GZ-2-R1** (Ubiquitous) The game shall give each power source the output in the power table.
- **GZ-2-R2** (Ubiquitous) The game shall link two buildings of one side into one grid when the gap between their edges is at most 150, or at most 190 when either is a pylon.
- **GZ-2-R3** (State-driven) While a grid has no supply, the game shall run every building on it at no power.
- **GZ-2-R4** (State-driven) While a grid's supply covers its demand, the game shall run every building on it at full power.
- **GZ-2-R5** (State-driven) While a grid's supply is above zero and below its demand, the game shall run every building on it at the share of supply to demand.
- **GZ-2-R6** (Ubiquitous) The game shall advance a factory's production in proportion to its power.
- **GZ-2-R7** (Ubiquitous) The game shall heal squads at a field hospital in proportion to its power.
- **GZ-2-R9** (Ubiquitous) The game shall draw no power for nets, trenches, pylons and pumping stations.
- **GZ-2-R10** (Ubiquitous) The game shall let each point of supply that buildings do not use charge one battery drone.
- **GZ-2-R11** (Event-driven) When a building that draws power is left with none, the game shall tell its side once, and again only after power has returned and been lost again.
- **GZ-2-R12** (Unwanted behaviour) If a side has more battery drones than charging capacity, then the game shall make every battery swap take three times as long and shall refuse new battery drones.

### Power table

| Source | Output |
|---|---|
| Headquarters | 30 |
| Substation | 60 |
| Power plant | 90 |
| Generator set | 20 |
| Every other building | 0 |

## Acceptance criteria

- Given the building tables, then the four sources have the outputs in the power table and no other building has any (GZ-2-R1).
- Given two buildings 150 apart at their edges, then they are linked, and at 151 they are not; with a pylon the limit is 190 (GZ-2-R2).
- Given a field hospital built far from any source, then its power is 0, and a wounded squad beside it does not heal (GZ-2-R3, GZ-2-R7).
- Given a field hospital built beside the headquarters, then its power is full, and a wounded squad beside it heals (GZ-2-R4, GZ-2-R7).
- Given the building table, then nets, trenches, pylons and pumping stations have no demand (GZ-2-R9).

All are run by `npm run spec:check` in `client/`.

## Notes

- The exact share in GZ-2-R5 is supply divided by demand. The logic says only that it is below full, because the
  solver is kept to linear arithmetic.
- GZ-2-R8 (an EW station below half power does not jam) was withdrawn when the EW station was taken out of the game (GZ-25). The number is not used again.
