# GZ-39: Bunkers in the woods, grenades, snipers, and squads in buildings

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Simulation (`client/src/game/sim/combat.ts`, `garrison.ts`, `units.ts`, `vision.ts`, `food.ts`, `commands.ts`), the computer player (`bot.ts`), drawing (`render/occupants.ts`, `render/soldiers.ts`), the selection panel, the controller, manual |
| Numbers | `TRENCH_IN_FOREST`, `GARRISON` and `GRENADE` in `client/src/game/data/rules.ts`; `sniper` in `data/units.ts` |

## Summary

A squad dug in under the trees is now all but proof against drones; tank rounds and grenades still reach it.
Rifle squads carry two hand grenades, thrown at armour, at dug-in or sheltered squads and at buildings close by,
and get them back near the headquarters or a stocked town. The barracks trains a sniper: one marksman who kills
squads quickly from far away and is hard to spot, and who dies quickly once anything reaches it. Squads can go
into buildings: inside they stay put, shoot a little farther and take far less harm, least of all from drones,
and the building shows who is inside.

## User story

As a commander, I want cover, grenades, snipers and buildings to matter, so that the infantry fight has more to it
than squads trading rifle fire in the open.

## Requirements (EARS)

- **GZ-39-R1** (Ubiquitous) The game shall reduce drone harm to a squad in a trench inside a wood to TRENCH_IN_FOREST (0.12) of the harm to the same squad in a trench in the open.
- **GZ-39-R2** (Ubiquitous) The game shall let a tank round and a grenade hurt a dug-in squad as they hurt a squad in the open.
- **GZ-39-R3** (Ubiquitous) The game shall give rifle, mercenary, North Korean and defector squads 2 hand grenades each.
- **GZ-39-R4** (Event-driven) When an enemy vehicle, dug-in or sheltered squad, or building is within GRENADE range (55) of a squad with grenades left, the game shall have the squad throw one at it, at most one every GRENADE cooldown (4 s).
- **GZ-39-R5** (Ubiquitous) The game shall make a grenade burst hurt a vehicle more than one rifle volley does.
- **GZ-39-R6** (State-driven) While a squad short of grenades is near its headquarters or a stocked town of its side, the game shall give it one back every GRENADE refill time (20 s) for GRENADE cost (5) supplies.
- **GZ-39-R7** (Ubiquitous) The game shall let the barracks train a sniper that kills an enemy rifle squad 150 away, beyond the squad's reach, within 15 seconds, and that a rifle squad within reach kills within 8 seconds.
- **GZ-39-R8** (Ubiquitous) The game shall keep a sniper unseen by the enemy beyond 90, unless a drone flies over it.
- **GZ-39-R9** (Event-driven) When the player orders squads into a civilian building or a building of their own side, the game shall walk them to it and put them inside, where they stay in place.
- **GZ-39-R10** (State-driven) While a squad is inside a building, the game shall cut its harm to GARRISON.take (0.35), and to GARRISON.drone (0.1) from drones.
- **GZ-39-R11** (Unwanted behaviour) If a building is full (2 squads, 3 in a big building) or holds the other side's squads, then the game shall keep further squads out.
- **GZ-39-R12** (Event-driven) When a squad inside a building is given a move order, or its side tells the building to empty, the game shall bring the squad out.
- **GZ-39-R13** (Event-driven) When a building with squads inside is destroyed, the game shall bring the squads out and hurt them by GARRISON.collapse.
- **GZ-39-R14** (Ubiquitous) The page shall show over each building the squads inside it, list them in the building's panel with a Leave button (U), send selected squads in on a right-click on the building, and explain bunkers, grenades, snipers and buildings in the manual.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- The same drone hit on a squad in a trench does 0.12 as much inside a wood as in the open; a tank hit does the same in both (GZ-39-R1, GZ-39-R2).
- The squad types carry 2 grenades; a squad 40 from an enemy IFV throws one, and has 1 left (GZ-39-R3, GZ-39-R4).
- A grenade burst on an IFV takes more off it than a rifle volley (GZ-39-R5).
- A squad with no grenades by the headquarters gets one back after 20 s and the stock drops; with no stock it gets none (GZ-39-R6).
- A sniper kills a squad 150 away within 15 s; a squad 60 from a sniper kills it within 8 s (GZ-39-R7).
- An enemy squad does not see a sniper 120 away and does see it 70 away (GZ-39-R8).
- Squads ordered into a small civilian building go in, the third waits outside, an enemy squad is refused, and a squad inside does not move when an enemy comes in sight (GZ-39-R9, GZ-39-R11).
- A hit on a squad inside does 0.35 of the hit outside, a drone hit 0.1 (GZ-39-R10).
- A move order and the leave command bring squads out; destroying the building brings them out hurt (GZ-39-R12, GZ-39-R13).

Seen in the browser: the badges, the panel and its Leave button, right-click to enter, and the manual (GZ-39-R14).

## Notes

- A squad inside a building counts as in urban cover for being spotted.
- An anti-tank squad too close to a vehicle for its launcher (GZ-33-R9) throws grenades instead.
