# GZ-36: Units that look like real vehicles and drones

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Drawing only: `client/src/game/render/vehicles.ts`, `aircraft.ts`, `units.ts` |

## Summary

Vehicles and aircraft are drawn as what they are, seen from above, instead of flat silhouettes in their side's
colour.

- Ground vehicles are painted in camouflage, with the side's marking on top and a ring in the side's colour
  underneath.
- A turret turns apart from its hull, tracks move while driving, and cages show once researched. A badly hurt
  vehicle smokes.
- Drones and Gerans are their real airframes, with spinning rotors and propellers.
- Squads stay as round markers.

Hulls, turrets and airframes are painted once into cached images, so a crowded screen draws faster than before.

## User story

As a player, I want to see tanks, trucks and drones rather than coloured shapes, so that the battlefield looks real
and I can tell what is what at a glance.

## Requirements (EARS)

- **GZ-36-R1** (Ubiquitous) The page shall draw every vehicle, the motorcycle group, every drone and every Geran as its real shape seen from above, and squads as round markers.
- **GZ-36-R2** (Ubiquitous) The page shall paint a side's ground vehicles in camouflage, mark them with the side's marking (a blue-and-yellow stripe for Ukraine, a red band for Russia), and draw a ring in the side's colour under each ground vehicle and around each aircraft.
- **GZ-36-R3** (Ubiquitous) The page shall turn a vehicle's turret to the unit's facing and its hull to the way it last moved.
- **GZ-36-R4** (State-driven) While a tracked vehicle drives, the page shall move the tread marks on its tracks; while an aircraft flies, the page shall spin its rotors or propeller.
- **GZ-36-R5** (State-driven) While a side has the anti-drone cages, the page shall draw a cage over its tanks' and IFVs' turrets.
- **GZ-36-R6** (State-driven) While a ground vehicle is below 40% health and the graphics are High, the page shall draw smoke rising from it.
- **GZ-36-R7** (State-driven) While the view is zoomed out past 0.6, the page shall drop a vehicle's fine detail and widen its ring.
- **GZ-36-R8** (Ubiquitous) The page shall draw a fiber-optic FPV trailing its line, and a heavy bomber with a bomb slung under it while it has one.
- **GZ-36-R9** (Ubiquitous) The game shall run the same simulation, to the same digest, whether its units are drawn as vehicles or as shapes.

## Acceptance criteria

- `npm run validate` finds vehicle or aircraft art for every unit type except the squads (GZ-36-R1).
- `npm run sim:check -- --compare` against main's digest matches (GZ-36-R9).
- Seen in the browser, with screenshots: every vehicle for both sides, the turret turned apart from the hull, every
  airframe (GZ-36-R1 to GZ-36-R8).
- Script time to draw 84 vehicles at once:

  | Zoom | Old shapes (ms) | New art (ms) |
  |---|---|---|
  | 1 | 2.05 | 1.87 |
  | 0.4 | 6.21 | 1.39 |

## Notes

- The hull's heading is kept only by the drawing: the game has one angle per unit, which points at the target when
  firing.
- Clicking, selection rings, health bars and tags still use the unit's drawn radius, so selecting is unchanged.
- The images are cached by type, side, size, zoom step, detail and tread position; the cache is cleared past 600.
