# GZ-31: Russia's deeper supply line, and a computer that buys what it can afford

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Simulation (`client/src/game/sim/food.ts`, `game.ts`), bot (`client/src/game/bot.ts`), top bar, faction comparison |
| Numbers | `FOOD.start` and `FOOD.kitchens` in `client/src/game/data/rules.ts`; `BOT_TRADE` in `client/src/game/bot.ts` |

## Summary

Once supplies ran squads, vehicles, shells and bombs, Russia was always short. Its mass army ate more, it held fewer
fields early, and its computer sat on unspent money it could not turn into troops. In computer-vs-computer games
Ukraine won 11 of 18.

Russia's army is now fed by rail from its own interior. Its headquarters stock starts bigger and its kitchens add
more each second. The computer opponent, on either side, now buys supplies sooner and more often when it has the
money, sells only a real surplus, and stops building heavy bombers when it can't pay for their bombs. Over 24
computer-vs-computer games on both maps, Ukraine won 9, Russia 11, and 4 ended without a winner.

## User story

As a player on either side, I want the two sides to win about as often as each other, so that choosing Russia or
Ukraine is a choice of style and not of difficulty.

## Requirements (EARS)

### Russia's supply line

- **GZ-31-R1** (Event-driven) When a game starts, the game shall put 300 supplies in Ukraine's stock and 450 in Russia's.
- **GZ-31-R2** (Ubiquitous) The game shall add 1.5 supplies a second to Ukraine's stock and 2.5 a second to Russia's from the headquarters kitchens.

### The computer opponent

- **GZ-31-R3** (State-driven) While a computer opponent's stock holds fewer than 250 supplies, the computer opponent shall buy a lot of supplies every 12 seconds if it keeps 150 funds after the price, and two lots if it holds more than 800 funds.
- **GZ-31-R4** (State-driven) While a computer opponent's stock holds fewer than 200 supplies, or it has 6 heavy bombers, the computer opponent shall not build a heavy bomber.

### The page

- **GZ-31-R5** (Ubiquitous) The page shall show the player's own side's kitchens in the Supplies explainer, and both sides' starting stock and kitchens in the faction comparison.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- A new game starts Ukraine with 300 supplies and Russia with 450 (GZ-31-R1).
- With no squads or vehicles, Ukraine's stock grows by 15 in ten seconds and Russia's by 25 (GZ-31-R2).
- A computer opponent with no supplies and 3000 funds buys two lots on one trade turn (GZ-31-R3).
- A computer opponent held at an empty stock builds no heavy bomber in seven minutes, and one with 6 bombers and a
  full stock builds no seventh (GZ-31-R4).

Seen in the browser: the Supplies explainer when playing Russia, and the faction comparison (GZ-31-R5).

## Notes

- GZ-1-R16 and GZ-1-R20 now give Ukraine's figures; Russia's are here.
- GZ-30-R15 is amended for the computer's new thresholds: it sells above 900 and buys below 250.
- Ukraine's assault robots still run on power, not supplies. That difference was looked at and left alone.
- The balance runs are computer against computer at difficulty 0.95, 20 minutes at most, on kharkiv and sumy, seeds
  1 to 12. Before: Ukraine 8, Russia 2, 2 draws on seeds 1 to 6.
- Later (with hit chance and the weapon rules of GZ-33) Russia won 14 of 24 games to Ukraine's 8 at 3 a second;
  R2 was eased to 2.5.
