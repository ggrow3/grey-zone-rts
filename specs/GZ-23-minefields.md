# GZ-23: Minefields

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Simulation (`client/src/game/sim/mines.ts`, `commands.ts`, `units.ts`, `vision.ts`), controller, selection panel, renderer, bot |

## Summary

A minefield is a small fieldwork with four charges that the other side cannot see. A squad lays one where it
stands, a heavy bomber drone lays one at a point. A ground unit of the other side that enters sets off a charge.
It is found by coming close, by a robot, or by a recon drone flying low, and cleared by a robot or by shellfire.

## User story

As a commander, I want to close a road or an approach without keeping troops on it, and to have to look before I
drive down one myself, so that ground has to be reconnoitred and engineers and robots have work to do.

## Requirements (EARS)

### Laying

- **GZ-23-R1** (Event-driven) When a player orders a squad to lay a minefield and GZ-23-R3 does not stop it, the game shall keep the squad at work where it stands for 8 seconds and shall then put a minefield of four charges there and take 150 funds.
- **GZ-23-R2** (Event-driven) When a player orders an airborne heavy bomber drone to lay a minefield at a point and GZ-23-R3 does not stop it, the game shall fly it there, put a minefield of four charges there, take 150 funds, and keep that drone from laying another for 30 seconds.
- **GZ-23-R3** (Unwanted behaviour) If a side with twelve minefields, with one of its own within 70 of the place, or with fewer than 150 funds is to lay another, then the game shall lay none and say why.

### Hidden, and found

- **GZ-23-R4** (Ubiquitous) The game shall keep a minefield unknown to the other side however well that side can see the ground it lies in.
- **GZ-23-R5** (Event-driven) When a squad of the other side comes within 40 of a minefield, an assault robot within 90, or a recon drone flying low within 150, the game shall make the minefield known to that side.
- **GZ-23-R6** (Event-driven) When a charge of a minefield goes off, the game shall make the minefield known to the side whose unit set it off.

### What it does

- **GZ-23-R7** (Event-driven) When a ground vehicle of the other side enters a minefield and no charge has gone off under it in the last 2 seconds, the game shall set off one charge, take 140 health from the vehicle, and halt it for 4 seconds.
- **GZ-23-R8** (Event-driven) When a squad of the other side on foot enters a minefield and no charge has gone off under it in the last 2 seconds, the game shall set off one charge and take 45 health from the squad, whatever cover it is in.
- **GZ-23-R9** (State-driven) While 2 seconds have not passed since a charge went off under a unit, the game shall set off no further charge under that unit.
- **GZ-23-R10** (Ubiquitous) The game shall let the units of the side that laid a minefield, aircraft, and squads riding in a vehicle cross it without setting anything off.
- **GZ-23-R11** (Event-driven) When the last charge of a minefield is gone, the game shall remove the minefield.

### Clearing

- **GZ-23-R12** (State-driven) While an assault robot of the other side is inside a minefield, the game shall set off no charge under it and shall remove one charge every 2 seconds.
- **GZ-23-R13** (Event-driven) When blast or fire takes the last of a minefield's 60 health, the game shall remove the minefield.

### The page and the computer

- **GZ-23-R14** (Ubiquitous) The page shall offer laying a minefield as a button and on the H key for selected squads and heavy bomber drones, and shall take the next click as the place for a drone.
- **GZ-23-R15** (Ubiquitous) The page shall draw a minefield, with a mark for each charge left, only for the side that laid it and for a side that knows of it.
- **GZ-23-R16** (Optional feature) Where the computer has an idle heavy bomber drone and 500 funds, the computer shall lay minefields on the road toward the enemy from a town it holds.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- Given a squad and 1000 funds, when it is ordered to lay a minefield, then after 7 seconds there is none, after 9 there is one with four charges where the squad stands, and the side has 850 (GZ-23-R1).
- Given an airborne bomber drone and a point 200 away, when it is ordered to lay there, then a minefield stands within 30 of the point, and a second order in the next 30 seconds lays nothing (GZ-23-R2).
- Given a side with twelve minefields, or one 50 away, or 100 funds, then another is refused (GZ-23-R3).
- Given a Ukrainian minefield and a Russian tank 150 away that sees the ground, then Russia does not know of it; a Russian squad 35 away finds it, so does a robot 80 away, and a Mavic flying low 120 away; a Mavic flying high does not (GZ-23-R4, GZ-23-R5).
- Given a Russian tank driven into the field, then it has lost 140 health, is halted, the field has three charges and Russia knows of it; one second later it has lost no more (GZ-23-R6, GZ-23-R7, GZ-23-R9).
- Given a Russian squad walked in, then it has lost 45 health (GZ-23-R8).
- Given a Ukrainian tank, a Russian drone, and a Russian squad riding in an IFV on the field, then only the IFV sets off a charge (GZ-23-R10).
- Given four vehicles entering one after another, then the field is gone (GZ-23-R11).
- Given a Russian assault robot parked in the field, then it loses no health and after nine seconds the field is gone (GZ-23-R12).
- Given a blast of 80 on the field, then it is gone (GZ-23-R13).

Seen in the browser: H with a squad selected lays the field and draws it with four marks (GZ-23-R14, GZ-23-R15).

## Notes

- The field is paid for when it goes down, not when it is ordered.
- A minefield is not a building: it draws no power, gives no sight, blocks no placement, and leaves no memory or
  log line when it goes.
- Minefields are hidden in the teaching levels too.
- GZ-23-R16 has no check of its own.
