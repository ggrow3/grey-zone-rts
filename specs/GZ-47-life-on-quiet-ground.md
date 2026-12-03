# GZ-47: Life on quiet ground

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Drawing and sound only: `client/src/game/render/calm.ts` (the memory of the fighting), `render/life.ts` (the herds, the villages, the drawings), `render/ambient.ts` (the birds), `render/particles.ts` (chimney smoke), `render/renderer.ts`, `game/audio.ts` (birdsong). The simulation is not touched |
| Numbers | `LIFE` in `render/life.ts`: how quiet the ground must be, how near troops or fighting send each kind off, the windows and shares; `CALM_CELL` (300) in `render/calm.ts` |

## Summary

Ground nobody is fighting over now looks lived in, and war drives the life away.

- **The memory of the fighting.** The drawing remembers, cell by cell, when each patch of ground last saw a blast, a
  shot, a hit, a burning wreck or a burning building.
- **Birds** cross only a view nobody has fought in for 45 seconds, and birdsong waits as long after a blast.
- **Deer** graze in herds of two to four at the edges of quiet woods, walk out of the trees, and bolt back into
  them when troops come within 300 or fighting within 600. They bolt from any troops, seen or not: a herd breaking
  from a wood is a tell that someone is moving there.
- **Hares** sit in the open fields and dart away from troops within 200.
- **Cattle** graze in herds of three to six by the farms and small villages, trot off when war comes, and stay away
  three minutes.
- **Villages** send up thin chimney smoke and, at night, light a few windows that go on and off through the night;
  a village fought near in the last three minutes is dark and still.

Where and when is worked out from fixed numbers and the game clock, so every screen watching a game sees the same.

## User story

As a player, I want the quiet parts of the front to look alive, so that the war feels like it is happening to a real
place, and so that I can read the land: life where it is quiet, and none where the fighting has been.

## Requirements (EARS)

- **GZ-47-R1** (State-driven) While nobody has fought in the view or within 300 of it for 45 seconds, the page shall let a flock of birds cross it on a fair day; otherwise no flock shall start across it, and the sound shall play no birdsong within 45 seconds of a blast.
- **GZ-47-R2** (State-driven) While nobody has fought within 500 of a wood's edge for a minute and no troops stand within 300 of it, the page shall sometimes show a herd of two to four deer grazing there, by day.
- **GZ-47-R3** (Event-driven) When troops of either side, seen by the player or not, come within 300 of a herd of deer, or fighting within 600, the page shall show the deer bolting into the wood, and none shall come back there before the next window.
- **GZ-47-R4** (Event-driven) When troops come within 200 of a hare in an open field, or fighting within 400, the page shall show it darting away from them.
- **GZ-47-R5** (Event-driven) When troops come within 250 of cattle by a farm, or fighting within 500, the page shall show them trotting off, and no cattle shall come back there for three minutes.
- **GZ-47-R6** (State-driven) While nobody has fought within 400 of a village for three minutes, the page shall draw smoke from its chimneys and, at night, a few lit windows that go on and off by the clock; otherwise the village shall be dark and still.
- **GZ-47-R7** (Ubiquitous) The page shall work out where and when the animals and lights are from fixed numbers and the game's clock, with no random source, so the same game shows the same on every screen.
- **GZ-47-R8** (Ubiquitous) The life on quiet ground shall change only the drawing and the sound, so the simulation's state is the same with it on or off.
- **GZ-47-R9** (Optional feature) Where the graphics are on High or Ultra, the page shall draw the life on quiet ground, and the animals only when the camera is zoomed in enough to see them.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- With no fighting a flock may cross; a blast in view keeps flocks away for 45 seconds, and one just outside the
  view does too (GZ-47-R1).
- A quiet start has several herds of deer, each at the edge of a wood and away from troops; a blast at a wood keeps
  deer away for a minute (GZ-47-R2).
- An enemy squad nobody has seen 250 from a herd sends it running into its wood; the herd is gone a moment later
  and stays gone that window; a blast 400 away sends deer off too (GZ-47-R3).
- Hares sit only on open ground and run directly away from a squad 150 off (GZ-47-R4).
- Cattle driven off by a vehicle are still gone after 106 seconds and back after three minutes (GZ-47-R5).
- A blast 200 from a village keeps it dark for three minutes; its windows go on and off through an hour, the same
  for the same time (GZ-47-R6).
- Two looks at the same game over 200 seconds give the same herds, and the game's hash is unchanged
  (GZ-47-R7, R8). The drawing code has no `Math.random` (GZ-42-R11).

Seen in the browser:

- deer, hares, cattle, chimney smoke and lit windows on High, zoomed in; none on Low, and the animals gone when
  zoomed far out (GZ-47-R9);
- a squad walking toward a wood and the deer bolting; a firefight emptying the ground around it.
