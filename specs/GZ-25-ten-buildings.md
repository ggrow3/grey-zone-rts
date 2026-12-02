# GZ-25: Ten buildings

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Tables (`client/src/game/data/structures.ts`), simulation (`client/src/game/sim/commands.ts`, `game.ts`, `setup.ts`), command and selection panels, controller |

## Summary

The Build tab shrinks from 15 entries to 10 by merging buildings that did the same job. Nothing a player could do
is lost: the merged entries still produce every building they did, through placement, an in-place upgrade, or a
squad's order.

## User story

As a player, I want fewer buildings that each matter, so that I spend my attention on where to put them rather than
on which of two similar ones to pick.

## Requirements (EARS)

- **GZ-25-R1** (Ubiquitous) The page shall offer ten entries on the Build tab: generator, pylon, anti-drone net, site works, field hospital, radar post, barracks, drone works, armor plant and artillery depot.
- **GZ-25-R2** (Unwanted behaviour) If a player orders a building that is not on the Build tab, other than the road net tunnel, then the game shall ignore the order.
- **GZ-25-R3** (Event-driven) When a player places site works beside a gas site, the game shall build a gas derrick, and when beside a wheat field, a grain silo.
- **GZ-25-R4** (Unwanted behaviour) If a player places site works beside no gas site or wheat field, then the game shall build nothing and say where site works go.
- **GZ-25-R5** (Event-driven) When a player places an anti-drone net with Ctrl held, the page shall order the road net tunnel instead.
- **GZ-25-R6** (Event-driven) When a player upgrades a finished generator, the game shall take the difference between the cost of a power plant and of a generator, and turn the generator into a power plant under construction.
- **GZ-25-R7** (State-driven) While a power plant is under construction, the game shall take no power from it.
- **GZ-25-R8** (Unwanted behaviour) If a player upgrades a generator that is unfinished, that a teammate holds, or without the funds, then the game shall leave it as it is.
- **GZ-25-R9** (Ubiquitous) The game shall have no EW station, and shall start neither side with one.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- The Build tab lists exactly the ten entries, and an order to place a power plant, a derrick, a pontoon or a headquarters directly builds nothing (GZ-25-R1, GZ-25-R2).
- Site works placed beside a held gas site become a derrick, beside a held wheat field a silo; placed in an empty field, nothing is built and the message says where they go (GZ-25-R3, GZ-25-R4).
- A finished generator, upgraded with 1000 funds, leaves 400 funds and a power plant that is under construction and gives no power; twenty seconds later it gives 90 (GZ-25-R6, GZ-25-R7).
- An unfinished generator, one with 100 funds, or one the other player holds, is not upgraded (GZ-25-R8).
- No building of a new game is an EW station, and no table holds one (GZ-25-R9).

Seen in the browser: Ctrl-click with the net selected lays five along a road; the Upgrade button on a selected
generator (GZ-25-R5).

## Notes

- Kept as buildings in the tables, produced by the merged entries: power plant (upgrade), road net tunnel (Ctrl),
  gas derrick and grain silo (site works), pontoon bridge (a squad's order, GZ-24-R10).
- A derrick and a silo now cost the same, 350, and take 12 seconds.
- GZ-2-R8, about the EW station's power, is withdrawn.
- Placing a building now checks that it is on the Build tab. Before, an order could name any building, including a
  headquarters.
