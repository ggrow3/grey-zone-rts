# GZ-37: Woods stop vehicles; tanks can plough through

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Simulation (`client/src/game/sim/movement.ts`, `game.ts`), terrain (`forestAt`), postures (`data/modes.ts`), drawing (the plow blade), manual |
| Numbers | `WOODS` in `client/src/game/data/rules.ts` |

## Summary

Vehicles used to drive through woods as if they were open fields. Now a vehicle off the road steers round a wood,
and slides along its edge if it meets one. A road through a wood stays open. Squads walk through woods as before.

A tank has a new posture, Plow. With a dozer blade fitted it drives straight through the trees, at 55% of its
speed everywhere, until it is switched back to Mobile.

## User story

As a commander, I want woods to shape where armour can go, so that a road through a forest, a gap between two woods
or a tank that can plough its own way through is worth something.

## Requirements (EARS)

- **GZ-37-R1** (Unwanted behaviour) If a ground vehicle off the road would drive into a wood, then the game shall steer it round the wood instead, unless it is a tank in Plow posture.
- **GZ-37-R2** (Ubiquitous) The game shall let squads walk through woods, and any vehicle drive through a wood on a road.
- **GZ-37-R3** (State-driven) While a tank is in Plow posture, the game shall let it drive through woods and move it at 0.55 of its speed.
- **GZ-37-R4** (Ubiquitous) The page shall offer Plow among a tank's postures, mark a ploughing tank with a dozer blade and a PLOW tag, and explain woods in the manual.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- An IFV sent off-road from one side of a wood to the other gets there without ever being inside the wood
  (GZ-37-R1).
- A squad sent the same way walks through the wood (GZ-37-R2).
- A tank in Plow posture goes through the wood, and on open ground covers 0.55 of the distance a Mobile tank does
  (GZ-37-R3).

Seen in the browser: the Plow button, the blade and the tag (GZ-37-R4).

## Notes

- A vehicle already inside a wood (built there, or caught when this rule arrived) may drive out.
- A vehicle whose goal is inside a wood stops at its edge.
