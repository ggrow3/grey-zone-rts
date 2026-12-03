# GZ-40: Drones for NATO, an F-16 for Ukraine

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Simulation (`client/src/game/sim/nato.ts`, `trade.ts`, `logistics.ts`, `units.ts`, `combat.ts`, `vision.ts`), the computer player (`bot.ts`), the Trade tab, the selection panel, drawing (`render/aircraft.ts`), manual |
| Numbers | `NATO` in `client/src/game/data/rules.ts`; `f16` in `data/units.ts` |

## Summary

Ukraine can now trade with NATO for a fighter. It earns NATO credit three ways: by flying its own drones over the
western border, by licensing its drone technology (the licence still pays funds as well), and by sending lots of
supplies by truck. With 450 credit, and support at 50% or more, NATO sends an F-16. The jet patrols where it is
sent and hunts drones with missiles, best against the big ones. When its fuel or missiles run out it flies back over
the border, rearms out of reach, and returns to its patrol. Air defence can shoot it down, and losing it costs
support. Russia has no such deal.

## User story

As Ukraine's commander, I want to turn my drone industry into an F-16 from NATO, so that I can answer the Geran
waves with a fighter.

## Requirements (EARS)

- **GZ-40-R1** (Event-driven) When Ukraine sends its drones to NATO, the game shall fly them to the western border and add NATO.droneRate (1.5) credit per point of each drone's cost when it gets there, and nothing for a drone lost on the way.
- **GZ-40-R2** (Event-driven) When Ukraine sells a licence for an item of drone technology (NATO.droneTech), the game shall add the licence's pay to NATO credit as well as to funds.
- **GZ-40-R3** (Event-driven) When Ukraine sends a lot of supplies to NATO, the game shall take the lot from the stock and add NATO.supplyCredit (90) credit when its truck reaches the border, and no funds.
- **GZ-40-R4** (Event-driven) When Ukraine asks for an F-16 with NATO.f16Credit (450) credit and support at TRADE.supportMin (50%) or more, the game shall take the credit and fly an F-16 in from the western border.
- **GZ-40-R5** (Unwanted behaviour) If Ukraine is short of credit or support, or already has an F-16, or Russia asks, then the game shall send no fighter.
- **GZ-40-R6** (Ubiquitous) The game shall make the F-16 shoot down a Geran faster than an interceptor does.
- **GZ-40-R7** (State-driven) While the F-16 is out of fuel or missiles, the game shall fly it back over the border, keep it out of sight and reach for its rearm time, and send it back to its patrol spot rearmed.
- **GZ-40-R8** (Event-driven) When the F-16 is shot down, the game shall cut support by NATO.lossSupport (8) and alert Ukraine.
- **GZ-40-R9** (Ubiquitous) The page shall show NATO credit and the three ways to earn it in Ukraine's Trade tab, the F-16's fuel and missiles in its panel, draw it as a jet, and explain the deal in the manual.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- An interceptor sent to NATO earns nothing on the way and 1.5 times its cost when it gets to the border (GZ-40-R1).
- A Signal relay licence adds its pay to NATO credit; an anti-tank kits licence adds none (GZ-40-R2).
- A lot of supplies sent to NATO leaves the stock and adds 90 credit when the truck arrives (GZ-40-R3).
- Asking with 449 credit, with support at 40, or from Russia sends nothing; with 450 an F-16 arrives and the credit is spent; a second is refused while it flies (GZ-40-R4, GZ-40-R5).
- An F-16 brings down a held Geran sooner than an interceptor (GZ-40-R6).
- An F-16 with no missiles flies to the border, is unseen and off the map while rearming, and comes back with 8 missiles heading for its patrol spot (GZ-40-R7).
- An F-16 shot down costs 8 support (GZ-40-R8).

Seen in the browser: the Trade tab, the panel, the jet and the manual (GZ-40-R9).

## Notes

- The drone technology NATO credits: Signal relay, Drone swarm control, Full autonomy, Frequency hopping, Launch rails and Thermal cameras.
- Ukraine's computer player sends a lot of supplies to NATO each trade round while its stock is above 500, and its drone licences, until it has an F-16, and asks for one as soon as it can. Russia's computer builds more air defence once it has seen one.
- The F-16 glide-bomb strike (Strikes) is separate and unchanged.
