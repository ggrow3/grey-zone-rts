# GZ-54: Stronger interceptors

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | `client/src/game/sim/combat.ts` (`directHit`), `data/units.ts` (`seeker`, the interceptor's speed and blurb), `data/text.ts`, `components/game/ManualPanel.vue` |
| Numbers | `UNITS.interceptor` in `data/units.ts`; `AIR_VS_AIR_EVADE` in `data/rules.ts` |

## Summary

The Stingray and Yelka interceptors are built for one job: catching other drones. In the game they were the worst
at it. Every drone shooting at another drone gave its target 25% extra dodge on top of the target's own, and the
interceptor flew at 215, slower than the Geran-3 (240) it was meant to stop.

- **A seeker camera.** An interceptor's shots no longer give the target that extra 25% dodge. A drone dodges an
  interceptor only as well as it dodges guns. Other drones that shoot at drones, the F-16 included, still give it.
- **A faster airframe.** The interceptor flies at 260, up from 215. It runs down a Geran-3 but not a jet Geran-5 (300).

How often an interceptor's shot hits:

| Target | Before | Now |
|---|---|---|
| FPV | 40% | 65% |
| Lancet | 45% | 70% |
| Geran | 60% | 85% |
| Geran-3 | 50% | 75% |
| Geran-5 | 40% | 65% |
| Recon quad | 10% | 15% |

The interceptor's damage, its 35 hit points and how air defense treats it are unchanged. The "AI terminal guidance"
line in the manual named research that is no longer in the game, and now describes the seeker instead.

## User story

As a player, I want interceptors to catch drones the way purpose-built interceptor drones do on the real front, so
a few Stingrays over a substation are a real answer to FPVs and Geran waves.

## Requirements (EARS)

- **GZ-54-R1** (Ubiquitous) The game shall give a drone shot at by an interceptor only its own dodge, without the extra dodge drones have against other drones.
- **GZ-54-R2** (Ubiquitous) The game shall keep the extra dodge for a drone shot at by any other drone.
- **GZ-54-R3** (Ubiquitous) The game shall fly an interceptor at 260, faster than a Geran-3 and slower than a Geran-5.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- Over 2000 shots, an interceptor hits an FPV about 65 times in 100 and a Geran about 85; an F-16 hits an FPV about
  40 (GZ-54-R1, R2).
- The interceptor's speed is 260, between the Geran-3's and the Geran-5's (GZ-54-R3).
- An F-16 still brings down a Geran sooner than an interceptor (GZ-40-R6).
