# GZ-14: Team matches and voice

| Field | Value |
|---|---|
| Type | Story |
| Status | Done |
| Component | Server (`server/GreyZone.Server/Matches/`, `Hubs/GameHub.cs`), lobby, game page, `client/src/net/voice.ts` |
| Contract | `docs/PROTOCOL.md` |

## Summary

Online matches take two players a side, and the computer can play a side. Players talk to each other through
their microphones while they play.

## User story

As a player, I want to command an army together with a friend, against two other people or against the computer,
and to talk to them while we do, so that the game is something we play together.

## Requirements (EARS)

### Kinds of match

- **GZ-14-R1** (Ubiquitous) The lobby shall offer three kinds of match: one against one, two against two, and two against the computer.
- **GZ-14-R2** (Ubiquitous) The server shall keep a separate queue for each kind of match.
- **GZ-14-R3** (Event-driven) When two players who do not insist on the same side wait for a match of one against one, the server shall make a match with them on opposite sides.
- **GZ-14-R4** (Event-driven) When two players who do not insist on different sides wait for a match against the computer, the server shall make a match with both on one side and the computer on the other.
- **GZ-14-R5** (Event-driven) When four players wait for a match of two against two and no more than two of them insist on one side, the server shall make a match with two players on each side.
- **GZ-14-R6** (Ubiquitous) The server shall give a player who asked for a side that side.
- **GZ-14-R7** (Ubiquitous) The server shall set the strength of the computer side to what the player who waited longest asked for.
- **GZ-14-R8** (State-driven) While a player waits in a queue, the lobby shall show how many players are waiting and how many the match needs.

### One army for a side

- **GZ-14-R9** (Ubiquitous) The game shall give the players of one side one army: the same funds, buildings and units.
- **GZ-14-R10** (Event-driven) When either player of a side gives an order, the game shall carry it out for that side, except for a unit or building that the other player holds (GZ-16).
- **GZ-14-R11** (Ubiquitous) Every player's simulation shall play the computer side itself from the match seed, so that all screens agree.
- **GZ-14-R12** (Event-driven) When two players report different state checksums for the same turn, the server shall tell every player of the match.

### Players who drop or leave

- **GZ-14-R13** (Event-driven) When a player's connection drops, the server shall stop the clock and tell the others who dropped and how long the match will wait.
- **GZ-14-R14** (Event-driven) When every player still in the match is connected again, the server shall start the clock again.
- **GZ-14-R15** (Event-driven) When a player with a teammate still in the match leaves or does not come back within 60 seconds, the server shall take that player out of the match and let the match go on.
- **GZ-14-R16** (Event-driven) When the last player of a side leaves or does not come back within 60 seconds, the server shall end the match and name the other side the winner.
- **GZ-14-R17** (Unwanted behaviour) If a player who has left a match sends an order to it, then the server shall drop the order.

### Results

- **GZ-14-R18** (Event-driven) When a match between people ends, the server shall record a win for each player still in it on the winning side and a loss for every other player.
- **GZ-14-R19** (Event-driven) When a match against the computer ends, the server shall write it to the game log and shall change no player's wins or losses.

### Voice

- **GZ-14-R20** (Event-driven) When a player opens the microphone, the page shall ask the browser for it and shall send its sound to the players chosen to hear it.
- **GZ-14-R21** (Ubiquitous) The page shall send voice from browser to browser, and the server shall carry only the handshake messages.
- **GZ-14-R22** (Optional feature) Where a player has a teammate and there are people on the other side, the page shall let that player choose whether the microphone is heard by the same side only or by everyone.
- **GZ-14-R23** (State-driven) While a player's microphone is set to the same side only, the page shall send no sound to players on the other side.
- **GZ-14-R24** (State-driven) While a player's microphone is closed, the page shall send no sound to anyone.
- **GZ-14-R25** (Event-driven) When a player silences another player, the page shall stop playing that player's voice for the first player only.
- **GZ-14-R26** (State-driven) While a player is making sound, the page shall mark that player's name for everyone who hears them.
- **GZ-14-R27** (Unwanted behaviour) If the browser refuses the microphone or none is found, then the page shall say so and leave the microphone closed.
- **GZ-14-R28** (Unwanted behaviour) If two browsers find no route to each other, then the page shall show "no route" beside the other player's name and the match shall go on without their voice.
- **GZ-14-R29** (Unwanted behaviour) If a voice handshake message is longer than 16,000 characters or names someone who is not in the match, then the server shall drop it.

### Text chat

- **GZ-14-R30** (Optional feature) Where a player has a teammate and there are people on the other side, the page shall let that player write to the same side only or to everyone.
- **GZ-14-R31** (Event-driven) When a player writes to the same side only, the server shall deliver the line to the players of that side and to no one else.

## Diagram

```mermaid
sequenceDiagram
  participant A as Player A (name sorts first)
  participant S as Game server
  participant B as Player B
  A->>S: SendSignal(B, hello)
  S->>B: Signal(A, hello)
  B->>S: SendSignal(A, hello)
  S->>A: Signal(B, hello)
  A->>S: SendSignal(B, offer)
  S->>B: Signal(A, offer)
  B->>S: SendSignal(A, answer)
  S->>A: Signal(B, answer)
  A-->>B: sound, browser to browser
  B-->>A: sound, browser to browser
```

## Acceptance criteria

Checked by hand with the server and several browser tabs on one machine, each tab a different player:

- Given two players queued for a match against the computer, one asking for Ukraine at Hard, then both are Ukraine, Russia is played by the computer at strength 1, and both simulations stay on the same turn with no desync (GZ-14-R4, GZ-14-R6, GZ-14-R7, GZ-14-R11, GZ-14-R12).
- Given that match, when one player queues a drone and the other moves a squad, then both screens show both (GZ-14-R9, GZ-14-R10).
- Given that match, when a player reloads the page, then the page rejoins, replays the turns and the voice link comes back (GZ-14-R14).
- Given that match, when one player leaves, then the other plays on; when the other leaves too, the computer wins, the game log says so, and no totals change (GZ-14-R15, GZ-14-R16, GZ-14-R19).
- Given four players queued for two against two, one asking for each side, then each has the side asked for and each side has two (GZ-14-R5, GZ-14-R6).
- Given that match, when a player speaks to the same side only, then only the teammate's page marks the name; set to everyone, the other side's pages mark it too (GZ-14-R20, GZ-14-R23, GZ-14-R26).
- Given that match, when a player writes to the same side only, then only the teammate receives the line (GZ-14-R31).
- Given that match, when Ukraine is reported the winner, then both Ukrainian players have a win and both Russian players a loss (GZ-14-R18).

## Notes

- Voice uses public STUN servers and no relay. Two players who are both behind strict firewalls may get "no route".
- A microphone needs the page to be served over HTTPS or from localhost.
- These requirements have no logic records: they are checked for sentence shape only.
- How the two players of a side keep out of each other's way (holds, markers) is GZ-16.
- There is no automated test for the server's matchmaking yet. The acceptance criteria above were run by hand.
