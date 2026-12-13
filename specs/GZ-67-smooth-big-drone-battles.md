# GZ-67: Smooth through a big drone battle

| Field | Value |
|---|---|
| Type | Bug |
| Status | Done |
| Component | `render/units.ts`, `render/vehicles.ts`, `render/aircraft.ts` (drawing aircraft); `sim/units.ts` (looking for targets) |
| Numbers | `SPIN` in `render/vehicles.ts`; `SEEK` in `data/rules.ts` |

## Summary

A battle with a hundred drones in the air ran 6 to 8 ms a frame slower than the same ground without them, on a
laptop's built-in graphics. The more drones, the worse it got. The time went to two places.

**Drawing.** Each drone was a dozen small shapes every frame:

- a shadow, drawn as a blurred blot and then its own outline filled in black;
- a ring in its side's colour;
- its cached airframe picture, and a cached lighting over it;
- four (or six) rotors, each a disc and a blade.

The graphics card draws each shape on its own. The outline of a quad is a body and four overlapping rotor discs, and
it was the dearest of them all. With 400 drones in view, the drones cost 40 ms of the frame. The outline took 25 ms,
the rotors 11 and the blot 7.

**Looking for targets.** Every drone hunting with nothing to strike looked for a target every tick. Looking means
weighing every unit on the map. With 300 drones in the air that was 200 looks a tick, about half the simulation's
time.

The fix:

- **The shadow is one picture.** The blot and the outline are painted once for each shape, size and height, and
  drawn as one picture turned with the drone. The blot is round, so it turns with the outline unchanged.
- **The blades are in the picture.** Rotors and propellers are painted into the airframe's picture, together with
  its lighting, at four blade positions over half a turn (`SPIN`). A blade looks the same half a turn on. At 60 frames
  a second the live blades jumped about one step a frame, so the cached ones turn as before.
- **A picture that waits is drawn the old way.** While the frame's painting budget (GZ-64) is spent and a blade
  position is not painted yet, that drone is drawn piece by piece for a frame or two.
- **Looking every fourth tick.** A hunting drone with nothing to strike looks for a target on one tick in four
  (`SEEK`), 15 times a second, each on its own tick by its id. So does any unit with nothing in its sights. A target
  is found at most 50 ms later than before. A unit that has a target keeps checking it every tick.

The fiber line, the heavy bomber's bomb and the jets' exhaust are still drawn live.

**Found on the way.** Ruts in the mud were stamped with the frame's clock but aged with the page's clock. When the
frame's clock ran ahead, a rut's age came out below zero and the drawing stopped with an error. Ruts now age by the
clock they were stamped with.

## User story

As a player on an ordinary laptop, I want a battle with a sky full of drones to run as smoothly as a quiet one, so
the biggest fights are the ones I can see best.

## Requirements (EARS)

- **GZ-67-R1** (State-driven) While a drone hunts with nothing to strike, the game shall look for a target for it only on its own tick of every `SEEK.every`, staggered by its id, so a target is found at most 50 ms later.
- **GZ-67-R2** (State-driven) While a unit has nothing in its sights, the game shall look for a target for it only on its own tick of every `SEEK.every`.
- **GZ-67-R3** (Ubiquitous) The page shall draw an aircraft's shadow, its blot and its outline, as one cached picture.
- **GZ-67-R4** (Ubiquitous) The page shall paint an aircraft's rotors or propeller into its cached picture at `SPIN.steps` blade positions, and draw them live only while that picture waits to be painted.
- **GZ-67-R5** (Ubiquitous) The page shall age ruts in the mud by the clock they were stamped with.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- A hunting FPV with an enemy squad 150 away takes it within `SEEK.every` ticks, on a tick where the tick count plus
  its id is a multiple of `SEEK.every`. Drones with other ids look on other ticks (GZ-67-R1).
- A tank with an enemy squad in range takes it within `SEEK.every` ticks, on its own tick (GZ-67-R2).
- The aircraft shadow is a single drawn picture, the cached `airShadow`, which holds the blot and the outline. No
  outline is filled for it each frame (GZ-67-R3).
- No rotor or propeller is turned by the clock as it is drawn. Every bladed airframe has its blades as `spin`, which
  is painted into the airframe's picture at the step shown, and drawn live only while that picture waits
  (GZ-67-R4).
- Ruts keep the frame clock they were stamped with, are aged by it, and one from ahead of it is not drawn
  (GZ-67-R5).

`npm run sim:check` still finds every scenario deterministic.

### Measured

**The battle.** On Intel UHD graphics in the browser:

- window 1600 by 900, pixel ratio 1.5, drawn at 1.0;
- 5 minutes into a battle, at noon in clear weather;
- a fight between the two headquarters, kept topped up to 100 (or 200) drones in the air, with squads and tanks under
  them;
- 90 frames at each setting, each a tick of the game and a frame drawn and waited for on the card.

The laptop was hot: a quiet view drew in 33 ms, about twice what it took earlier the same day. The old and new code
were measured one after the other, the new code twice.

| Drones in the air | Zoom | Before: frame (tick) | After: frame (tick) |
|---|---|---|---|
| 100 | 1 | 64.0 ms (4.1 ms) | 50.8 and 53.1 ms (2.5 and 2.7 ms) |
| 100 | 2 | 53.9 ms (3.4 ms) | 54.2 and 50.5 ms (2.6 and 2.6 ms) |
| 200 | 1 | 104.1 ms (6.5 ms) | 73.4 and 82.1 ms (4.3 and 3.9 ms) |

Zoomed in to 2, fewer drones are in view, and the frame barely changes.

**The drones alone.** One frame drawn again and again, in a 645 by 632 window, 400 drones in view:

| | Before | After |
|---|---|---|
| The frame | 61 ms | 28 ms |
| Of that, 300 of the drones | 36 ms | 11.5 ms |

**The simulation alone.** The headless game, both sides run by the computer, a fight kept topped up with drones.
Mean time a tick:

| Drones in the air | Before | After |
|---|---|---|
| 100 | 4.2 ms | 3.1 ms |
| 300 | 9.1 to 9.6 ms | 5.4 ms |
| 600 | 18.6 to 21.1 ms | 10.0 ms |
