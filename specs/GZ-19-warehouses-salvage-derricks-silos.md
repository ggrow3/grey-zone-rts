# GZ-19: Warehouses, salvage, derricks and silos

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Simulation (`client/src/game/sim/logistics.ts`, `salvage.ts`, `game.ts`), tables (`data/rules.ts`, `data/structures.ts`), renderer, panels |

## Summary

Holding ground pays more the longer it is held, and that money has to travel. A town fills a warehouse; a truck
carries it to the headquarters; whoever takes the town loots half of what is there. A destroyed vehicle leaves a
wreck that either side can salvage. A derrick or a silo beside a held site makes the site worth more.

## User story

As a commander, I want my towns and the battlefield itself to hold something worth fighting over, so that raids,
escorts and holding a town through a counter-attack all have a price and a prize.

## Requirements (EARS)

### Town warehouses

- **GZ-19-R1** (State-driven) While a side holds a town that is not cut off (GZ-44), the game shall add funds to that town's warehouse at 2 a second, rising evenly to 3.5 a second over 180 seconds of unbroken holding, up to 400.
- **GZ-19-R2** (Event-driven) When a town changes hands, the game shall pay the new holder half of what its warehouse held, rounded down, shall empty the warehouse, and shall count the holding time from zero.
- **GZ-19-R3** (Event-driven) When 40 seconds have passed since a held town that is not cut off (GZ-44) last sent a cash truck and its warehouse holds at least 40, the game shall send a cash truck from the town to its side's headquarters with everything in the warehouse.
- **GZ-19-R4** (Event-driven) When a cash truck reaches its headquarters, the game shall pay its side what it carries.
- **GZ-19-R5** (Unwanted behaviour) If a cash truck is destroyed, then the game shall pay no one what it carried.
- **GZ-19-R6** (Ubiquitous) The game shall pay no funds for a supply truck that carries rations to a town.
- **GZ-19-R7** (Unwanted behaviour) If a supply truck would leave for a town with no rations to carry, then the game shall not send it.
- **GZ-19-R8** (Ubiquitous) The page shall show under the name of each held town what its warehouse holds.

### Wrecks

- **GZ-19-R9** (Event-driven) When the enemy destroys a ground vehicle or gun that cost 300 or more, the game shall leave a wreck there worth a quarter of its cost.
- **GZ-19-R10** (Unwanted behaviour) If the enemy destroys a squad, a truck, a civilian vehicle, an aircraft, or a unit that cost less than 300, then the game shall leave no wreck.
- **GZ-19-R11** (Event-driven) When a squad or an assault robot of either side comes within 34 of a wreck, the game shall pay that side the worth of the wreck and remove it.
- **GZ-19-R12** (Event-driven) When 120 seconds have passed since a wreck was left, the game shall remove it.
- **GZ-19-R13** (Ubiquitous) The page shall show a wreck and its worth only to a side that can see the place where it lies.

### Derricks and silos

- **GZ-19-R14** (Ubiquitous) The game shall let a side build a gas derrick only beside a gas site it holds and a grain silo only beside a wheat field it holds, one to a site.
- **GZ-19-R15** (State-driven) While a finished derrick of a side stands beside a gas site that side holds, the game shall pay that side half as much again for the site.
- **GZ-19-R16** (State-driven) While a finished silo of a side stands beside a wheat field that side holds, the game shall add twice the rations to the larder for each grain truck from that field.
- **GZ-19-R17** (Unwanted behaviour) If a side loses a site, then the game shall stop the extra pay or grain of the derrick or silo beside it for as long as the site is not held by that side.

### Goals and the record

- **GZ-19-R18** (Optional feature) Where a skirmish offers side goals, the game shall include collecting three wrecks among them.
- **GZ-19-R19** (Ubiquitous) The page shall show on the end screen how many wrecks a side collected and how much it looted from warehouses.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- Given a town just taken, when 100 seconds pass with no truck able to leave, then its warehouse holds what 2 a second rising toward 3.5 gives, and never more than 400 (GZ-19-R1).
- Given a town with 300 in its warehouse, when the other side takes it, then that side is paid 150 and the warehouse is empty (GZ-19-R2).
- Given a held town with 100 in its warehouse, then a cash truck leaves with it, the warehouse is emptied, and the funds arrive when the truck reaches the headquarters; a truck destroyed on the way pays nothing (GZ-19-R3, GZ-19-R4, GZ-19-R5).
- Given a supply truck that reaches its town, then the side's funds do not change by its arrival; given a town whose stores are full, then no supply truck leaves for it (GZ-19-R6, GZ-19-R7).
- Given a tank destroyed by the enemy, then a wreck worth 225 lies there; given a squad, a truck or an assault robot destroyed, then there is none (GZ-19-R9, GZ-19-R10).
- Given a wreck, when a squad of the other side walks onto it, then that side is paid and the wreck is gone; given a wreck left alone, then it is gone after 120 seconds (GZ-19-R11, GZ-19-R12).
- Given a held gas site, then a derrick can be placed beside it, not a second one, not beside a site the side does not hold, and not a silo; with the derrick finished the site pays half as much again, and nothing extra once the site is lost (GZ-19-R14, GZ-19-R15, GZ-19-R17).
- Given a held wheat field with a finished silo, when its grain truck arrives, then the larder gains 200 rations (GZ-19-R16).

## Notes

- This is the work of commit `1fe7770`, written before the code was reorganised and before rations (GZ-1), ported by
  hand. Two things differ from that commit: the money runs on its own cash truck from the town, because the supply
  truck now runs the other way with rations; and a silo doubles rations, because grain no longer brings recruits
  or funds.
- A captured supply truck is worth 40 to its captor; a captured cash truck is worth what it carries.
- One-way attack drones leave no wrecks, so a Geran wave does not pay the side it is sent against.
- Salvage and loot are paid as they are, with no side multiplier.
- GZ-19-R8, R13, R18 and R19 are about the page or the goal list and have no check of their own.
