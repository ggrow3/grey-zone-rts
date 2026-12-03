# GZ-9: Winning

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Simulation (`client/src/game/sim/goals.ts`, `combat.ts`, `game.ts`) |
| Numbers | `HOLD_TO_WIN` in `client/src/game/sim/constants.ts` |

## Summary

A game ends when a headquarters is destroyed, or when one side has held every town for three minutes.

## User story

As a commander, I want two ways to win, so that I can end a game by taking ground as well as by a final assault.

## Requirements (EARS)

- **GZ-9-R1** (Event-driven) When a side's headquarters is destroyed, the game shall end and name the other side the winner.
- **GZ-9-R2** (State-driven) While one side holds every town, the game shall count the seconds it has done so.
- **GZ-9-R3** (State-driven) While no side holds every town, the game shall keep that count at zero.
- **GZ-9-R4** (Event-driven) When that count reaches 180 seconds, the game shall end and name the side that holds the towns the winner.
- **GZ-9-R5** (State-driven) While the game is over, the game shall not advance the simulation.
- **GZ-9-R6** (Event-driven) When 120, 60 and 10 seconds of the count remain, the game shall warn both sides.

## Acceptance criteria

- Given the Russian headquarters, when it is destroyed, then the game is over and Ukraine has won (GZ-9-R1).
- Given Ukraine holding every town, when 180 seconds pass, then the game is over and Ukraine has won, and not before (GZ-9-R2, GZ-9-R4).
- Given Ukraine holding every town for 100 seconds, when one town is lost and retaken, then the count has started again (GZ-9-R3).
- Given a game that is over, when more time is asked for, then the clock does not move (GZ-9-R5).

All are run by `npm run spec:check` in `client/`.

## Notes

- A step in the logic is one second of game time.
- A short battle (the Quick battle, GZ-42-R3) ends after 90 seconds in place of 180, with warnings at 60 and 10.
