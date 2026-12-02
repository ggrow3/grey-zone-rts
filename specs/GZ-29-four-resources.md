# GZ-29: Four resources, one supply line

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Simulation (`client/src/game/sim/food.ts`, `movement.ts`, `logistics.ts`, `units.ts`, `commands.ts`, `economy.ts`), bot, top bar, panels, levels 1, 2, 4, 7, 8, 9, 11 |
| Numbers | `FOOD` and `SUPPLY` in `client/src/game/data/rules.ts` |

## Summary

A side now runs on four things: funds, people, power and supplies. Rations, fuel and shells were three meters that
did much the same job; they are now one stock of supplies at the headquarters. Wheat fields and gas sites fill it by
truck, and squads, vehicles, shells and bombs all draw on it. The fuel cap from gas is gone. Cutting a supply road now
starves a whole front at once, so raids, escorts, bridges and minefields matter more.

## User story

As a commander, I want a few resources that each matter, so that I can see what my army is short of and fix it by
taking ground or guarding a road, not by reading ten meters.

## Requirements (EARS)

### What a side can see

- **GZ-29-R1** (Ubiquitous) The page shall show a side's funds, people, power and supplies in the top bar, each explained when the pointer rests on it.

### Vehicles run on supplies

- **GZ-29-R2** (Ubiquitous) The game shall give each tank, IFV, mobile air defence, jammer, howitzer and rocket launcher a supply meter of 100, which falls by 0.4 a second while it moves and by 0.04 a second while it stands.
- **GZ-29-R3** (Ubiquitous) The game shall refill a vehicle's supply meter as it refills a squad's: from the headquarters stock within 300 of the headquarters, or from the stores of a held town within 120 of its ring.
- **GZ-29-R4** (State-driven) While a vehicle's supply meter is empty, the game shall move it at 35 percent of its speed.
- **GZ-29-R5** (Ubiquitous) The game shall not limit how many vehicles a side may have by the gas it holds.

### Everything is paid from the stock

- **GZ-29-R6** (Event-driven) When a player or the computer opponent queues a squad or a vehicle, the game shall take 100 supplies from its stock, and give them back if the order is cancelled.
- **GZ-29-R7** (Unwanted behaviour) If a side's stock holds fewer than 100 supplies, then the game shall not queue a squad or a vehicle for it and shall say why.
- **GZ-29-R8** (Event-driven) When a gun takes shells beside a depot or the headquarters, or from an ammunition truck, the game shall take 3 supplies from the stock for each shell, and shall hand over only the shells the stock can pay for.
- **GZ-29-R9** (Event-driven) When a heavy bomber lands to rearm, the game shall take 10 supplies from the stock for each bomb it loads, and load only the bombs the stock can pay for.
- **GZ-29-R10** (Unwanted behaviour) If a heavy bomber has no bombs and the stock cannot pay for one, then the game shall keep it on the ground until the stock can.

### Where supplies come from

- **GZ-29-R11** (Event-driven) When an oil truck from a gas site reaches its headquarters, the game shall add 100 supplies to the stock (half again with Logistics reform) and no funds.
- **GZ-29-R12** (Unwanted behaviour) If a side's pipeline is cut, then the game shall send no oil trucks from its gas sites.

### The tutorial

- **GZ-29-R13** (Ubiquitous) The first campaign level shall explain the four resources and ask the player to take a third wheat field; the second shall ask the player to read the Power meter while drones charge.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- A tank far from home loses 0.04 a second standing and 0.44 a second driving; with an empty meter it moves at 35%
  of its speed; beside the headquarters it fills again from the stock (GZ-29-R2, GZ-29-R3, GZ-29-R4).
- With twenty tanks on the map a side still queues another; queueing it takes 100 from the stock and cancelling gives
  them back; with 50 in the stock nothing is queued (GZ-29-R5, GZ-29-R6, GZ-29-R7).
- A howitzer beside the headquarters gains a shell and the stock falls by 3; with an empty stock it gains none; an
  ammunition truck with 9 in the stock hands over three shells (GZ-29-R8).
- An empty bomber that lands with 5 in the stock stays on the ground without bombs; with 100 it loads two and the
  stock falls by 20 (GZ-29-R9, GZ-29-R10).
- An oil truck adds 100 supplies and no funds; with the pipeline cut no oil truck leaves (GZ-29-R11, GZ-29-R12).
- Level 1 has the Four resources and Take the wheat objectives; level 2's Charging objective names the Power meter
  (GZ-29-R13).

Seen in the browser: Funds, People, Power and Supplies in the top bar with their explainers (GZ-29-R1).

## Notes

- GZ-1 still holds for squads, with its rations now called supplies and its larder the supply stock. The formal
  records for GZ-1 in `verification/spec/requirements.yaml` keep the old words.
- GZ-10-R11 is amended: the computer opponent pays the same funds, people, power and supplies as a player.
- Russia's stock starts bigger and its kitchens add more (GZ-31-R1, GZ-31-R2).
- Charging was already the spare power of the grid; it is now shown as the Power meter (drones charging of the spare
  power) instead of a separate number.
- Mercenaries already cost only funds, so no wage meter needed folding in.
- The Liutyi and the motorcycle were on the old fuel list. The Liutyi is a one-way drone and no longer counts; the
  motorcycle squad is a squad and eats like one.
