# GZ-38: Damaged vehicles, soldiers, real buildings, sharper hills, and the advisor's warnings

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Drawing (`render/vehicles.ts`, `soldiers.ts`, `buildings.ts`, `relief.ts`), advisor (`client/src/game/advisor.ts`) |

## Summary

- Vehicles show their damage in three steps:
  - below 75% health, scorches and a wisp of smoke;
  - below 50%, more scorches, a torn track and steady grey smoke;
  - below 25%, a blackened hull, fire on the engine deck and thick black smoke.
- Squads are drawn as their soldiers: helmets, camouflage, packs, rifles, and the anti-tank launcher or missile tube
  their kit adds. The side's tape is on each soldier's shoulder, and fewer soldiers are left standing as the squad
  loses health.
- The main buildings are drawn as what they are:
  - the headquarters bunker in its sandbags;
  - barrack huts;
  - the drone hangar and its pad;
  - the factory hall;
  - shell revetments;
  - a turning radar;
  - cooling towers;
  - a diesel generator;
  - a hospital tent;
  - a pumping station, a derrick and grain silos;
  - a lattice pylon.
- Hills are drawn every frame, so they stay sharp at any zoom, and they stand out more: a deeper shadow, a warm lit
  fill, hachures down the slope and heavier contours.
- The advisor warns, ahead of anything else:
  - when enemy drones hunt your units in the open with no air defence over them;
  - when you send units straight at a dug-in position;
  - when a column heads into ground nobody of yours can see.

## User story

As a player, I want to see how hurt a vehicle is and what a building is at a glance, and to be warned before I
walk into drones, an ambush or a frontal assault, so that I make fewer avoidable mistakes.

## Requirements (EARS)

- **GZ-38-R1** (State-driven) While a vehicle is below 75% health, the page shall draw scorches on it and a wisp of smoke; below 50%, more scorches, a torn track and steady smoke; below 25%, a blackened hull, fire and thick black smoke.
- **GZ-38-R2** (Ubiquitous) The page shall draw a squad as its soldiers, with the kit's weapon on two of them and the side's tape on each shoulder, showing fewer soldiers as the squad loses health, and as a round marker when zoomed out past 0.6.
- **GZ-38-R3** (Ubiquitous) The page shall draw the headquarters, barracks, drone works, armour plant, artillery depot, radar post, power plant, generator, aid post, pump, derrick, silo and pylon as top-down pictures of what they are, each outlined in its side's colour and marked with its side's marking.
- **GZ-38-R4** (Ubiquitous) The page shall draw hills every frame, with a shadow to the south-east, a warm fill lit from the north-west, hachures down the slope and three contours.
- **GZ-38-R5** (State-driven) While two or more of a side's ground units are in the open within 260 of an enemy strike drone or bomber, with no air defence within 220 of them, the advisor shall warn of the drones before anything else.
- **GZ-38-R6** (State-driven) While four or more of a side's units are ordered to a point within 260 of two or more dug-in enemies, the advisor shall warn against the frontal assault before anything else.
- **GZ-38-R7** (State-driven) While three or more of a side's ground units are heading more than 300 away to ground the side cannot see, the advisor shall tell it to scout ahead before anything else.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- Two squads in the open with an enemy FPV overhead and no air defence get the drone warning; with an air-defence
  squad beside them they do not (GZ-38-R5).
- Three squads sent far into unseen ground get the scouting warning (GZ-38-R7).

Seen in the browser, with screenshots: vehicles at full health, 70%, 48% and 20%; squads with rifles, anti-tank and
air-defence kits; the base buildings; a hill close up (GZ-38-R1 to GZ-38-R4).

## Notes

- Damage, soldiers and buildings are drawing only; the advisor only reads the game. The simulation is unchanged by
  this ticket.
