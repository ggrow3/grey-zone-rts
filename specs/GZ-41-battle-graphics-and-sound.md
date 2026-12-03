# GZ-41: Battle graphics and sound

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Drawing (`client/src/game/render/effects.ts`, `particles.ts`, `renderer.ts`, `terrainCanvas.ts`), sound (`client/src/game/audio.ts`); the simulation only labels tracers and muzzle flashes with the type that fired |
| Numbers | `TRACER` in `render/effects.ts`; `GUN`, `LOOPS` and `LOOP_GAIN` in `audio.ts` |

## Summary

The fighting looks and sounds more like the real thing. Tracers fly along their path, red-orange for Ukraine and
green for Russia, with a white-hot bolt and a blast cone for a tank's gun and a faint line for a sniper. Explosions
throw a shock wave and a skirt of dust, embers drift from them, and big ones leave a leaning column of smoke and a
crater with a rim. Rockets and guided bombs trail smoke, jets leave a contrail, and badly hit buildings smoke and
burn. The synthesized sound gives each weapon its own report, layers explosions, makes shells whistle on the way
down, gives drones, jets and moving armour engine sounds that pan, fade and shift in pitch, and adds wind, distant
artillery, birds, crickets, an air-raid siren and radio clicks round spoken lines.

## User story

As a player, I want the battle to look and sound like a real one, so that I can read the fight by eye and ear.

## Requirements (EARS)

- **GZ-41-R1** (Ubiquitous) The game shall label each tracer and muzzle flash with the type of unit that fired it, and use that label only for drawing and sound.
- **GZ-41-R2** (Ubiquitous) The page shall draw tracers moving along their path in the firing side's tracer colour, a tank's shot as a thick bolt with a muzzle blast, and a sniper's as a thin line.
- **GZ-41-R3** (Event-driven) When a blast goes off, the page shall draw a shock-wave ring, dust thrown along the ground and drifting embers, and for a blast of radius 38 or more a rising column of smoke.
- **GZ-41-R4** (Ubiquitous) The page shall draw a crater with a rim where a blast of radius 14 or more lands, smoke behind rockets and guided bombs, a contrail behind jets, and smoke and flames over buildings below half health.
- **GZ-41-R5** (State-driven) While the graphics setting is Low, the page shall leave out the particles: rings, dust, embers, trails and smoke.
- **GZ-41-R6** (Ubiquitous) The page shall play each weapon's own report, layered explosions that come late and echo from far off, and a falling whistle for a shell coming down in view.
- **GZ-41-R7** (Ubiquitous) The page shall play engine sounds for at most 5 of the nearest drones, jets and moving armoured vehicles in view, panned to where they are, quieter with distance, and higher in pitch when closing.
- **GZ-41-R8** (Ubiquitous) The page shall play wind, distant artillery, birds on a quiet clear day and crickets at night; a mechanical siren for an incoming strike; and a radio click before and after each spoken line.
- **GZ-41-R9** (Event-driven) When a unit is destroyed, the game shall make a blast sized for its type (a tank's larger than an IFV's, an IFV's larger than a truck's, a truck's larger than an FPV's), and the page shall follow it with that type's aftermath: dust only for a squad, burning fuel for trucks and cars, a cook-off for armour and guns, a thrown turret for a tank, flying rockets for launchers, and debris along the heading for aircraft; a destroyed squad shall leave no crater.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- A rifle squad's and a tank's shot each leave a tracer labelled with their type (GZ-41-R1).
- A destroyed tank, IFV, truck, FPV and squad make blasts in that order of size, and the squad leaves no crater (GZ-41-R9).
- The same seeded game gives the same state with the labels as the battle logic did before (the digest checked by `npm run sim:check`).

Seen in the browser: tracers, blasts, craters, trails and burning buildings on High, none of the particles on Low,
and the sounds (GZ-41-R2 to GZ-41-R8).
