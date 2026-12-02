# GZ-18: Patrol, follow and guard

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Simulation (`client/src/game/sim/standing.ts`, `commands.ts`, `units.ts`), controller, selection panel |

## Summary

Two standing orders that last until a unit is told something else. A patrol walks a round of points and fights
what it meets. A unit told to follow one of its own side's units or buildings stays with it and fights what comes
near: an escort for a column, a guard for a building.

## User story

As a commander, I want to post units on a round or attach them to something worth protecting and then leave them
to it, so that my rear and my convoys are watched while I fight somewhere else.

## Requirements (EARS)

### Patrol

- **GZ-18-R1** (Event-driven) When a player orders units to patrol to a point, the game shall send each of them to that point and remember the place it started from as the other end of its round.
- **GZ-18-R2** (Event-driven) When a patrolling unit reaches a point of its round, the game shall send it on to the next point, and from the last point back to the first.
- **GZ-18-R3** (State-driven) While an armed unit patrols, the game shall move it as an attack-move, so that it stops to fight what it meets and then carries on.
- **GZ-18-R4** (Event-driven) When a player adds a point to the round of a patrolling unit, the game shall put that point at the end of the round, up to eight points.

### Follow and guard

- **GZ-18-R5** (Event-driven) When a player orders units to follow a unit or building of their own side, the game shall keep each of them within 60 of it.
- **GZ-18-R6** (State-driven) While a unit follows something and has an enemy in reach, the game shall let it fight, and shall turn it back once it is more than 220 from what it follows.
- **GZ-18-R7** (Event-driven) When the unit or building that a unit follows is destroyed, the game shall end the order and leave the unit where it is.
- **GZ-18-R8** (Unwanted behaviour) If a player orders units to follow an enemy, a unit that does not exist, or the unit itself, then the game shall ignore the order.

### Both

- **GZ-18-R9** (Event-driven) When a unit that patrols or follows is given a move, an attack, a fire mission, a dig-in or a dive order, the game shall end the standing order.
- **GZ-18-R10** (Unwanted behaviour) If a player gives a patrol or follow order to a unit that a teammate holds, then the game shall ignore the order for that unit.
- **GZ-18-R11** (Ubiquitous) The page shall start a patrol with the X key and the next click, shall add points with Shift held, and shall offer Patrol as a button.
- **GZ-18-R12** (Event-driven) When a player right-clicks a unit or building of their own side with units selected, the page shall order the selected units to follow it.
- **GZ-18-R13** (State-driven) While a selected unit patrols or follows, the page shall draw its round or a line to what it follows.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- Given a squad ordered to patrol to a point 200 away, then it is attack-moving there; when it arrives it turns back to where it started, and then goes out again (GZ-18-R1, GZ-18-R2, GZ-18-R3).
- Given that squad, when a second point is added, then its round has three points (GZ-18-R4).
- Given a squad ordered to follow a tank, when the tank drives 400 away, then the squad ends within 60 of it; when the tank is destroyed, the squad follows nothing and stays where it is (GZ-18-R5, GZ-18-R7).
- Given a squad ordered to guard a building far away, then it walks to within 60 of the building's edge (GZ-18-R5).
- Given a follow order naming an enemy, a missing unit, or the squad itself, then the squad follows nothing (GZ-18-R8).
- Given a patrolling squad, when it is ordered to move, then it patrols no more (GZ-18-R9).
- Given a squad held by one player, when the other orders it to patrol or follow, then nothing changes (GZ-18-R10).

Seen in the browser: X then a click starts the round and draws it; a right-click on a truck makes the selection
follow it (GZ-18-R11, GZ-18-R12, GZ-18-R13).

## Notes

- GZ-18-R6 has no check of its own.
- Followers walk straight to what they follow, crossing rivers at bridges like any unit; they do not plan a road route.
- The interceptor postures Patrol and Guard (a post in the air) are separate from these orders and unchanged.
