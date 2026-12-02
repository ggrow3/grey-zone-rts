# GZ-8: How much a building can take

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Data (`client/src/game/data/structures.ts`) |

## Summary

Buildings fall faster than they did, so that a base can be destroyed without a long siege, but not so fast that
one raid ends a game.

## User story

As a commander, I want an enemy headquarters to fall to a real assault in a couple of minutes, so that games end.

## Requirements (EARS)

- **GZ-8-R1** (Ubiquitous) The game shall give each building the hit points in the durability table.
- **GZ-8-R2** (Ubiquitous) The game shall never hold more hit points in a building than its value in the durability table.
- **GZ-8-R3** (Event-driven) When a building's hit points reach zero, the game shall destroy it.

### Durability table

| Building | Hit points |
|---|---|
| Headquarters | 2000 |
| Barracks | 480 |
| Drone works | 520 |
| Armor plant | 700 |
| Artillery depot | 520 |
| Radar post | 340 |
| EW station | 320 |
| Anti-drone net | 220 |
| Road net tunnel | 220 |
| Pumping station | 260 |
| Field hospital | 210 |
| Generator set | 170 |
| Power plant | 450 |
| Pylon | 120 |
| Gas derrick | 200 |
| Grain silo | 175 |
| Pontoon bridge | 150 |
| Minefield | 60 |
| Trench | 170 |
| Apartments | 320 |
| Hospital | 270 |
| School | 230 |
| Substation | 240 |
| Market | 200 |

## Acceptance criteria

- Given the building tables, then every building has the hit points in the durability table (GZ-8-R1).
- Given a headquarters, when it takes its 2000 hit points in damage, then it is destroyed (GZ-8-R3, GZ-9-R1).

All are run by `npm run spec:check` in `client/`.

## Notes

- Hardened buildings from research are outside this ticket.
