# GZ-35: Civilian cars that get where they are going, and units that go round buildings

| Field | Value |
|---|---|
| Type | Bug |
| Status | Done |
| Component | Simulation (`client/src/game/sim/civilians.ts`, `movement.ts`) |

## Summary

Civilian cars were stuck for about half the time they should have been driving. Three things caused it:

- A car's destination was picked within 30 of a site's centre, which was often inside the building. The building
  pushed the car back out, so it could never arrive.
- Any ground unit heading straight at a building pressed against it instead of going round.
- When a car stalled, nothing happened.

Now cars park just outside the building and prefer the roads. A stalled car tries another route, then another site,
and as a last resort leaves the map. Every ground unit steers round a building in its way.

Across six 15-minute computer-vs-computer games, cars now spend 1–4% of their driving time stuck, against 44–65%
before. They complete 138–196 trips a game, against 6–31.

## User story

As a player, I want the traffic between the towns to move, so that the roads look alive and a car stuck against a
school does not stand there all game.

## Requirements (EARS)

- **GZ-35-R1** (Event-driven) When a civilian car picks a site to drive to, the game shall send it to a spot just outside the site's building, on dry ground.
- **GZ-35-R2** (Ubiquitous) The game shall route a civilian car along the roads whenever the road route takes no more than 1.8 times as long as driving straight.
- **GZ-35-R3** (Event-driven) When a civilian car stalls, the game shall send it another way, through the road junction nearest a point off to one side of its straight line, and from its third stall in a row, to another site.
- **GZ-35-R4** (Unwanted behaviour) If a civilian car stalls six times in a row, then the game shall take it off the map.
- **GZ-35-R5** (State-driven) While a building stands across a ground unit's way and the unit is not going to that building, the game shall steer the unit along the building's edge, on the side that turns least from its goal.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- A car's destination is outside its site's building (GZ-35-R1).
- A squad sent to a point straight behind a building gets there without stalling (GZ-35-R5).

Measured in six 15-minute computer-vs-computer games (kharkiv and sumy, seeds 1–3): cars are stuck under 5% of their
driving time (GZ-35-R2, GZ-35-R3, GZ-35-R4).

## Notes

- R5 changes how every ground unit moves near buildings, so the determinism digests differ from before; the
  determinism check still passes.
- A car that leaves the map is not a civilian loss: nobody hurt it.
