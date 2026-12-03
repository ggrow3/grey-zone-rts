# GZ-51: Rain hits drones by how they are built, and rain and snow put fires out

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | `client/src/game/sim/wet.ts` (`RAIN_AIR`, `rainOn`, `WET`, `wreckBurning`, `buildingFlames`), `sim/game.ts` (`visionMul`, `huntMul`, `moveMul`), `sim/units.ts` (battery), `sim/combat.ts` (evasion, fields catching), `sim/logistics.ts` (fires going out), the drawing of fires in `render/particles.ts`, `render/renderer.ts`, `render/heat.ts`, `render/calm.ts`; `data/text.ts`, `components/game/ManualPanel.vue` |
| Numbers | `RAIN_AIR` and `WET` in `sim/wet.ts` |

## Summary

Rain cuts down many of the drones flown in Ukraine, but not all alike: it depends on how each is built and what it
is for. Before, rain cost every drone the same small amount (sight 85%, battery 1.5 times, evasion 10% less).

| Drone | Sight | Hunting reach | Speed | Battery | Evasion | Why |
|---|---|---|---|---|---|---|
| FPV, Stingray (small radio quads) | 55% | 60% | 85% | x1.6 | -12% | water on the camera, a soaked radio link, wind |
| Recon quad | 50% | 60% | 85% | x1.6 | -15% | its whole job is seeing |
| Fiber-optic FPV | 75% | 80% | 90% | x1.3 | -5% | no radio to soak: only the camera blurs |
| Heavy bomber | 80% | 85% | 95% | x1.25 | -5% | sealed, flies by thermal sight |
| Lancet | 75% | 70% | 95% | x1.2 | 0 | its optical seeker blurs |
| Liutyi, Geran, Gerbera, jets, F-16 | 100% | 100% | 100% | x1 | 0 | fly to fixed coordinates by satellite navigation |

Rain and snow put fires out:

- a burning wheat field or depot goes out six times as fast (ten seconds instead of sixty);
- a wet field does not catch at all;
- a wreck burns six seconds instead of twenty;
- a building hit hard smoulders, smoke and no flames (no flame light, no heat haze).

Snow still grounds the small quads and drains the rest twice as fast, as before.

## User story

As a player, I want rain to matter to my drones the way it does on the real front, the small quads hit hardest and
the long-range fixed wings flying on, and I want rain and snow to put the fires out, so weather is a real choice.

## Requirements (EARS)

- **GZ-51-R1** (State-driven) While it rains, the game shall cut each drone's sight, hunting reach and speed, drain its battery faster and lose it evasion by the amounts for its kind in `RAIN_AIR`, and any drone not listed as a small quad.
- **GZ-51-R2** (State-driven) While it rains, the game shall leave the Liutyi, the Gerans, the Gerbera and the F-16 as they fly in fair weather.
- **GZ-51-R3** (State-driven) While it rains, a fiber-optic FPV and a heavy bomber shall lose less than a radio FPV.
- **GZ-51-R4** (State-driven) While it rains or snows, the game shall put a burning field or depot out six times as fast, and no hit shall set a field alight.
- **GZ-51-R5** (State-driven) While it rains or snows, the page shall burn wrecks for six seconds instead of twenty and draw buildings hit hard smouldering without flames.
- **GZ-51-R6** (State-driven) While it does not rain, the game shall leave every drone as it was.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- In rain a radio FPV sees, hunts and flies less far and drains faster than in fair weather; a recon quad sees half
  as far; a Geran is unchanged (GZ-51-R1, R2).
- A fiber FPV and a bomber keep more of their sight than a radio FPV (GZ-51-R3).
- In fair weather every drone's multipliers are 1 (GZ-51-R6).
- A field set burning goes out in about ten seconds of rain and of snow and sixty dry; a big hit in rain sets no field
  alight (GZ-51-R4).
- A wreck eight seconds old is burning in fair weather and out in rain or snow; buildings flame only when dry (GZ-51-R5).
