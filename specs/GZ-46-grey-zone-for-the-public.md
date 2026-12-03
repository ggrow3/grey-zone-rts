# GZ-46: Grey Zone for the public

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Pages (`client/src/views/HomeView.vue`, `LoginView.vue`, `AboutView.vue`, `GameView.vue`, `client/src/components/SettingsPanel.vue`, `ManualPanel.vue`), client modules (`client/src/game/coach.ts`, `achievements.ts`, `settings.ts`, `summary.ts`, `audio.ts`), data (`client/src/game/data/fieldnotes.ts`, `controls.ts`, `teams.ts`, `rules.ts`), the simulation (`client/src/game/sim/game.ts`, `goals.ts`, `combat.ts`, `nato.ts`), the desktop app (`desktop/main.js`, `preload.js`), `docs/STEAM.md` |
| Numbers | `QUICK` in `data/rules.ts`; `HINTS` in `coach.ts`; `ACHIEVEMENTS` and `BUILDING_HELD_KILLS` in `achievements.ts`; `PALETTES` in `data/teams.ts` |

## Summary

The game is ready for people who have never heard of it, on the web and on Steam. It is called Grey Zone, "Drone war
in Ukraine", everywhere a player sees it. A Quick battle button starts a short skirmish straight away, and a first-time
visitor is pointed to the first campaign level, with no account needed. Short hints come up in context the first few
times (selecting, orders, drones, cover, spotting), and a field note of one or two factual sentences appears the first
time the player meets a unit or a mechanic of the real war; the notes are also in the manual and on a new About the war
page with sources and a note on civilian harm. Achievements are kept in the browser and passed to Steam in the desktop
app, the end screen has highlights that always close with what the battle cost, and one Settings panel holds the volume
of each sound channel, graphics, colourblind-safe side colours, hints, full screen and the keys.

## User story

As someone who finds the game on a web page or on Steam, I want to be playing within a minute, learn the basics and
the real war as I go, and have reasons to come back, so that the game is worth my time and leaves me knowing more.

## Requirements (EARS)

- **GZ-46-R1** (Ubiquitous) The page shall name the game "Grey Zone" with the subtitle "Drone war in Ukraine" on the home page, the sign-in page, the navigation bar and the browser tab, and the desktop app shall be named "Grey Zone".
- **GZ-46-R2** (Event-driven) When the player presses Quick battle, the page shall start a skirmish as Ukraine against the computer on Normal with the short battle start, without asking anything more.
- **GZ-46-R3** (Optional feature) Where the short battle start is chosen, the game shall give each side 500 more funds at the start and end the game when one side has held every town for 90 seconds.
- **GZ-46-R4** (State-driven) While no battle has been started in the browser, the home page and the sign-in page shall point the player to the first campaign level, which needs no account.
- **GZ-46-R5** (Event-driven) When a hint's situation comes up in a battle, the page shall show that hint, one card at a time, in at most 3 battles for each hint and 2 for spotting, and keep the count in the browser.
- **GZ-46-R6** (Event-driven) When the player first fields or sees a unit or building that a field note is about, or first meets the event it is about, the page shall show that field note once and not again in the browser.
- **GZ-46-R7** (Ubiquitous) The manual and the About the war page shall list every field note, and the About the war page shall list the sources and a note on civilian harm.
- **GZ-46-R8** (Ubiquitous) Each field note shall be one or two sentences and shall name only units that exist in the game.
- **GZ-46-R9** (Event-driven) When a hand grenade destroys an enemy tank, the game shall count it for the side that threw it.
- **GZ-46-R10** (Event-driven) When a squad inside a building destroys an enemy unit, the game shall count it for that side as a kill from a building.
- **GZ-46-R11** (Event-driven) When NATO sends Ukraine an F-16, the game shall count the delivery.
- **GZ-46-R12** (Event-driven) When the player earns an achievement, the page shall keep it in the browser and, in the desktop app with Steam running, pass it to Steam under its Steam name.
- **GZ-46-R13** (Ubiquitous) The page shall offer these achievements: a first win, the first campaign level finished, an F-16 received, an enemy tank destroyed by a hand grenade, five enemy units destroyed from buildings in one battle, and a battle finished on each side.
- **GZ-46-R14** (Ubiquitous) The end-of-battle screen shall show the battle's highlights and the achievements earned in it, and last the cost: units lost on both sides, civilian sites destroyed on each side of the border, and civilian vehicles hit.
- **GZ-46-R15** (Ubiquitous) The page shall give no achievement and no highlight for harm to civilians.
- **GZ-46-R16** (Ubiquitous) The Settings panel shall set the volume of effects, voice and ambience separately, the graphics detail, the side colours, the hints and full screen, show the keys, and keep the choices in the browser.
- **GZ-46-R17** (Optional feature) Where the colourblind-safe colours are chosen, the page shall draw Ukraine in sky blue and Russia in orange, and the game shall play exactly as with the standard colours.

## Notes

- The short battle shortens GZ-9-R4's 180 seconds to 90, so of GZ-9-R6's warnings only those at 60 and 10 seconds
  are given in it.
- Hints and field notes are off while watching the bots or a replay, and can be switched off or shown again from
  Settings. Achievements are not earned while watching the bots or a replay.
- The field notes give the date of their numbers; when the numbers change, update `data/fieldnotes.ts` and the About
  page together.

## Acceptance criteria

Run by `npm run spec:check` in `client/`:

- The pages, the browser tab and the desktop app carry the name and subtitle, and the old name is gone (GZ-46-R1).
- The Quick battle link asks for Ukraine, Normal and the short battle start (GZ-46-R2).
- A short battle gives 500 more funds and ends after 90 seconds of every town held; a standard one does not (GZ-46-R3).
- The first campaign level is a Ukrainian level, and both pages send a new player to it (GZ-46-R4).
- The coach shows the selecting hint after 10 seconds with nothing selected, then the orders hint, and after three
  battles no longer shows it; a field note for a fielded FPV comes once and never again (GZ-46-R5, GZ-46-R6).
- The manual and the About page list the notes, the About page the sources and civilians; each note is at most two
  sentences and names real units (GZ-46-R7, GZ-46-R8).
- A tank killed by a grenade is counted, one killed by rifle fire is not; a kill by a squad inside a building is counted
  for its side; an F-16 sent is counted (GZ-46-R9 to GZ-46-R11).
- An achievement earned once is stored, is passed to a stand-in for `window.steam` by its Steam name, and is not
  earned twice; the six achievements are there and none is about civilians (GZ-46-R12, GZ-46-R13, GZ-46-R15).
- The highlights end with the cost, for either side (GZ-46-R14).
- The colourblind palette switches both side colours, and the same seeded game plays out the same with it
  (GZ-46-R17).

Seen in the browser: the Settings panel, its sliders changing each channel, full screen, and the hint and field note
cards (GZ-46-R16).
