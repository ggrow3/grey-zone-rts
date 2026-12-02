# GZ-27: Research that grants abilities

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Tables (`client/src/game/data/upgrades.ts`), simulation (wherever `g.upgrades` is read), research panel, campaign, bot |

## Summary

The research tree shrinks from 27 items to 17 in five branches. Most items now unlock something a player can do:
kits for squads, minefields and pontoons, smoke, fixed-wing drones, autonomy. The stat steps that remain are
merged into fewer, bigger ones, and five pure stat bumps are gone.

## User story

As a commander, I want each research choice to open a new way of fighting, so that what I research first is a plan
and not a percentage.

## Requirements (EARS)

### The tree

- **GZ-27-R1** (Ubiquitous) The game shall offer seventeen research items in five branches: Drones (Signal relay, Drone swarm control, Full autonomy, Frequency hopping, Launch rails), Infantry (Anti-tank kits, Air-defence kits, Combat engineers, Medevac and training), Guns and armour (Smoke rounds, Anti-drone cages), Air defence (Integrated air defence, Patriot or S-400 coverage) and Economy (Logistics reform, Thermal cameras, Mobilization wave, Aid package).
- **GZ-27-R2** (State-driven) While a side has researched Signal relay, the game shall add 400 to its control range, 120 to the hunting reach of its drones, and keep a drone that loses its squad flying for 10 seconds instead of 4.
- **GZ-27-R3** (State-driven) While a side has researched Integrated air defence, the game shall add 40 to the range of its ground anti-air against drones, take 15 percent from the dodge of the drones it fires at, and add 60 to the reach of its jammers.
- **GZ-27-R4** (State-driven) While a side has researched Logistics reform, the game shall add half again to what its trucks deliver and take no crew for them.
- **GZ-27-R5** (State-driven) While a side has researched Thermal cameras, the game shall let everything of that side see 25 percent farther, its drones 30 percent farther again, and its drones see as far at night as by day.
- **GZ-27-R6** (State-driven) While a side has researched Medevac and training, the game shall double how fast its hospitals heal and how fast people join it.

### Abilities behind research

- **GZ-27-R7** (Unwanted behaviour) If a side that has not researched Combat engineers orders a minefield or a pontoon bridge, then the game shall build nothing and say that research is needed.
- **GZ-27-R8** (Unwanted behaviour) If a side that has not researched Smoke rounds orders smoke, then the game shall fire nothing and say that research is needed.

### Keeping what was earned

- **GZ-27-R9** (Event-driven) When a campaign level starts with research carried from earlier levels under a name from before this tree, the game shall grant the item it became, and shall drop an item that was cut.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- The tree has the seventeen items in the five branches, and every item that names another as required names one that exists (GZ-27-R1).
- A squad's control range, a drone's hunting reach and its time without a squad grow as R2 says with Signal relay (GZ-27-R2).
- An air-defence vehicle's range against drones grows by 40 and a jammer's reach by 60 with Integrated air defence (GZ-27-R3).
- A truck needs no crew with Logistics reform (GZ-27-R4).
- A drone sees 1.25 times 1.3 as far with Thermal cameras, and the same at night as by day (GZ-27-R5).
- Without Combat engineers no squad starts a minefield or a pontoon; without Smoke rounds no gun fires smoke (GZ-27-R7, GZ-27-R8).
- A campaign carrying Terminal guidance, Training center and Hardened airframes starts the next level with Signal relay and Medevac and training (GZ-27-R9).

## Notes

- Cut outright: Hardened airframes, Evasive flight profiles, AI terminal guidance, Ammunition stocks, Extended-range
  shells. With AI terminal guidance gone, drone-against-drone fire always has its extra 25% miss.
- Merged: Terminal guidance, Signal repeaters and Relay drones into Signal relay; Radar-cued gunnery, Drone gunnery
  school and Stronger jammers into Integrated air defence; Robot logistics into Logistics reform; Satellite feeds and
  the drone half of Thermal cameras into Thermal cameras; Training center into Medevac and training.
- GZ-21 (smoke), GZ-23 (minefields) and GZ-24-R10 (pontoons) work as written once the research is done.
- GZ-27-R6 has no check of its own.
