# GZ-45: Cutscenes, god rays and lightning

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Drawing and camera only: `client/src/game/cinema/` (`director.ts`, `intros.ts`, `moments.ts`), `components/game/CinemaOverlay.vue`, `views/GameView.vue`, `render/lightning.ts`, `render/renderer.ts`, `render/gpu/frame.ts`, `render/gpu/shaders.ts`, `game/audio.ts`. The simulation is not touched |
| Numbers | `lightningAt` in `render/lightning.ts` (a chance every 7 s, 75% of them strike); the moment cooldown (45 s) and first wait (25 s) in `GameView.vue`; the shot lists in `cinema/intros.ts` and `cinema/moments.ts` |

## Summary

Battles now open like a film and stop for a few seconds when something big happens.

- **The opening:** the camera starts above the clouds, sinks through them toward the front with letterbox bars, a
  colour grade and a typed title, follows the briefing from point to point with a slow push in and a shallow focus
  (tilt-shift), and settles on the headquarters at the normal zoom.
- **Moments in battle:** a swoop in, a slow-motion hold and a caption for:
  - the first town taken in the game;
  - a side starting to hold every town (a quick tour of them);
  - your headquarters falling below 60%;
  - an F-16, yours or one the enemy has been seen flying;
  - a Geran wave once three of its drones are in sight.

  A click or any key hands the battle back at once. They can be turned off in the menu ("Battle cutscenes").
- **God rays:** at dawn and dusk, shafts of light fall through the gaps between smoke and fires, on the graphics
  card on High and Ultra.
- **Lightning:** in rain at night, lightning flashes the whole field blue-white, throws hard shadows away from the
  strike, and thunder follows a moment later, sooner for a near strike.
- **Water:** rivers, reservoirs and puddles mirror fires, lights and lightning, with ripples in the rain.

## User story

As a player, I want the big moments of a battle to feel like a film, and the light and weather to make the front
feel real, without losing control of my battle or changing how it plays.

## Requirements (EARS)

- **GZ-45-R1** (Event-driven) When a solo battle or a level starts with a briefing, the page shall open with the camera above the clouds, sink it through them to the first briefing point, push in slowly on each briefing point, and settle on the headquarters at zoom 1 when the briefing ends.
- **GZ-45-R2** (Event-driven) When the first town of a solo battle is taken, a side starts holding every town, the player's headquarters falls below 60% for the first time, an F-16 of the player's side appears or an enemy F-16 is seen, or three drones of a Geran wave are in sight, the page shall play a moment of a few seconds that shows it, with a caption.
- **GZ-45-R3** (Ubiquitous) The page shall show in a moment only what the player's side knows: an enemy aircraft only once the side has seen it.
- **GZ-45-R4** (State-driven) While a moment plays, the page shall slow the battle to as little as 0.3 of its speed by running fewer steps of the simulation, each step unchanged, and slow the pictures with it.
- **GZ-45-R5** (Event-driven) When the player clicks or presses a key during a moment, the page shall end the moment without passing that click to the battle, ease the camera back to where the player had it, and restore the battle's speed.
- **GZ-45-R6** (Unwanted behaviour) If the game is online or a replay, the battle is paused or over, the player is placing, dragging, piloting a drone or has a panel open, or a moment played less than 45 seconds before, then the page shall not play a moment.
- **GZ-45-R7** (Optional feature) Where the player turns battle cutscenes off in the menu, the page shall play no moments, and it shall keep the setting between games.
- **GZ-45-R8** (State-driven) While it rains at night, the page shall flash lightning at times worked out from the clock alone, and the sound shall play thunder after each strike, later for a farther strike.
- **GZ-45-R9** (State-driven) While the sun is low and the graphics card draws on High or Ultra without fog, the page shall draw shafts of sunlight that smoke and fires block.
- **GZ-45-R10** (Ubiquitous) The cutscenes, the god rays and the lightning shall change only the camera and the drawing, so the simulation's state is the same with them on or off.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- The opening's shots start above the clouds at zoom 0.25 and end at the first briefing point; the director moves
  the camera onto each shot's point and zoom and goes idle afterwards (GZ-45-R1).
- In a real game, the first look at the towns plays nothing; the first town taken plays its moment once, and a
  second capture does not; an enemy F-16 plays nothing until it is seen; the headquarters below 60% plays its
  moment (GZ-45-R2, R3).
- A battle run with its speed dropped to 0.3 for a while reaches the same state, step for step, as one run at full
  speed (GZ-45-R4, R10).
- After a moment that returns home, the camera is back where it started and the look has eased away (GZ-45-R5).
- The lightning is the same every time for the same clock, strikes a few times a minute, lasts under a second each,
  and its thunder comes 0.6 to 3.2 seconds later (GZ-45-R8).

Seen in the browser:

- the opening descent, the briefing pushes and the settle (GZ-45-R1);
- the town moment with its caption, the slow motion, and a click ending it and restoring the speed (GZ-45-R2, R4,
  R5);
- the menu toggle (GZ-45-R7);
- lightning on the graphics card and on the 2D canvas alone, god rays at dawn, and reflections in water (GZ-45-R8,
  R9).
