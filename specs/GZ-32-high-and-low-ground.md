# GZ-32: High ground and low ground, and the shadows hills cast in the fog

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Map data (`client/src/game/maps/*.ts` `hills`), terrain (`client/src/game/terrain.ts`), simulation (`sim/game.ts`, `vision.ts`, `combat.ts`, `movement.ts`, `setup.ts`), bot, drawing (`render/relief.ts`, `renderer.ts`, `terrainCanvas.ts`), selection panel, manual, level 2 |
| Numbers | `HEIGHT` in `client/src/game/data/rules.ts` |

## Summary

Until now the maps were flat and fog of war was circles of sight that nothing blocked. Each map now has hand-placed
hills and ridges. The ground along its rivers is low. So the land is on three levels: low ground, ground and high
ground.

High ground sees and shoots farther, and aims better downhill. A hill between two units hides each from the other
unless one of them stands on high ground or flies. Inside your sight, the ground a hill hides stays dark in the fog, so
you can see where an enemy could be waiting. Drones fly over every hill, which makes recon worth more where the ground
is broken. Climbing a hill off the road is slow.

## User story

As a commander, I want ground that is worth holding and ground that hides, so that where I stand matters as much as
what I build, and a hill on the way to a town is something to take or to go around.

## Requirements (EARS)

### The levels

- **GZ-32-R1** (Ubiquitous) The game shall divide each map into squares 40 wide, each on one of three levels: high ground inside the map's hills and ridges, low ground within 90 of a river or reservoir, and ground everywhere else.

### Sight

- **GZ-32-R2** (Ubiquitous) The game shall multiply the sight of a unit or building on high ground by 1.3 and on low ground by 0.85, and leave a drone in the air unchanged.
- **GZ-32-R3** (Unwanted behaviour) If a high-ground square lies between an eye and what it looks at, and neither of them stands on high ground or flies, then the game shall not let the eye see it.
- **GZ-32-R4** (Ubiquitous) The game shall treat a drone in the air as above every hill, so that no hill hides it and no hill hides anything from it.
- **GZ-32-R5** (Unwanted behaviour) If a hill hides an enemy building from every eye of a side, then the game shall not let that side find the building.
- **GZ-32-R6** (Ubiquitous) The page shall keep dark, inside the player's sight, the ground a hill hides from every eye of the player's side, on the map and on the minimap.

### Fire and movement

- **GZ-32-R7** (Ubiquitous) The game shall let a ground unit on high ground fire direct fire 15% farther.
- **GZ-32-R8** (Event-driven) When a ground unit on high ground fires directly at a target off it, the game shall add 15 points to its chance to hit, and when a ground unit off high ground fires at a target on it, take 15 points away.
- **GZ-32-R9** (State-driven) While a ground unit off the road moves with high ground one square ahead and is not yet on high ground, the game shall move it at 0.8 of its speed.

### The page and the campaign

- **GZ-32-R10** (Ubiquitous) The page shall draw high ground lighter with a contour at its edge and low ground darker, over the painted map and over the map tiles.
- **GZ-32-R11** (Ubiquitous) The page shall say on the selection panel which level a selected ground unit stands on and what that level does.
- **GZ-32-R12** (Ubiquitous) The second campaign level shall explain high and low ground and ask the player to walk a squad onto the hill it marks.

### The computer opponent

- **GZ-32-R13** (Ubiquitous) The computer opponent shall post its guns on high ground within 250 of their firebase, and gather its columns on high ground within 250 of its staging point, where there is some.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- A hill's centre is high ground, a point on a river is low ground, and open ground away from both is ground
  (GZ-32-R1).
- A squad's sight circle is 1.3 times as wide on a hill and 0.85 times on the river as on open ground (GZ-32-R2).
- Two air-defence squads 240 apart, one on each side of the Lyptsi ridge, do not see each other. A squad on the ridge
  sees the far one, and so does a Mavic in the air above the ridge (GZ-32-R3, GZ-32-R4).
- An enemy building behind the ridge stays unfound (GZ-32-R5).
- A squad on a hill reaches 15% farther; its aim at a squad below is 15 points better, and that squad's aim back up
  15 points worse; between level ground and the low ground by a river the aim does not change (GZ-32-R7, GZ-32-R8).
- Off the road, a unit just below a hill heading up moves at 0.8 of its speed; heading away, or on a road, at full
  speed (GZ-32-R9).
- The level 2 high-ground objective is done once a squad stands on high ground (GZ-32-R12).

Seen in the browser: the shading and contours on both maps, the shadow behind a hill and how it opens when a drone flies
over, and the panel's Ground line (GZ-32-R6, GZ-32-R10, GZ-32-R11). Seen in balance runs: the computer's guns on
the hills (GZ-32-R13).

## Notes

- Hills go in a map's `hills` list as `[lat, lon, radius]` or a ridge `[[lat, lon], [lat, lon], half-width]`, in the
  same old pixel scale as forests. Each map has a ridge across the middle, a hill by each flank town, and one behind
  each front.
- Only high ground blocks sight. A valley doesn't hide what is in it from the plain; low ground only sees less far.
- Artillery ignores hills, but it still needs eyes on its target; a shell at a point no eye sees scatters wider, as
  before.
- GZ-21 (smoke) and GZ-22 (ghosts) are unchanged, but "in sight" in them now also means "with no hill in between".
- The counter-battery radar and the drone kill zone ignore hills: radar is not sight, and an armed drone is in the air.
- GZ-32-R8 first changed the damage (×1.15 downhill, ×0.85 uphill); GZ-33 made direct fire hit by chance and
  R8 now changes the aim instead, and only where one end is on a hill: aiming down into a river valley from the
  plain gave a 15-point edge against the Ukrainian headquarters, which sits in one, and Russia won every kharkiv game.
- The simulation is about 12% slower: 2,440 ms per minute of computer-vs-computer play, against 2,180 before.
