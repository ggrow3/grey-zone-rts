# GZ-61: No white-out, and the weather of your choice

| Field | Value |
|---|---|
| Type | Bug and story |
| Status | Done |
| Component | `render/gpu/shaders.ts` (`PART_FS` smoke, `FINAL_FS` bloom and weather), `render/quality.ts` (`GLARE`, `WEATHER_SHOW`), `render/renderer.ts` (`drawWeather`, `puff`); `sim/game.ts` (`fixedWeather`), `sim/weather.ts`; `views/HomeView.vue`, `components/SettingsPanel.vue`, `game/settings.ts`, `router/index.ts`, `views/GameView.vue`, `replay.ts` |
| Numbers | `GLARE` and `WEATHER_SHOW` in `render/quality.ts`; `WEATHER_CHOICES` in `data/rules.ts` |

## Summary

On the graphics card path a battle could turn into a white sheet. Units, nets and buildings vanished under it.
The cause was smoke screens. Each one is nine puffs, near white and half opaque. The light pass lit every puff with
no limit, so where screens overlapped near fires and muzzle flashes they piled up to full white. The bloom on top
added more.

The fix:

- **Smoke.** It is mid-grey instead of near white, and each puff is about a quarter opaque instead of half. Nine
  puffs on the same spot still leave the ground faintly showing. Lit smoke can never pass 86% of white.
- **Bloom and light.** The glow from flames, flashes and lights rolls off as it gets stronger instead of adding
  straight on. The scene under a bright glow darkens a little, as an eye or a camera adapts. Everything the glow,
  light shafts and haze add together is capped, so the ground always shows through.
- **Weather you can choose.** Before a skirmish, the home page has a Weather row:
  - Changing (fronts as before);
  - Clear, Rain, Fog or Snow for the whole battle.

  The top bar says "all battle" when it is fixed. Replays keep it.
- **Weather on screen.** In Settings, the "Weather on screen" row (Full, Light, Off) turns the falling rain and
  snow and the fog haze down or off. The weather still does to the battle what it did. Snow that has settled stays
  on the ground.

## User story

As a player, I want to see the battlefield at all times, whatever burns or blows across it. I want to pick the
weather I fight in, or turn its look down, so the screen never hides my units.

## Requirements (EARS)

- **GZ-61-R1** (Event-driven) When a skirmish starts with a fixed weather, the game shall keep that weather for the whole battle and no front shall change it.
- **GZ-61-R2** (Event-driven) When a skirmish starts with changing weather, the game shall roll fronts in and out as before.
- **GZ-61-R3** (Ubiquitous) The page shall draw smoke so that nine puffs over one spot do not hide it fully, with lit smoke below white, and shall cap what bloom, light shafts and haze add to the scene.
- **GZ-61-R4** (State-driven) While "Weather on screen" is Light or Off, the page shall draw the falling rain and snow and the fog haze at half strength or not at all, and the battle shall play the same.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- Clear, rain, fog and snow each hold for 15 minutes of a battle, and survive being saved (GZ-61-R1).
- A battle with changing weather has more than one kind in half an hour (GZ-61-R2).
- Nine puffs cover at most 96% of the ground under them. The smoke, bloom and lift limits are in both shaders
  (GZ-61-R3).

Seen in the browser:

- Six smoke screens around the headquarters in a snow battle: the tanks, squads and apartments all show (GZ-61-R3).
- "Weather on screen: Off" in the same battle: no falling snow or haze; the snow on the ground stays (GZ-61-R4).
