# GZ-11: What the page tells the player

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | `client/src/game/render/hud.ts`, `advisor.ts`, `summary.ts`, `components/game/` |

## Summary

The page names what the player is looking at, keeps score for each unit, offers advice to new players, and
explains a finished game.

## User story

As a player, I want to see what an enemy is, what my units have done and why a game went the way it did, so that I
learn the game by playing it.

## Requirements (EARS)

### Naming the enemy

- **GZ-11-R1** (Event-driven) When the cursor rests on an enemy unit or building the player's side can see, the page shall show its type, its health, and for a unit its rank, its kills and what it can hit and how far.
- **GZ-11-R2** (Unwanted behaviour) If the cursor rests on an enemy the player's side cannot see, then the page shall show nothing about it.
- **GZ-11-R3** (State-driven) While the player is flying a drone, the page shall not show that label.

### Kills and records

- **GZ-11-R4** (Ubiquitous) The page shall show each unit's confirmed kills beside it on the map, except for one-way drones.
- **GZ-11-R5** (Ubiquitous) The selection panel shall show a single unit's kills and rank in its first row.
- **GZ-11-R6** (State-driven) While several units are selected, the selection panel shall show the kills of each type added together.
- **GZ-11-R7** (Ubiquitous) The game shall keep for each unit the last eight towns it took and armor, guns and buildings it destroyed.

### The advisor

- **GZ-11-R8** (State-driven) While the advisor is on and a game is running, the page shall name the most pressing gap in the player's position every 45 seconds.
- **GZ-11-R9** (Ubiquitous) The page shall turn the advisor on for a player who has completed fewer than six levels, until that player chooses otherwise.
- **GZ-11-R10** (Event-driven) When a player switches the advisor, the page shall remember the choice.
- **GZ-11-R11** (State-driven) While a player is watching two computer opponents, the page shall give no advice.

### The report

- **GZ-11-R12** (Event-driven) When a game ends, the page shall report which enemy units destroyed most of the player's, the player's unit with the most kills, and the ten seconds in which the score gap moved most.

### The top bar

- **GZ-11-R13** (Unwanted behaviour) If the top bar is wider than the window, then the page shall wrap it onto a second row and cut nothing off.
- **GZ-11-R14** (Ubiquitous) The page shall keep the manual, legend, log, advisor, sound, map and leave controls in one Menu, drawn above the map.

## Acceptance criteria

- Given a finished game between two computer opponents, then the report has a line for what hurt most and a line for the best unit (GZ-11-R12). Run by `npm run spec:check`.
- Given a unit that captures a town, then its record says so (GZ-11-R7). Run by `npm run spec:check`.
- The rest is seen in the browser: hover a visible enemy, select units with kills, switch the advisor, narrow the window.

## Notes

- These requirements have no logic records: they are checked for sentence shape only.
