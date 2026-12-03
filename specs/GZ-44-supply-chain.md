# GZ-44: The Front mode's supply chain

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | `client/src/game/sim/supplyline.ts` (the road graph and the cut-off search), `sim/front.ts` (when it runs), `sim/logistics.ts`, `sim/food.ts`, `sim/game.ts` (people and expected income), `bot.ts` (chokepoints), `render/structures.ts`, `render/renderer.ts` (minimap, strategy view, front line), `render/gpu/shaders.ts`, `components/game/TopBar.vue`, `FrontHud.vue` |
| Numbers | `SUPPLY_LINE` in `data/front.ts`: a look every second, a town or headquarters snapped to a road within 220 |

## Summary

In the Front mode a town is only worth holding while your trucks can reach it.

- **The rule.** A town pays and is resupplied only while a road joins it to your headquarters. The road must not pass
  through:
  - a town the enemy holds;
  - the enemy headquarters;
  - a bridge that is down.

  Neutral towns and the gas and wheat sites do not block a road.
- **What a cut-off town does.** Its warehouse stops filling, and no cash truck or supply truck leaves for it. Squads
  beside it cannot eat from its stores, and it adds nothing to the side's people. It still counts toward holding
  every town, so a defender cannot stall a win by blowing a bridge.
- **On screen:**
  - a cut-off town is greyed, with "CUT OFF" under its name and an amber ring on the minimap;
  - the top bar reads "(1 cut off)";
  - both sides are told when a town is cut off, and its side is told when it is linked again.
- **The strategy view.** Holding Tab shows:
  - each side's ground tinted by its towns;
  - a glowing front line where they meet;
  - your supply links, solid when open and dashed when cut.

  The front line also shows faintly while you play, more as you zoom out.
- **Chokepoints.** The computer prefers to attack a town whose capture would cut yours off.

## User story

As a player, I want towns to matter by where they stand on the roads, so that taking the right town or bridge can
cut off half of the enemy's front, the way a chess move can trap a piece.

## Requirements (EARS)

- **GZ-44-R1** (Optional feature) Where the battle uses the Front start, the game shall mark a held town cut off while no road joins it to its side's headquarters without passing a town the enemy holds, the enemy headquarters or a bridge that is down.
- **GZ-44-R2** (State-driven) While a town is cut off, the game shall fill no warehouse there and send it no cash truck or supply truck.
- **GZ-44-R3** (State-driven) While a town is cut off, the game shall let no squad take rations from its stores.
- **GZ-44-R4** (State-driven) While a town is cut off, the game shall leave it out of its side's people growth and expected income.
- **GZ-44-R5** (Ubiquitous) The game shall count a cut-off town toward holding every town.
- **GZ-44-R6** (Event-driven) When a town is cut off, the game shall tell both sides, and when it is linked again, the game shall tell its side.
- **GZ-44-R7** (Event-driven) When a town changes hands or a bridge falls or stands again, the game shall work out the supply line by the next step, and otherwise at least once a second.
- **GZ-44-R8** (Ubiquitous) At the start of a Front battle, the game shall have every held town linked.
- **GZ-44-R9** (State-driven) While the player holds Tab in a Front battle, the page shall show each side's ground, the front line between them and the player's supply links, solid when open and dashed when cut.
- **GZ-44-R10** (State-driven) While a computer side chooses a town to attack in a Front battle, it shall prefer a town whose capture would cut enemy towns off from their headquarters.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- On the Kharkiv map, with Ukraine holding only Shebekino and Russia every other town, Shebekino is cut off. With
  Ukraine holding Zolochiv as well, Zolochiv is linked (GZ-44-R1).
- A cut-off town's warehouse does not fill in ten seconds (GZ-44-R2).
- A hungry squad beside a cut-off town's stores takes nothing from them (GZ-44-R3).
- The expected income is lower with a town cut off than with it linked (GZ-44-R4).
- Holding every town still counts while one of them is cut off (GZ-44-R5).
- A cut-off notice reaches both sides (GZ-44-R6).
- One step after the towns change hands, the cut-off town is marked (GZ-44-R7).
- No town is cut off at the start (GZ-44-R8).
- With Ukraine holding two linked towns, one behind the other, Russia's capture of the near one counts as cutting
  the far one off (GZ-44-R10).

Seen in the browser:

- a greyed town with "CUT OFF", the minimap ring and the top bar count (GZ-44-R1);
- the strategy view on Tab, with the front line and the links (GZ-44-R9).
