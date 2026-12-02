# GZ-20: Squads ride IFVs

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Simulation (`client/src/game/sim/transport.ts`, `commands.ts`, `combat.ts`, `vision.ts`), controller, selection panel, bot |

## Summary

An infantry squad can ride inside an IFV. Aboard, it travels at the vehicle's speed, cannot be seen or shot at,
and does nothing until it gets out. If the vehicle is destroyed, the squad gets out hurt.

## User story

As a commander, I want to carry infantry across open ground under armour and put it out at the objective, so
that I can make a mechanised assault and reinforce a town quickly.

## Requirements (EARS)

- **GZ-20-R1** (Ubiquitous) The game shall let an IFV carry one squad.
- **GZ-20-R2** (Event-driven) When a player orders squads to board a vehicle of their side that has a free seat, the game shall walk each squad the vehicle has room for to it and put the squad aboard when it comes within reach.
- **GZ-20-R3** (Unwanted behaviour) If a player orders a squad to board a vehicle that has no free seat, that carries no squads, or that is not of their side, then the game shall leave the squad as it is.
- **GZ-20-R4** (State-driven) While a squad is aboard a vehicle, the game shall move it with the vehicle.
- **GZ-20-R5** (State-driven) While a squad is aboard a vehicle, the game shall keep it from being seen by the other side, from being targeted, and from being hurt by blast.
- **GZ-20-R6** (State-driven) While a squad is aboard a vehicle, the game shall give it no orders, let it capture nothing, and let it collect no wreck.
- **GZ-20-R7** (Event-driven) When a player orders a vehicle to unload, the game shall put each squad aboard on the ground beside it.
- **GZ-20-R8** (Event-driven) When a vehicle with a squad aboard is destroyed, the game shall put the squad on the ground beside it and take 40 percent of the squad's full health from it.
- **GZ-20-R9** (Unwanted behaviour) If a squad put out of a destroyed vehicle has no health left, then the game shall destroy the squad.
- **GZ-20-R10** (Event-driven) When a squad that is walking to a vehicle is given another order, the game shall end the order to board.
- **GZ-20-R11** (Unwanted behaviour) If a player gives a board or unload order for a squad or vehicle that a teammate holds, then the game shall ignore it.
- **GZ-20-R12** (Event-driven) When a player right-clicks an IFV of their side with infantry selected, the page shall order the infantry to board it.
- **GZ-20-R13** (Ubiquitous) The page shall offer Dismount as a button and on the U key for a selected vehicle, and shall mark a vehicle that has a squad aboard.
- **GZ-20-R14** (Ubiquitous) The computer shall put squads in the IFVs of an attack column that stand beside them when it sets out, and shall put them out on contact, when the vehicle is hurt, or on arrival.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- Given a squad 120 from an IFV, when it is ordered to board, then it walks over and is aboard, and the IFV counts one rider (GZ-20-R1, GZ-20-R2).
- Given a full IFV, a tank, and an enemy IFV, when a second squad is ordered to board each, then it boards none (GZ-20-R3).
- Given a squad aboard, when the IFV drives 300 away, then the squad is where the IFV is (GZ-20-R4).
- Given a squad aboard an IFV in sight of an enemy squad, then the enemy sees the IFV and not the squad; a blast on the IFV takes health from the IFV and none from the squad (GZ-20-R5).
- Given a squad aboard an IFV parked in an unheld town, when ten seconds pass, then the town is still unheld; a move order for the squad changes nothing (GZ-20-R6).
- Given a squad aboard, when the IFV is ordered to unload, then the squad stands beside it and takes orders (GZ-20-R7).
- Given a squad aboard at full health, when the IFV is destroyed by the enemy, then the squad is beside the wreck with 60 percent of its health; given one with a third of its health, then it is destroyed too (GZ-20-R8, GZ-20-R9).
- Given a squad walking to an IFV, when it is ordered to move, then it boards nothing (GZ-20-R10).
- Given a squad one player holds, when the other orders it to board, then nothing changes; given a vehicle one player holds, the other cannot unload it (GZ-20-R11).

Seen in the browser: a right-click on an IFV with a squad selected boards it, the vehicle shows the rider mark,
and U puts the squad out (GZ-20-R12, GZ-20-R13).

## Notes

- A drone already diving on a squad when it boards still hits it.
- A squad aboard goes on eating its rations.
- GZ-20-R14 has no check of its own.
