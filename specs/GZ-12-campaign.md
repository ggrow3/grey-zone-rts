# GZ-12: The campaign thread

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | `client/src/game/campaign.ts`, game page, home page |

## Summary

The levels are a campaign. Veteran squads, research and public support carry from one level to the next of the same
side. A lost level makes the next one harder. It never blocks one.

## User story

As a player, I want the squads I kept alive to come with me, so that losing them matters.

## Requirements (EARS)

- **GZ-12-R1** (Event-driven) When a level ends, won or lost, the page shall save for that side its six living squads with the most kills, each with its kills, callsign, record and tours.
- **GZ-12-R2** (Event-driven) When a level ends, the page shall save the research that side holds and, for Ukraine, its public support.
- **GZ-12-R3** (Event-driven) When a level starts and that side has a saved campaign, the page shall give the saved kills, callsigns, records and tours to fresh squads of the same kind, and shall grant the saved research.
- **GZ-12-R4** (Event-driven) When a level starts for Ukraine with saved support above the level's own, the page shall start the level at the saved support.
- **GZ-12-R5** (Event-driven) When a level starts after a lost level of the same side, the page shall raise the computer opponent's strength by 0.15.
- **GZ-12-R6** (Ubiquitous) The page shall let a player start any level, whatever the result of the last.
- **GZ-12-R7** (Ubiquitous) The page shall keep a campaign in the browser, one for each side, with no account needed.
- **GZ-12-R8** (Event-driven) When a player presses Reset for a side, the page shall forget that side's campaign.
- **GZ-12-R9** (Unwanted behaviour) If a game is a replay, a skirmish or a game the player only watches, then the page shall neither read nor write a campaign.

## Acceptance criteria

- Given a finished level with a squad of five kills, when the campaign is saved and then applied to a new game, then a squad of the same kind has five kills, the same callsign and one more tour (GZ-12-R1, GZ-12-R3).
- Given a saved campaign whose last level was lost, when it is applied, then the opponent's strength is 0.15 higher (GZ-12-R5).

Both are run by `npm run spec:check` in `client/`.

## Notes

- These requirements have no logic records: they are checked for sentence shape only.
