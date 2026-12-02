# GZ-22: Scouted buildings and last-seen ghosts

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Simulation (`client/src/game/sim/vision.ts`, `combat.ts`, `commands.ts`, `game.ts`), renderer, bot |

## Summary

In a skirmish or an online match a side no longer knows where the other side's buildings are. It knows where the
enemy headquarters is; everything else it must see once. What it has seen it remembers, including a building
that was destroyed while it was not looking.

## User story

As a commander, I want reconnaissance to matter and to be remembered, so that scouting the enemy base is a real
task, hidden building is possible, and what my scouts found stays on my map.

## Requirements (EARS)

- **GZ-22-R1** (Ubiquitous) The game shall let each side know of its own buildings, of both headquarters and of every civilian site from the start.
- **GZ-22-R2** (Event-driven) When a unit or building of a side sees a building of the other side, the game shall make that building known to the side, and shall keep it known after it is out of sight.
- **GZ-22-R3** (State-driven) While a side does not know of an enemy building, the game shall keep that side's units from choosing it as a target by themselves.
- **GZ-22-R4** (Unwanted behaviour) If a player orders an attack or a missile on an enemy building that the player's side does not know of, then the game shall ignore the order.
- **GZ-22-R5** (Event-driven) When a building that the other side knows of is destroyed while that side cannot see it, the game shall keep a memory of it for that side at that place.
- **GZ-22-R6** (Event-driven) When a side sees the place of a building it remembers, the game shall remove the memory.
- **GZ-22-R7** (Optional feature) Where a game is a teaching level, the game shall let both sides know of every building from the start.
- **GZ-22-R8** (Ubiquitous) The page shall not draw an enemy building that the player's side does not know of, on the map or on the minimap.
- **GZ-22-R9** (State-driven) While the player's side knows of an enemy building and cannot see it, the page shall draw it faded.
- **GZ-22-R10** (State-driven) While the player's side remembers a destroyed building, the page shall draw a dashed outline marked "last seen" at its place.
- **GZ-22-R11** (Ubiquitous) The computer shall choose targets for its guns, its strikes and its columns only among the enemy buildings its side knows of.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- Given a new skirmish, then Ukraine knows of its own barracks, of both headquarters and of every civilian site, and does not know of the Russian barracks (GZ-22-R1).
- Given a Russian net far from any Ukrainian eyes, when a Ukrainian drone flies over it and away again, then Ukraine knows of it and goes on knowing (GZ-22-R2).
- Given a Ukrainian tank in range of a Russian net it does not know of, when ten seconds pass, then the net is unhurt; once the net is known, the tank fires on it (GZ-22-R3).
- Given that unknown net, when Ukraine orders an attack on it, then the tank's orders do not change (GZ-22-R4).
- Given a net Ukraine knows of and cannot see, when it is destroyed, then Ukraine has a memory of it there; when a Ukrainian drone looks at the place, the memory is gone. A net destroyed in plain sight leaves none (GZ-22-R5, GZ-22-R6).
- Given a game made as a teaching level, then Ukraine knows of the Russian barracks from the start (GZ-22-R7).

Seen in the browser: in a skirmish the Russian base shows only its headquarters until a drone flies over; what it
saw stays, faded (GZ-22-R8, GZ-22-R9).

## Notes

- Geran waves and deep strikes come from beyond the map and are not limited by what has been seen.
- A glide bomb or a fire mission is aimed at a point, so it can still be put on a place the player only suspects.
- A trench leaves no memory when it is destroyed.
- GZ-22-R10 and GZ-22-R11 have no check of their own.
- GZ-32 adds hills: a building is found, and a ghost cleared, only where no hill is in between (GZ-32-R5).
