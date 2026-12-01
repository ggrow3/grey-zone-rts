# GZ-6: Anti-drone nets

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Simulation (`client/src/game/sim/structures.ts`, `combat.ts`, `units.ts`) |
| Numbers | `NET_LINE` in `client/src/game/data/rules.ts`, `netR` in `data/structures.ts` |

## Summary

A net catches most FPVs that fly into it. Drones barely scratch the cable, so clearing a net takes guns, armor or
a glide bomb. The cable works both ways: a gun under a net cannot fire.

## User story

As a commander, I want a net to be a real obstacle to drones and a real cost to my own guns, so that where I
string one is a decision.

## Requirements (EARS)

- **GZ-6-R1** (Event-driven) When a drone that nets can catch flies within 95 of an enemy net, the game shall catch and destroy it 85 times in 100.
- **GZ-6-R2** (Event-driven) When a weapon from the air hits a net or a net tunnel, the game shall take one quarter of the damage from it.
- **GZ-6-R3** (Event-driven) When a weapon from the ground hits a net or a net tunnel, the game shall take the full damage from it.
- **GZ-6-R4** (Unwanted behaviour) If a howitzer or rocket launcher is ordered to fire while it stands under a built net of either side, then the game shall hold its fire.
- **GZ-6-R5** (Event-driven) When a howitzer or rocket launcher that has shells, stands under no net and has its target in range is ordered to fire, the game shall fire.
- **GZ-6-R6** (Event-driven) When a gun first comes under a net, the game shall tell its side once, and again only after the gun has left and come back.
- **GZ-6-R7** (State-driven) While a squad or a truck stands under a net of its own side, the game shall spare it the damage of the kill zone.
- **GZ-6-R8** (Ubiquitous) The game shall let heavy bombers, Gerans and every other aircraft that nets cannot catch fly over a net.

## Acceptance criteria

- Given a net, when 100 damage arrives from the air, then it loses 25 hit points; from the ground, 100 (GZ-6-R2, GZ-6-R3).
- Given a howitzer with shells and a target in range, when it is ordered to fire, then shells leave; with a net over it, none do (GZ-6-R4, GZ-6-R5).

All are run by `npm run spec:check` in `client/`.

## Notes

- The catch in GZ-6-R1 is a draw from the seeded generator. It has no check of its own.
- Damage in GZ-6-R2 and GZ-6-R3 is the damage after the weapon's own multiplier against buildings.
