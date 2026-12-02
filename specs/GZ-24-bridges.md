# GZ-24: Bridges cut and rebuilt

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Simulation (`client/src/game/sim/bridges.ts`, `movement.ts`, `combat.ts`), terrain (`client/src/game/terrain.ts`), renderer, bot |

## Summary

Rivers stop everything on the ground except at bridges. The road and rail bridges of the map can now be brought
down and are rebuilt by engineers, and a pontoon bridge can be laid where there is no bridge at all. A crossing
in the middle of a town stays.

## User story

As a commander, I want to cut the enemy's road across a river and to bridge it where he does not expect me, so
that rivers shape the campaign and supply lines can be broken and mended.

## Requirements (EARS)

### The bridges of the map

- **GZ-24-R1** (Ubiquitous) The game shall start every road and rail bridge of the map standing, with 600 health.
- **GZ-24-R2** (Ubiquitous) The game shall keep a river crossing at the centre of a town open whatever lands on it.
- **GZ-24-R3** (Event-driven) When a glide bomb or a missile lands within 60 of a standing bridge, the game shall bring the bridge down.
- **GZ-24-R4** (Event-driven) When a shell of 50 damage or more lands within 30 of a standing bridge, the game shall take the shell's damage from the bridge's health, and shall bring the bridge down when none is left.
- **GZ-24-R5** (State-driven) While a bridge is down, the game shall keep ground units from crossing the river there.
- **GZ-24-R6** (State-driven) While a bridge is down, the game shall plan no road route over it.
- **GZ-24-R7** (Event-driven) When a bridge goes down or is rebuilt, the game shall plan again the route of every ground unit that is following a road.

### Rebuilding

- **GZ-24-R8** (State-driven) While a fallen bridge lies within 600 of a headquarters or of a held town and no ground unit of the other side is within 250 of it, the game shall count down 60 seconds of engineers' work for the nearest such side.
- **GZ-24-R9** (Event-driven) When the engineers' work on a fallen bridge is done, the game shall stand the bridge up again with full health.

### Pontoon bridges

- **GZ-24-R10** (Event-driven) When a player orders a squad within 90 of a river to put a pontoon across, the game shall keep the squad at work for 8 seconds and then start a pontoon bridge on the nearest point of the river (GZ-25).
- **GZ-24-R11** (State-driven) While a finished pontoon bridge stands, the game shall let ground units of both sides cross the river there.
- **GZ-24-R12** (Event-driven) When a pontoon bridge is destroyed, the game shall close the crossing it made.

### The page and the computer

- **GZ-24-R13** (State-driven) While a bridge is down, the page shall mark it on the map and the minimap for both sides, and shall show the engineers' progress.
- **GZ-24-R14** (Optional feature) Where the computer has a glide bomb to spend and a standing bridge lies between 250 and 1100 from the enemy headquarters, the computer shall sometimes put the bomb on that bridge.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- Given a new game, then every bridge stands with 600 health, and none of them is a town crossing (GZ-24-R1).
- Given a strike on the crossing in the middle of a town, then ground units still cross there (GZ-24-R2).
- Given a glide bomb ordered onto a bridge, then the bridge is down when it lands (GZ-24-R3).
- Given six howitzer shells of 95 on a bridge, then it stands; the seventh brings it down. A shell of 40 does nothing, and so does a shell 50 away (GZ-24-R4).
- Given a bridge with no other crossing near, then a step across the river beside it is allowed while it stands and refused while it is down; a tank sent across arrives while it stands and does not while it is down (GZ-24-R5).
- Given a route planned across that bridge, when the bridge is down, then no route planned between the same points passes over it (GZ-24-R6, GZ-24-R7).
- Given a fallen bridge within 600 of a headquarters, then it stands again after 60 seconds; with an enemy tank beside it, it does not (GZ-24-R8, GZ-24-R9).
- Given a river far from any bridge, then a squad 200 from it cannot put a pontoon across and a squad 30 from it can; once built, a step across there is allowed, and refused again when the pontoon is destroyed (GZ-24-R10, GZ-24-R11, GZ-24-R12).

Seen in the browser: a fallen bridge is drawn broken with "bridge down" and a progress bar, and marked on the
minimap (GZ-24-R13).

## Notes

- The plan called for the repair crews of GZ-7 to drive to a fallen bridge. This follows the pumping stations
  instead: engineers of the side whose ground it is rebuild it on a timer, and stop while the enemy is beside it.
- A supply or cash truck that cannot reach its destination is removed, as before; with a bridge down and no
  other crossing in reach, the trucks of that road are lost until it is rebuilt.
- A fallen bridge is known to both sides at once.
- The pontoon is added to the GZ-8 durability table (150).
- GZ-24-R14 has no check of its own.
