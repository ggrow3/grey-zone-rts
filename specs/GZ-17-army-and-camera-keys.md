# GZ-17: Army and camera keys

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Controller (`client/src/game/controller.ts`), game page, manual |

## Summary

Keys for commanding a large army across a large map: more control groups, a camera that goes to a group,
the whole army or every unit of one kind in one stroke, and camera spots to come back to.

## User story

As a commander with forces on several fronts, I want to pick up any part of my army and look at any place I care
about with one key, so that I spend my attention on the fight and not on scrolling.

## Requirements (EARS)

- **GZ-17-R1** (Event-driven) When a player presses a digit with Shift held, the page shall store the selected units as the group of that digit, for each of the ten digits.
- **GZ-17-R2** (Event-driven) When a player presses a digit that has a group, the page shall select the units of that group that are still alive.
- **GZ-17-R3** (Event-driven) When a player presses the digit of the group just recalled again within 0.4 seconds, the page shall move the camera to the middle of that group.
- **GZ-17-R4** (Event-driven) When a player presses the backquote key, the page shall select every unit of that player's side that takes orders, wherever it is on the map.
- **GZ-17-R5** (Event-driven) When a player double-clicks a unit with Ctrl held, the page shall select every unit of that type on the whole map.
- **GZ-17-R6** (Event-driven) When a player presses one of the keys F1 to F4 with Shift held, the page shall save the camera's place and zoom on that key.
- **GZ-17-R7** (Event-driven) When a player presses one of the keys F1 to F4 that has a saved camera spot, the page shall move the camera to that place and zoom.
- **GZ-17-R8** (Unwanted behaviour) If a player presses one of the keys F1 to F4 that has no saved camera spot, then the page shall say how to save one and leave the camera where it is.
- **GZ-17-R9** (Ubiquitous) The page shall keep the browser from acting on the keys F1 to F4 and the backquote key while a game is open.
- **GZ-17-R10** (Unwanted behaviour) If a selection made with these keys includes a unit that a teammate holds or a drone riding on a squad, then the page shall leave that unit out of the selection.

## Acceptance criteria

Seen in the browser, in a skirmish:

- Given three squads selected, when Shift+7 is pressed and something else is selected, then 7 selects the three squads again, and 7 pressed twice quickly centres the camera on them (GZ-17-R1, GZ-17-R2, GZ-17-R3).
- Given units in two places, when the backquote key is pressed, then all of them are selected (GZ-17-R4).
- Given squads on and off the screen, when one is double-clicked with Ctrl held, then every squad on the map is selected (GZ-17-R5).
- Given a view saved with Shift+F2, when the camera is moved and F2 is pressed, then the camera is back at the saved place and zoom; F3, never saved, says how to save (GZ-17-R6, GZ-17-R7, GZ-17-R8).

## Notes

- These requirements are about the page: they are checked for sentence shape only, and have no logic records.
- Groups and camera spots live in the page and last for one game.
- Ctrl with a digit also stores a group where the browser does not keep that key for its own tabs.
