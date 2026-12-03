# GZ-49: Illumination flares at night and cloud shadows

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Drawing only: `client/src/game/render/sky.ts` (the flares and the cloud cover), `render/calm.ts` (`hotCells`), `render/renderer.ts`, `render/gpu/shaders.ts`, `render/gpu/frame.ts`, `components/game/ManualPanel.vue`. The simulation is not touched |
| Numbers | `FLARE` in `render/sky.ts` (life 28 s, a 5% chance a second over each patch fought on in the last 6 s, at most 6, light radius 460, from 150 up to 20); `cloudCover` (a new roll every 5 minutes, eased between) |

## Summary

- **Cloud shadows.** On a fair day the shadows of clouds drift over the ground with the wind, about 20 a second:
  soft-edged, cool and dark, with the sunlit ground between them a touch warmer. How cloudy the sky is changes
  slowly through the battle, from nearly clear to broken cloud. On the 2D canvas the same shadows are fainter blots.
- **Illumination flares.** At night, over ground fought on in the last few seconds, a flare now and then goes up:
  the shell climbs for a second, the flare lights, and it hangs under its parachute for about half a minute,
  drifting with the wind and sinking from 150 up to 20. It lights a wide circle a cold white, brightest under it,
  and on the graphics card throws shadows of hills and woods away from it, longer the farther out, swinging as it
  sways. A thread of smoke trails it. Flares over fighting are seen from far off, as real ones are.

## User story

As a player, I want the sky to move over the battle by day and the night's fighting to light up under flares, so
that the front feels alive and a night battle is something to watch.

## Requirements (EARS)

- **GZ-49-R1** (State-driven) While the day is fair and the graphics are on High or Ultra, the page shall draw the shadows of clouds drifting over the ground with the wind, covering more of it as the sky's cloud cover, which changes slowly through the battle, rises.
- **GZ-49-R2** (State-driven) While it is night, the page shall now and then send up an illumination flare over ground fought on in the last six seconds, never more than six burning at once and never one by day or over ground nobody has fought on.
- **GZ-49-R3** (Event-driven) When a flare goes up, the page shall show it climbing for a moment, then burning for about half a minute as it drifts with the wind and sinks, and then burnt out.
- **GZ-49-R4** (State-driven) While a flare burns, the page shall light a wide circle of ground below it a cold white, and on the graphics card throw shadows of hills and woods away from it.
- **GZ-49-R5** (Ubiquitous) The page shall work out the flares and the cloud cover from the game's clock and fixed numbers, with no random source, so the same game shows the same sky on every screen.
- **GZ-49-R6** (Ubiquitous) The flares and cloud shadows shall change only the drawing, so the simulation's state is the same with them or without.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- The cloud cover stays between 0 and 1, changes by less than a hundredth a second, and over two hours runs from
  under a quarter to over three quarters; the same time gives the same cover (GZ-49-R1, R5).
- At night, fighting kept up in one place brings a flare within a minute; with no fighting, or by day, none goes up;
  fighting everywhere never has more than six burning (GZ-49-R2).
- A flare is dark while it climbs, then burns, sinks from 150 toward 20, drifts downwind, and is burnt out and gone
  after 28 seconds (GZ-49-R3).
- Two looks at the same fighting give the same flares, and the game's hash is unchanged (GZ-49-R5, R6).

Seen in the browser:

- cloud shadows over the base on a fair day, more of them at full cover; a flare at night lighting the ground below
  it twice as bright as the dark around it (GZ-49-R1, R4).
