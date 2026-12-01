# GZ-13: Pace, watching, and playing without a server

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | `client/src/game/session.ts`, `sim/constants.ts`, `controller.ts`, `stores/auth.ts`, `api.ts` |

## Summary

The game runs a little slower than real time so that a fight can be read. A player can watch two computer
opponents play. The solo game runs with no server and no account.

## User story

As a player, I want to try the game at once, at a pace I can follow, so that nothing stands between me and the first
level.

## Requirements (EARS)

### Pace

- **GZ-13-R1** (Ubiquitous) Every session shall advance five sixths of a second of game time for each second of real time at normal speed.
- **GZ-13-R2** (Ubiquitous) An online session shall run five simulation ticks for each 100 millisecond turn.
- **GZ-13-R3** (Ubiquitous) The simulation shall take no value from the pace, so that the same orders give the same game at any pace.

### Watching

- **GZ-13-R4** (Optional feature) Where a player chooses to watch, the page shall start a skirmish with both sides played by the computer opponent.
- **GZ-13-R5** (Unwanted behaviour) If a player gives an order while watching, then the page shall drop the order.
- **GZ-13-R6** (State-driven) While a player is watching, the page shall still let the player move the camera and select units.
- **GZ-13-R7** (Ubiquitous) The page shall write no game log entry for a game that was only watched.

### Without a server

- **GZ-13-R8** (Event-driven) When a player presses Play offline, the page shall let that player into the levels and skirmishes without an account.
- **GZ-13-R9** (State-driven) While a player is offline, the page shall send nothing to the server.
- **GZ-13-R10** (State-driven) While a player is offline, the page shall hide the lobby and the game log.
- **GZ-13-R11** (Ubiquitous) The repository shall hold one script for Windows and one for other systems that start the server and the client together on the local machine.

## Acceptance criteria

- Given the constants, then the pace is five sixths and an online turn is five ticks (GZ-13-R1, GZ-13-R2). Run by `npm run spec:check`.
- Given a controller set to watch, when an order is submitted, then the session receives none (GZ-13-R5). Run by `npm run spec:check`.
- The rest is seen in the browser: press Play offline, start "Watch the bots play", and check the network tab stays quiet.

## Notes

- These requirements have no logic records: they are checked for sentence shape only.
