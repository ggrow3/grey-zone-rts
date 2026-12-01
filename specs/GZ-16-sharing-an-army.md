# GZ-16: Two players sharing one army

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Simulation (`client/src/game/sim/sharing.ts`, `commands.ts`), controller, `client/src/game/render/sharing.ts`, marker wheel, server (`Matches/`) |
| Contract | `docs/PROTOCOL.md` |

## Summary

Two players of one side command one army (GZ-14). What one of them has selected is held for that player: the
other cannot select it, order it or build from it. Each sees what the other has selected and ordered, and each can
leave the other a point of interest on the map with an order attached.

## User story

As one of two commanders of an army, I want to see what my teammate has in hand and is doing with it, to be kept
from giving orders to it by mistake, and to point at a place and say what I want done there, so that we work as
one staff and not against each other.

## Requirements (EARS)

### Seats

- **GZ-16-R1** (Ubiquitous) The server shall give each player of a match a seat number and shall put the sender's seat on every order it passes on.
- **GZ-16-R2** (Ubiquitous) The game shall carry out an order that carries no seat whatever any player holds.

### Holding what is selected

- **GZ-16-R3** (Event-driven) When a player selects units or buildings of their side that no other player holds, the game shall hold them for that player.
- **GZ-16-R4** (Event-driven) When a player's selection changes, the game shall free everything that player held and no longer has selected.
- **GZ-16-R5** (Unwanted behaviour) If a player selects a unit or building that another player holds, then the game shall leave it held by the other player.
- **GZ-16-R6** (Unwanted behaviour) If a player gives an order to a unit that another player holds, then the game shall ignore the order for that unit.
- **GZ-16-R7** (Unwanted behaviour) If a player orders production, a cancellation or a rally point at a building that another player holds, then the game shall ignore the order.
- **GZ-16-R8** (Event-driven) When two players select the same free unit in the same turn, the game shall hold it for the player whose selection the server passed on first.
- **GZ-16-R9** (Event-driven) When a player with a teammate still in the match leaves it, the server shall send an order that frees everything that player held.
- **GZ-16-R10** (Unwanted behaviour) If a player tries to select a unit or building that a teammate holds, then the page shall leave it out of the selection and shall name the teammate who holds it.

### Seeing the teammate

- **GZ-16-R11** (State-driven) While a teammate holds units or buildings, the page shall draw a ring in the teammate's colour around each of them and shall show the teammate's name beside them.
- **GZ-16-R12** (State-driven) While a teammate holds a unit, the page shall show that unit on the minimap in the teammate's colour.
- **GZ-16-R13** (Event-driven) When a player orders units to move, to attack or to fire on an area, the game shall record that player's seat on each unit that takes the order.
- **GZ-16-R14** (State-driven) While a unit carries out a move, a queue of waypoints, an attack or a fire mission that a teammate ordered, the page shall draw its route, its waypoints and its target in the teammate's colour.
- **GZ-16-R15** (Event-driven) When the game answers one player's order with a message, the page shall show that message to that player and not to the teammate.
- **GZ-16-R16** (Ubiquitous) The page shall show what a side's players hold and the points of interest of that side to the players of that side only.

### Points of interest

- **GZ-16-R17** (Event-driven) When a player places a point of interest, the game shall put it on the map for the players of that side with one of five orders: attack, defend, go here, build here or watch.
- **GZ-16-R18** (Event-driven) When a player places a point of interest on a unit or building of their side or on an enemy their side can see, the game shall fix the point to it and shall move the point with it while that side can see it.
- **GZ-16-R19** (Unwanted behaviour) If a player places a seventh point of interest, then the game shall remove that player's oldest.
- **GZ-16-R20** (Event-driven) When 120 seconds have passed since a point of interest was placed, the game shall remove it.
- **GZ-16-R21** (Event-driven) When the unit or building that a point of interest is fixed to is destroyed, the game shall remove the point.
- **GZ-16-R22** (Event-driven) When a player sends units to a point of interest that no one has taken, the game shall order them to attack its target if it is an attack on an enemy in sight, to attack-move to it if it is an attack on ground, and to move to it otherwise, and shall mark the point as taken by that player.
- **GZ-16-R23** (Unwanted behaviour) If a player sends units to a point of interest that is already taken, then the game shall ignore the order.
- **GZ-16-R24** (Event-driven) When 15 seconds have passed since a point of interest was taken, the game shall remove it.
- **GZ-16-R25** (Event-driven) When either player of a side clears a point of interest of that side, the game shall remove it.
- **GZ-16-R26** (Optional feature) Where a player has a teammate, the page shall let that player hold Alt and click the map, the minimap, an enemy or a building to choose one of the five orders for a point of interest there.
- **GZ-16-R27** (Event-driven) When a teammate places a point of interest, the page shall show a message that names the teammate and the order, shall play a sound, and shall mark the point on the map and the minimap in the teammate's colour.
- **GZ-16-R28** (Event-driven) When a player presses the slash key, the page shall move the camera to the teammate's newest point of interest, and on the next press to the one before it.
- **GZ-16-R29** (Event-driven) When a player right-clicks a point of interest with units selected, the page shall send those units to it.
- **GZ-16-R30** (State-driven) While a point of interest is taken, the page shall show who took it on the maps of both players.

## Diagram

```mermaid
sequenceDiagram
  participant A as Player A (seat 0)
  participant S as Game server
  participant B as Player B (seat 1)
  A->>S: SendCommand(claim: squads 12, 13)
  S->>A: Turn(seat 0: claim)
  S->>B: Turn(seat 0: claim)
  Note over A,B: both simulations hold 12 and 13 for seat 0
  B->>S: SendCommand(move: squad 12)
  S->>A: Turn(seat 1: move)
  S->>B: Turn(seat 1: move)
  Note over A,B: both simulations ignore it: seat 0 holds squad 12
  A->>S: SendCommand(poi: attack, on building 40)
  S->>B: Turn(seat 0: poi)
  B->>S: SendCommand(poiTake: squads 20, 21)
  Note over A,B: 20 and 21 attack building 40, the point shows "taken"
```

## Acceptance criteria

Run by `npm run spec:check` in `client/`, with two seats giving orders to one simulation:

- Given a squad nobody holds, when seat 0 selects it, then seat 0 holds it; when seat 0 selects something else, then it is free again (GZ-16-R3, GZ-16-R4).
- Given a squad seat 0 holds, when seat 1 selects it and orders it to move, then seat 0 still holds it and it has not moved; when an order with no seat tells it to move, then it moves (GZ-16-R2, GZ-16-R5, GZ-16-R6).
- Given a squad nobody holds, when seat 0 and then seat 1 select it before any time passes, then seat 0 holds it (GZ-16-R8).
- Given a barracks seat 0 holds, when seat 1 queues a squad, cancels one, or sets the rally point, then nothing changes; when seat 0 does, it does (GZ-16-R7).
- Given seat 0 holds a squad, when the order that frees a seat arrives for seat 0, then the squad is free (GZ-16-R9).
- Given a move ordered by seat 1, then the squad carries seat 1 and the message about it is not among those for seat 0 (GZ-16-R13, GZ-16-R15).
- Given seven points of interest placed by one seat, then six remain and the first is gone (GZ-16-R17, GZ-16-R19).
- Given a point on a squad of the side, when the squad moves, then the point moves with it; when the squad is destroyed, then the point is gone (GZ-16-R18, GZ-16-R21).
- Given a point, when 120 seconds pass, then it is gone; given a taken point, when 15 seconds pass, then it is gone (GZ-16-R20, GZ-16-R24).
- Given an attack point on an enemy building in sight, when seat 1 sends a squad, then the squad's order is to attack that building and the point is taken by seat 1; a second taking is ignored (GZ-16-R22, GZ-16-R23).
- Given an attack point on ground, when a squad is sent, then it attack-moves there; given a go-here point, then it moves there (GZ-16-R22).
- Given a point, when the other seat clears it, then it is gone (GZ-16-R25).

Seen in the browser, with the server and two players in a match against the computer:

- What the teammate selects is ringed in violet with their name on both the map and the minimap, and cannot be selected (GZ-16-R10, GZ-16-R11, GZ-16-R12).
- The teammate's moves and queued waypoints are drawn in violet, also after they deselect (GZ-16-R14).
- Alt+click opens the five orders; the teammate gets the message, the sound and the marker; the slash key goes to it; a right-click with squads selected sends them and both maps show it taken (GZ-16-R26 to GZ-16-R30).
- When a player leaves, the teammate can select everything (GZ-16-R9).

## Notes

- A hold lasts until its holder selects something else or leaves the match. There is no time limit.
- Funds, research, placing buildings and the strikes of a side stay open to both players.
- Solo games, matches of one against one, replays, the computer side and the level scripts give orders with no
  seat, so nothing here changes them (GZ-16-R2).
- Holds and points of interest are not part of the state checksum, like orders and rally points.
- GZ-16-R1 and GZ-16-R9 are the server's; there is no automated test for the server yet.
