# GZ-10: The computer opponent

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | `client/src/game/bot.ts` |

## Summary

The computer opponent is not a script. Each game it rolls a temperament and a doctrine, then it reads the
battlefield and buys the answer to what it sees. It plays by the same costs as a player.

## User story

As a player, I want an opponent that plays differently each game and answers what I do, so that I have to read it
rather than learn it by heart.

## Requirements (EARS)

### Temperament

- **GZ-10-R1** (Event-driven) When a computer opponent takes its first turn, the computer opponent shall roll its patience, focus, taste for each unit, tempo, scatter and doctrine from the game's seeded generator.
- **GZ-10-R2** (Ubiquitous) The computer opponent shall draw every random choice from the game's seeded generator, so that the same seed gives the same game.
- **GZ-10-R3** (Ubiquitous) The computer opponent shall hold one of five doctrines for a whole game: guns, air, armor, infantry or electronic warfare.
- **GZ-10-R4** (Event-driven) When the computer opponent chooses research, the computer opponent shall pick one of the next three items it can afford.

### Buying to answer what it sees

- **GZ-10-R5** (Ubiquitous) The computer opponent shall weigh its purchases only by enemy units and buildings its side can see.
- **GZ-10-R6** (State-driven) While the computer opponent sees dug-in squads, massed infantry or enemy guns, the computer opponent shall favour howitzers, rocket artillery and heavy bombers.
- **GZ-10-R7** (State-driven) While the computer opponent sees many enemy drones, the computer opponent shall favour interceptors, air defense, jammers and air-defence squads.
- **GZ-10-R8** (State-driven) While the computer opponent sees enemy armor or jammers, the computer opponent shall favour fiber-optic FPVs.
- **GZ-10-R9** (State-driven) While the computer opponent has a gun and fewer than two recon drones, the computer opponent shall favour a spotter drone.
- **GZ-10-R10** (State-driven) While the computer opponent needs operators and has fewer than three free slots, the computer opponent shall research the autonomy branch first and shall favour squads that fly drones.

### Playing by the same rules

- **GZ-10-R11** (Ubiquitous) The computer opponent shall pay the same funds, personnel, fuel, power and rations for a unit as a player.
- **GZ-10-R12** (State-driven) While one of its guns stands under a net, the computer opponent shall move that gun out from under it.

### Carrying drones

- **GZ-10-R13** (State-driven) While one of its attack drones is idle with more than 30 percent charge and a friendly squad is within 400, the computer opponent shall order that drone to stow.
- **GZ-10-R14** (Event-driven) When a squad that carries drones takes damage, or an enemy ground unit it can see or an enemy building comes within 450, the computer opponent shall order that squad to launch.

## Acceptance criteria

- Given the same seed, when two games are run with both sides played by the computer, then their states are equal at every check (GZ-10-R1, GZ-10-R2). Run by `npm run sim:check`.
- Given a computer opponent, when it queues a squad, then its larder falls by 100 (GZ-10-R11, GZ-1-R4). Run by `npm run spec:check`.
- Given a ten-minute game between two computer opponents, then both have stowed and launched drones (GZ-10-R13, GZ-10-R14). Run by `npm run spec:check`.

## Notes

- GZ-10-R6 to GZ-10-R10 are weights on a random choice, not certainties. They have no check of their own.
- These requirements have no logic records: they are checked for sentence shape only.
