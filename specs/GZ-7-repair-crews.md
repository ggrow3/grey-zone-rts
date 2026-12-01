# GZ-7: Repair crews

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Simulation (`client/src/game/sim/logistics.ts`, `structures.ts`) |
| Numbers | `REPAIR` in `client/src/game/data/rules.ts` |

## Summary

Nets and pylons do not mend themselves. A repair truck drives out from the headquarters, parks at the break and
mends it. The truck is unarmed, so the enemy can hunt it and keep a line broken.

## User story

As a commander, I want cutting a pylon line to stay cut if I also kill the crew, so that raiding logistics pays.

## Requirements (EARS)

- **GZ-7-R1** (Event-driven) When a net or a pylon of a side is damaged and no crew is on its way to it, the game shall send a repair crew from that side's headquarters within 25 seconds.
- **GZ-7-R2** (State-driven) While a repair crew is parked within reach of a damaged net or pylon, the game shall mend it by 30 hit points a second, up to its full hit points.
- **GZ-7-R3** (State-driven) While no repair crew is working on a net or a pylon, the game shall never raise its hit points.
- **GZ-7-R4** (Event-driven) When a crew has mended one break, the game shall send it to the next, and home when none is left.
- **GZ-7-R5** (Ubiquitous) The game shall give a repair crew no weapon.
- **GZ-7-R6** (Unwanted behaviour) If a repair crew is destroyed, then the game shall leave the break unmended until another crew arrives.
- **GZ-7-R7** (State-driven) While no enemy unit is within 420 of a building other than a net, a pylon or a trench, the game shall mend that building slowly by itself.

## Acceptance criteria

- Given a pylon at 30 hit points, when a crew reaches it, then it is whole within a few seconds, at about 30 hit points a second (GZ-7-R1, GZ-7-R2).
- Given a damaged net and no crew, when a minute passes, then its hit points have not risen (GZ-7-R3, GZ-7-R6).
- Given a damaged barracks with no enemy near, when a minute passes, then its hit points have risen (GZ-7-R7).
- Given the unit table, then a repair crew does no damage (GZ-7-R5).

All are run by `npm run spec:check` in `client/`.

## Notes

- A crew works from the roadside, within 64 of the edge of the break.
