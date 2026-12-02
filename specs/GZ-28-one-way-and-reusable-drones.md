# GZ-28: One-way and reusable drones

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Simulation (`client/src/game/sim/combat.ts`, `units.ts`), tables (`data/units.ts`), panels, renderer |

## Summary

Some drones blow up on their target and some come back. The one-way kind always did; now the page says so. The
heavy bomber becomes truly reusable: it carries two bombs, drops them, flies home to rearm, and returns to where it
was working.

## User story

As a commander, I want to know which drones I spend and which I keep, so that I choose between a cheap one-way
strike now and a bomber that keeps coming back.

## Requirements (EARS)

- **GZ-28-R1** (Ubiquitous) The game shall destroy an FPV, fiber FPV, Lancet, Liutyi or Geran when it strikes its target.
- **GZ-28-R2** (Ubiquitous) The game shall build a heavy bomber with two bombs.
- **GZ-28-R3** (Event-driven) When a heavy bomber with a bomb attacks, the game shall drop one bomb that falls for 0.8 seconds and bursts where it lands, with the bomber's damage and splash, counted as drone damage.
- **GZ-28-R4** (Unwanted behaviour) If a heavy bomber has no bombs, then the game shall not let it attack.
- **GZ-28-R5** (Event-driven) When a heavy bomber drops its last bomb, the game shall fly it to its landing place as if its battery were low.
- **GZ-28-R6** (Event-driven) When a heavy bomber lands, the game shall give it two bombs.
- **GZ-28-R7** (Event-driven) When a heavy bomber that went home to rearm takes off again, the game shall send it back to where it dropped its last bomb as an attack-move.
- **GZ-28-R8** (Ubiquitous) The page shall mark one-way drones as one-way on the factory buttons and the selection panel, and show a bomber's bombs left.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- A new heavy bomber has two bombs (GZ-28-R2).
- A bomber attacking a tank drops a bomb: one bomb fewer, a falling projectile, and the tank hurt when it lands, not before (GZ-28-R3).
- With both bombs dropped it fires no more, flies to its squad, lands, has two bombs again after landing, and when it takes off it heads back to where it was (GZ-28-R4, GZ-28-R5, GZ-28-R6, GZ-28-R7).
- An FPV that strikes a tank is gone (GZ-28-R1).

Seen in the browser: "one-way" and "2 bombs" on the drone works buttons, Bombs 2 / 2 on a selected bomber
(GZ-28-R8).

## Notes

- The plan also asked the computer to keep one-way drones for targets worth their cost. That is not done: one-way
  drones of both sides still pick the nearest target they can hit.
- A bomber rearms wherever it lands to swap batteries: a squad, the drone works or the headquarters.
