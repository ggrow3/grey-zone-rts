# GZ-48: A bigger opening army

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | `client/src/game/sim/setup.ts` (`reinforceStart`), `sim/game.ts` (called for every game without a level script), `components/game/ManualPanel.vue` |
| Numbers | `BIG_START` in `sim/setup.ts`: 2 squads in the headquarters, 1 in the barracks, 2 more out front, 1 more IFV, 1 rocket launcher |

## Summary

Every skirmish and online match, the Front start included, now opens with more on the ground and still no drones:

- two rifle squads already inside the headquarters and one inside the barracks, guarding the base;
- two more rifle squads out front with the others;
- a second infantry fighting vehicle;
- a rocket launcher (MLRS) parked by the headquarters, close enough to rearm there. Ammunition trucks are
  automatic in this game: one leaves the headquarters when a gun runs low.

Each side's people grow by the crews it is given, so it has as many free hands to recruit with as before. The
teaching levels set their own forces and keep the plain opening. In the Front mode the rocket launcher is a gift:
building more still needs the Guns card.

## User story

As a player, I want more of an army on the ground from the first second, with troops already holding my buildings,
so that the battle starts with real choices about where to send them before any drone is up.

## Requirements (EARS)

- **GZ-48-R1** (Ubiquitous) The game shall open every battle without a level script with each side's two extra rifle squads inside its headquarters, one inside its barracks, two more out front, a second infantry fighting vehicle and a rocket launcher, and no drones.
- **GZ-48-R2** (Ubiquitous) The game shall add to each side's people the crews of the extra units, so that its free people at the start are what they were without them.
- **GZ-48-R3** (Ubiquitous) The game shall park the starting rocket launcher within reach of its headquarters' shells.
- **GZ-48-R4** (State-driven) While a starting garrison has no order to move, it shall stay inside its building.
- **GZ-48-R5** (Ubiquitous) A teaching level shall open with its plain forces, without the extra units.
- **GZ-48-R6** (Optional feature) Where the battle uses the Front start, the game shall keep the extra units and still refuse more rocket launchers until the Guns card is drafted.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- A standard skirmish and a Front game: each side has two squads in its headquarters, one in its barracks, two
  IFVs, one rocket launcher within 140 of the headquarters, and no drone (GZ-48-R1, R3).
- Free people at the start are the same as in the same game opened as a level (GZ-48-R2, R5).
- After ten seconds the garrisons are still inside (GZ-48-R4).
- In the Front mode, ordering a rocket launcher is refused with the Guns notice while the starting one stands
  (GZ-48-R6).

Seen in the browser:

- the garrison markers on the headquarters and barracks, the rocket launcher behind the headquarters, two IFVs.
