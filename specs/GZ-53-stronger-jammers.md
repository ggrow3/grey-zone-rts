# GZ-53: Stronger jammers

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | `client/src/game/sim/structures.ts` (`updateJamming`), `sim/game.ts` (`moveMul`), `sim/units.ts` (`detonate`); `data/units.ts` (the jammer's blurb), `data/text.ts`, `levels/05-jam.ts`, `components/game/ManualPanel.vue` |
| Numbers | `JAM` in `data/rules.ts` |

## Summary

On the real front, electronic warfare is the main thing that stops radio drones. In the game a jammer only took 30
hit points a second from an enemy radio drone inside its 190 bubble. A drone flew at full speed while it bled, so an
FPV (30 hp, 190 a second) got almost to the jammer before it fell, and a Lancet (60 hp) reached the jammer with
hit points to spare and killed it with a full warhead.

Now an emitting jammer does three things to enemy radio drones inside its bubble:

- **They bleed faster.** A drone loses 50 hit points a second, up from 30. Frequency hopping still halves it, to 25.
- **They drift.** A jammed drone flies at 60% of its speed, because its pilot's video breaks up. It spends longer in
  the bubble.
- **They strike blind.** A kamikaze that goes off while jammed does half its warhead's damage. This stacks with the
  half from a net (GZ-6-R9).

What this does to a drone flying straight at the jammer:

| Drone | Before | Now | With Frequency hopping |
|---|---|---|---|
| FPV (30 hp) | falls about 190 in, at the jammer | falls about 70 in | falls about 140 in |
| Lancet (60 hp) | reaches the jammer with 25 hp, full warhead | falls about 120 in, 70 short | reaches it with about 12 hp, half warhead |
| Geran (80 hp) | crosses 360 | falls about 130 in | crosses about 260 |
| Geran-3 (100 hp) | crosses the whole bubble | falls after about 290 | crosses the whole bubble |
| Geran-5 (110 hp) | crosses the whole bubble | just crosses it | crosses the whole bubble |

These are unchanged: fiber-optic FPVs fly through untouched, a jammer never jams its own side's drones, a silent
jammer jams nothing, and Integrated air defence still adds 60 to the bubble (GZ-27-R3).

## User story

As a player, I want a jammer to stop radio drones the way electronic warfare does on the real front, so that a
jammer protects what stands under it, and fiber-optic FPVs and Frequency hopping are the real answers to it.

## Requirements (EARS)

- **GZ-53-R1** (State-driven) While an enemy radio drone is inside the bubble of an emitting jammer, the game shall take 50 hit points a second from it, or 25 if its side has researched Frequency hopping.
- **GZ-53-R2** (State-driven) While a radio drone is jammed, the game shall fly it at 60 percent of its speed.
- **GZ-53-R3** (Event-driven) When a radio kamikaze drone goes off while it is jammed, the game shall do half the damage of its warhead.
- **GZ-53-R4** (Unwanted behaviour) If a drone is fiber-optic or belongs to the jammer's own side, then the game shall not jam it.
- **GZ-53-R5** (State-driven) While a jammer is silent, the game shall not jam any drone.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- A recon quad inside an enemy jammer's bubble loses 50 hit points in a second, and 25 with Frequency hopping
  (GZ-53-R1).
- A jammed Lancet's speed share is 0.6 of its unjammed one, and back to full once out of the bubble (GZ-53-R2).
- An FPV that goes off jammed on a squad does half the damage of one that goes off clean (GZ-53-R3).
- A fiber FPV and the jammer's own Lancet next to it lose nothing; a silent jammer jams nothing, and the same jammer
  emitting does (GZ-53-R4, R5).

## Notes

- The level 5 step that teaches jamming now says 50 hit points a second and the drift.
