# GZ-26: Infantry weapon kits, and fewer near-duplicate units

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Tables (`client/src/game/data/units.ts`, `upgrades.ts`), simulation (`client/src/game/sim/kits.ts`, `commands.ts`, `setup.ts`, `game.ts`), selection panel, bot |

## Summary

A squad carries one of three weapon kits: rifles, anti-tank missiles, or air defence. It changes kit near its
headquarters or a barracks. Three units that duplicated others are gone: the mobile fire group (now the
air-defence kit), the fixed-wing recon plane (now a Mavic with long range after Launch rails) and the Molniya.

## User story

As a commander, I want to decide what each squad is for, so that how I arm my infantry answers what the enemy
fields, and a squad's job is a choice rather than a different unit to buy.

## Requirements (EARS)

### Kits

- **GZ-26-R1** (Ubiquitous) The game shall let an infantry, mercenary, North Korean or volunteer squad carry one of three kits: rifles, anti-tank or air defence, with rifles when nothing else is chosen.
- **GZ-26-R2** (Ubiquitous) The game shall give an anti-tank squad a range of 160 and 34 damage every 3 seconds, with 2.4 times the damage against vehicles, 1.2 against buildings and 0.3 against troops.
- **GZ-26-R3** (Ubiquitous) The game shall give an air-defence squad a range of 130 against low aircraft and troops only, 16 damage every 0.35 seconds, with 1.35 times the damage against small drones and 0.25 against troops.
- **GZ-26-R4** (Event-driven) When a player orders squads within 300 of their side's headquarters or a finished barracks to change kit, the game shall keep each at work for the kit's time and then take the kit's cost and put it on.
- **GZ-26-R5** (Unwanted behaviour) If a squad ordered to change kit is farther than 300 from its headquarters and every finished barracks of its side, then the game shall leave it as it is and say where kits are changed.
- **GZ-26-R6** (Unwanted behaviour) If a side orders an anti-tank or air-defence kit before it has researched that kit, then the game shall change no kit and say that research is needed.
- **GZ-26-R7** (Unwanted behaviour) If the side cannot pay for a kit when the work is done, then the game shall leave the squad with its old kit.
- **GZ-26-R8** (Unwanted behaviour) If a player orders a squad that a teammate holds to change kit, then the game shall ignore the order for that squad.

### Units cut and merged

- **GZ-26-R9** (Ubiquitous) The game shall have no mobile fire group, fixed-wing recon plane or Molniya, and shall start each side with two air-defence squads in place of its two fire groups.
- **GZ-26-R10** (State-driven) While a side has researched Launch rails, the game shall let its recon drones see at least 450 and fly 450 farther from their squad.

### The page and the computer

- **GZ-26-R11** (Ubiquitous) The page shall offer the three kits as buttons for selected squads, show a locked kit as unavailable, and mark an anti-tank or air-defence squad on the map.
- **GZ-26-R12** (Optional feature) Where the computer sees enemy armor or many enemy drones, the computer shall research and give anti-tank or air-defence kits to its squads.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- An anti-tank and an air-defence infantry squad have the weapons in R2 and R3, keep the squad's own health and speed, and a rifle squad is unchanged (GZ-26-R1, GZ-26-R2, GZ-26-R3).
- Given a squad by the headquarters and no research, an order for anti-tank changes nothing; with the research, after 9 seconds it is still rifles, after 11 it is anti-tank and the side has paid 120 (GZ-26-R4, GZ-26-R6).
- Given a squad 600 from the headquarters and any barracks, the order changes nothing (GZ-26-R5).
- Given a squad whose side has 50 funds when the work ends, it keeps its rifles (GZ-26-R7).
- Given a squad held by one player, the other's order changes nothing (GZ-26-R8).
- An anti-tank squad takes a tank down faster than a rifle squad; an air-defence squad shoots down a low FPV and cannot fire on a Mavic flying high (GZ-26-R2, GZ-26-R3).
- The unit table has no fire group, fixed-wing recon or Molniya, and a new game gives each side two air-defence squads (GZ-26-R9).
- A Mavic of a side with Launch rails sees 450 and flies 450 farther from its squad (GZ-26-R10).

Seen in the browser: the kit buttons on a selected squad, greyed until researched, and AT or AA under a squad
(GZ-26-R11).

## Notes

- The kit is a separate unit definition per squad type and kit; a squad keeps its type, health, speed, morale and
  drone operators.
- The fire group's "escort trucks" posture is gone: any unit can follow a truck (GZ-18).
- The two kit research items are on a new Infantry branch. GZ-27 rebuilds the research tree around them.
- GZ-26-R12 has no check of its own.
