# GZ-1: Rations and the food supply line

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Simulation (`client/src/game/sim/food.ts`, `logistics.ts`, `commands.ts`), top bar |
| Numbers | `FOOD` in `client/src/game/data/rules.ts` |

## Summary

Food is a supply line. Wheat fields send grain to the headquarters larder. The larder feeds the squads near the
headquarters and fills the supply trucks that stock the towns. A squad eats from what is near it. A squad out of
rations fights and moves worse.

## User story

As a commander, I want my infantry to depend on wheat and on trucks, so that holding fields and roads matters as
much as winning fights.

## Requirements (EARS)

### The squad

- **GZ-1-R1** (Ubiquitous) The game shall let a squad carry at most 100 rations.
- **GZ-1-R7** (Ubiquitous) The game shall take one ration from every squad every three seconds.
- **GZ-1-R5** (State-driven) While a squad has no rations, the game shall fire its weapons at 60 percent and move it at 80 percent of normal.
- **GZ-1-R6** (State-driven) While a squad has rations, the game shall apply no hunger penalty to its fire or its speed.
- **GZ-1-R17** (State-driven) While a squad has no rations, the game shall lower its morale.

### Where a squad eats

- **GZ-1-R8** (State-driven) While a squad stands within 300 of its headquarters and the larder is not empty, the game shall refill its rations from the larder at up to 25 a second and shall not let them fall.
- **GZ-1-R9** (State-driven) While a squad stands within 120 of the ring of a town its side holds that is not cut off (GZ-44) and that town has stores, the game shall refill its rations from those stores at up to 25 a second and shall not let them fall.
- **GZ-1-R10** (State-driven) While a squad stands within reach of neither a larder that has rations nor a held town that has stores and is not cut off (GZ-44), the game shall never raise its rations.

### The larder

- **GZ-1-R16** (Event-driven) When a game starts, the game shall put 300 rations in Ukraine's larder.
- **GZ-1-R20** (Ubiquitous) The game shall add 1.8 rations a second to Ukraine's larder from the headquarters kitchens.
- **GZ-1-R12** (Ubiquitous) The game shall send one grain truck every 40 seconds from each unburnt wheat field a side holds.
- **GZ-1-R11** (Event-driven) When a grain truck reaches its headquarters, the game shall add 100 rations to the larder, and 150 if the side has researched Logistics, and twice that if a silo stands by its field (GZ-19).

### Recruiting

- **GZ-1-R2** (Event-driven) When a player gives an otherwise valid order to recruit a squad while the larder holds at least 100 rations, the game shall accept the order and take 100 rations from the larder.
- **GZ-1-R3** (Unwanted behaviour) If a player gives an otherwise valid order to recruit a squad while the larder holds fewer than 100 rations, then the game shall refuse the order as "no rations" and leave the larder unchanged.
- **GZ-1-R4** (Ubiquitous) The game shall take the same 100 rations from the larder for a squad the computer opponent recruits, and shall not let it recruit one with fewer.
- **GZ-1-R21** (Event-driven) When a player cancels a squad that is still in a factory queue, the game shall return its 100 rations to the larder.

### Towns

- **GZ-1-R13** (Ubiquitous) The game shall load a supply truck that leaves for a town with at most 100 rations from the larder.
- **GZ-1-R14** (Ubiquitous) The game shall hold at most 300 rations in a town's stores.
- **GZ-1-R15** (Event-driven) When a supply truck reaches its town, the game shall add its rations to the town's stores up to the limit of 300, counting half as much again if the side has researched Logistics.

### Telling the player

- **GZ-1-R18** (Event-driven) When a squad runs out of rations, the game shall tell its side where, and shall not repeat the message for 25 seconds.
- **GZ-1-R19** (Ubiquitous) The top bar shall show the larder, its change per second and the number of squads without rations.

## Diagram

```mermaid
flowchart LR
  W["Wheat field<br/>grain truck every 40 s"] -- "100 rations" --> L["Headquarters larder<br/>starts at 300, kitchens add 1.8 a second"]
  L -- "squads within 300" --> S1["Squad near the headquarters"]
  L -- "supply truck, up to 100" --> T["Town stores<br/>at most 300"]
  T -- "squads within 120 of the ring" --> S2["Squad at the front"]
  L -- "100 for each squad recruited" --> B["Barracks"]
```

## Acceptance criteria

- Given a new game, then Ukraine's larder holds 300 rations (GZ-1-R16). Russia's start and kitchens are in GZ-31.
- Given a larder of 300, when a squad is recruited, then the larder holds 200 (GZ-1-R2).
- Given a larder of 50, when a squad is ordered, then nothing joins the queue and the larder still holds 50 (GZ-1-R3).
- Given a computer opponent, when it queues a squad, then its larder falls by 100 (GZ-1-R4).
- Given a squad with no rations, then its fire factor is 0.6 and it covers 80 percent of the ground a fed squad covers (GZ-1-R5, GZ-1-R6).
- Given a squad far from its headquarters and from any stocked town, when 30 seconds pass, then it has lost 10 rations (GZ-1-R7, GZ-1-R10).
- Given a squad at 50 rations beside its headquarters or beside a stocked town, when five seconds pass, then it has more, and never more than 100 (GZ-1-R1, GZ-1-R8, GZ-1-R9).
- Given a town with 290 rations and Logistics researched, when trucks keep arriving, then its stores never pass 300 (GZ-1-R14, GZ-1-R15).

All are run by `npm run spec:check` in `client/`.

## Notes

- The eating rate, the refill rate and the kitchens are fractions of a ration a tick. The logic in
  `verification/spec/requirements.yaml` therefore says only which way a squad's rations may move in a second.
- A supply truck pays no funds since GZ-19: a town's money travels on its own cash truck.
