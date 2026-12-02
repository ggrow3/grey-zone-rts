# GZ-30: Trade and the technology exchange

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Simulation (`client/src/game/sim/trade.ts`, `logistics.ts`, `commands.ts`), bot, command panel (Trade tab) |
| Numbers | `TRADE` in `client/src/game/data/rules.ts` |

## Summary

Supplies are worth money. A side sells a lot of 50 at the border, or buys a lot that a truck brings home, at a
price that moves with every deal and drifts back over a few minutes. Buying costs half again what selling pays, so
the market is a tool and not a money pump. The goods travel by truck: a raided truck loses the deal.

Technology is traded too. Ukraine deals with NATO, Russia with its partners. A side can sell a licence for an item it
has researched (paid once; it keeps the item), or buy an item outright from a short list that changes every three
minutes, at half again its research cost. The two sides' lists differ, and Ukraine buys only while public support
holds.

## User story

As a commander, I want to turn spare supplies into money and money into supplies or technology, so that a surplus in
one thing can cover a shortage in another, at a price, and the roads to the border are worth guarding.

## Requirements (EARS)

### Supplies for money

- **GZ-30-R1** (Event-driven) When a side sells a lot of supplies, the game shall take 50 from its stock at once and send a truck to its trade border carrying the lot's price.
- **GZ-30-R2** (Event-driven) When a sale truck reaches the trade border, the game shall pay the side the price it carries.
- **GZ-30-R3** (Unwanted behaviour) If a sale truck is destroyed or captured before it reaches the border, then the game shall pay the side nothing for the sale.
- **GZ-30-R4** (Event-driven) When a side buys a lot of supplies, the game shall take its buying price from the side's funds at once and send a truck from the trade border to the headquarters with 50 supplies, added to the stock when it arrives.
- **GZ-30-R5** (Ubiquitous) The game shall set a side's buying price at one and a half times its selling price.
- **GZ-30-R6** (Event-driven) When a side sells a lot, the game shall lower its next selling price by a tenth, and when it buys one, raise it by a tenth, keeping the price between 20 and 200 funds.
- **GZ-30-R7** (Ubiquitous) The game shall move each side's selling price back toward 60 funds a lot over about two minutes.
- **GZ-30-R8** (Unwanted behaviour) If a side's stock holds fewer than 50 supplies, or its funds less than the buying price, then the game shall not sell or buy the lot and shall say why.

### Technology

- **GZ-30-R9** (Event-driven) When a side sells a licence for an item it has researched, the game shall pay it half the item's research cost and leave the item researched.
- **GZ-30-R10** (Unwanted behaviour) If a side tries to sell a licence for an item it has not researched or has already licensed, then the game shall pay nothing.
- **GZ-30-R11** (Event-driven) When Ukraine sells a licence, the game shall raise its public support by 3, to at most 100.
- **GZ-30-R12** (Ubiquitous) The game shall offer each side three items at a time from its own list (Ukraine from NATO, Russia from its partners), moving to the next three every 180 seconds.
- **GZ-30-R13** (Event-driven) When a side buys an item on its offer list that it lacks and whose required item it has, the game shall take one and a half times the item's research cost from its funds and grant the item.
- **GZ-30-R14** (Unwanted behaviour) If the item is not on the side's offer list now, or Ukraine's public support is below 50, then the game shall not sell it and shall say why.

### The computer opponent

- **GZ-30-R15** (Ubiquitous) The computer opponent shall sell supplies when its stock passes 900, buy them when it falls below 250 and it can afford them, sell a licence when its funds fall below 150, and buy an offered item that answers what it sees.

### The page

- **GZ-30-R16** (Ubiquitous) The page shall show a Trade tab with the selling and buying prices, the offered items with their prices and the time until the list changes, and a licence button for each researched item not yet licensed.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- Selling a lot takes 50 from the stock and sends a truck worth 60; at the border it pays 60; the next lot fetches
  54 and costs 81; a second sale whose truck is destroyed pays nothing (GZ-30-R1, R2, R3, R5, R6).
- Buying a lot costs the buying price at once and adds 50 supplies when the truck reaches the headquarters
  (GZ-30-R4).
- Four minutes after a sale the price is back within one of 60 (GZ-30-R7).
- With 40 supplies nothing is sold; with no funds nothing is bought (GZ-30-R8).
- A licence for a researched item pays half its cost once, keeps the item, and adds 3 to Ukraine's support; a second
  licence for it, or one for an unresearched item, pays nothing (GZ-30-R9, R10, R11).
- The offer lists are three items each, differ between the sides, and move on after 180 seconds (GZ-30-R12).
- Ukraine buys an offered item for one and a half times its cost; not with support at 40, and not an item off the
  list (GZ-30-R13, R14).
- A computer opponent with 1000 supplies sells some within two minutes (GZ-30-R15).

Seen in the browser: the Trade tab with its buttons (GZ-30-R16).

## Notes

- A sale truck that is captured pays its captor the lot's price as funds, like any captured truck.
- The trade convoy that already ran every 75 seconds (grain and gas sold at the border, aid coming back) is unchanged.
- In a two-player game both commanders of a side share its stock, funds and prices; either may trade.
- R15's thresholds were 700 and 120; GZ-31 raised them (GZ-31-R3).
