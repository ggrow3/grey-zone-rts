# GZ-15: Snow that settles, and mud

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Simulation (`client/src/game/sim/snow.ts`, `mud.ts`, `game.ts`, `terrain.ts`), renderer, top bar |
| Numbers | `SNOW` and `MUD` in `client/src/game/data/rules.ts` |

## Summary

Weather leaves the ground changed. Snow settles and builds up: the deeper it lies, the slower everything on the
ground moves, and vehicles leave tracks in it that a drone can read. Rain soaks the low ground by the rivers into
mud, where a wheeled vehicle that leaves the road slows down and may bog.

## User story

As a commander, I want the ground to remember the weather, so that a road is worth more after a storm and a
track in the snow tells me where the enemy went.

## Requirements (EARS)

### Snow on the ground

- **GZ-15-R1** (State-driven) While it snows, the game shall add 0.2 cm of snow to the ground each second, up to 30 cm.
- **GZ-15-R2** (Ubiquitous) The game shall never hold more than 30 cm of snow on the ground.
- **GZ-15-R3** (State-driven) While it does not snow, the game shall never add snow to the ground.
- **GZ-15-R4** (State-driven) While it is night and it neither snows nor rains, the game shall melt no snow.
- **GZ-15-R5** (Ubiquitous) The game shall melt lying snow at 0.15 cm a second in rain, 0.04 on a clear day and 0.02 in fog by day, and at half of each in a winter game.
- **GZ-15-R6** (Event-driven) When a winter game starts, the game shall lay 12 cm of snow on the ground.

### Slow going

- **GZ-15-R7** (State-driven) While a squad or a wheeled vehicle is off the roads, the game shall take 40 percent of its speed at 30 cm of snow, and in proportion at less.
- **GZ-15-R8** (State-driven) While a squad or a wheeled vehicle is on a road, the game shall take 14 percent of its speed at 30 cm of snow, and in proportion at less.
- **GZ-15-R9** (Ubiquitous) The game shall take from a tracked vehicle half of what snow takes from wheels and boots.
- **GZ-15-R10** (Ubiquitous) The game shall take no speed from an aircraft for snow on the ground.

### Tracks

- **GZ-15-R11** (State-driven) While at least 2 cm of snow lies, the game shall leave a track behind every ground vehicle that moves.
- **GZ-15-R12** (Ubiquitous) The game shall leave no track behind a squad or an aircraft.
- **GZ-15-R13** (Event-driven) When a unit of a side has a track within its sight, the game shall make that track known to that side from then on.
- **GZ-15-R14** (Ubiquitous) The page shall draw for a player only the tracks known to that player's side.
- **GZ-15-R15** (Event-driven) When 5 cm of snow has fallen since a track was made, the game shall remove that track.
- **GZ-15-R16** (Event-driven) When the snow melts to less than 2 cm, the game shall remove every track.
- **GZ-15-R17** (Ubiquitous) The page shall draw the ground whiter the deeper the snow lies, and shall show the depth in the top bar.

### Mud

- **GZ-15-R18** (State-driven) While it rains, the game shall soak the ground through in 60 seconds.
- **GZ-15-R19** (State-driven) While it does not rain, the game shall dry the ground out in 150 seconds.
- **GZ-15-R20** (Ubiquitous) The game shall treat ground within 90 of a river or of the shore of a reservoir as low ground.
- **GZ-15-R21** (Ubiquitous) The game shall count a vehicle as in mud when it is wheeled, off the road, outside a town, on low ground and the ground is at least 30 percent wet, and at no other time.
- **GZ-15-R22** (State-driven) While a vehicle is in mud, the game shall take half of its speed when the ground is soaked through, and in proportion when it is less wet.
- **GZ-15-R23** (State-driven) While a vehicle is not in mud, the game shall take none of its speed for mud.
- **GZ-15-R24** (State-driven) While a vehicle drives in mud, the game shall give it each second a chance of bogging down of 4 in 100 when the ground is soaked through, and in proportion when it is less wet.
- **GZ-15-R25** (Event-driven) When a vehicle bogs down, the game shall hold it for 8 to 20 seconds and tell its side where it is.
- **GZ-15-R26** (State-driven) While a vehicle is bogged down, the game shall not move it.
- **GZ-15-R27** (State-driven) While a vehicle has been out of a bog for less than 12 seconds, the game shall not bog it again.
- **GZ-15-R28** (Unwanted behaviour) If a truck stands still because it is bogged down, then the game shall not remove it as a truck that has lost its way.
- **GZ-15-R29** (State-driven) While an armed vehicle is bogged down, the game shall still let it fire.
- **GZ-15-R30** (State-driven) While the low ground is mud, the page shall mark it with a brown band along the rivers and shores.

## Diagram

```mermaid
flowchart LR
  S["It snows"] -- "0.2 cm a second" --> D["Snow on the ground<br/>0 to 30 cm"]
  D -- "melts: rain, clear day, fog" --> D
  D -- "slows squads, wheels, tracks" --> M["Speed on the ground"]
  D -- "2 cm or more" --> T["Vehicle tracks"]
  T -- "seen by a unit" --> K["Known to that side"]
  R["It rains"] -- "soaks in 60 s" --> W["Wet ground"]
  W -- "30 percent, low ground, off the road, wheels" --> U["In mud"]
  U -- "slows, and may bog for 8 to 20 s" --> M
```

## Acceptance criteria

- Given snowfall, when a minute passes, then 12 cm lies; it never passes 30 cm (GZ-15-R1, GZ-15-R2).
- Given 10 cm of snow, when 50 seconds of clear day pass, then 8 cm lies; at night none melts; in rain it goes at 0.15 cm a second (GZ-15-R3, GZ-15-R4, GZ-15-R5).
- Given a winter start, then 12 cm lies (GZ-15-R6).
- Given 30 cm of snow, then a squad off the roads moves at 60 percent, on a road at 86 percent, a tank off the roads at 80 percent, and a drone at full speed (GZ-15-R7, GZ-15-R8, GZ-15-R9, GZ-15-R10).
- Given 10 cm of snow, when a tank drives 300 across it beside a squad, then tracks lie behind the tank and none behind the squad; its own side knows them and the other side does not until it looks (GZ-15-R11, GZ-15-R12, GZ-15-R13).
- Given those tracks, when 5 cm more snow falls they are gone, and when the snow melts below 2 cm they are gone (GZ-15-R15, GZ-15-R16).
- Given rain, when 60 seconds pass, then the ground is soaked; when 150 dry seconds pass, it is dry (GZ-15-R18, GZ-15-R19).
- Given soaked ground, then a howitzer off the road beside a river is in mud at half speed, while a tank and a squad at the same place, a howitzer far from water and a howitzer in a town by a river are not (GZ-15-R20, GZ-15-R21, GZ-15-R22, GZ-15-R23).
- Given soaked ground, when twenty guns drive along a river for half a minute, then some bog down, a bogged gun does not move, and it drives on afterwards (GZ-15-R24, GZ-15-R25, GZ-15-R26).
- Given a bogged supply truck, when 15 seconds pass, then it is still there (GZ-15-R28).

All are run by `npm run spec:check` in `client/`.

## Notes

- Depth in the logic is in millimetres, and wetness in 600ths, so that every rate is a whole number.
- The chance in GZ-15-R24 is a draw from the seeded generator, so both players of an online match see the same
  vehicle bog at the same moment.
- A vehicle on a road is spared whatever lies beside it, and so is one inside a town: built-up ground is firm.
