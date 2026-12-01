# Grey Zone: client/server protocol

The game simulation runs in the browser (TypeScript, deterministic lockstep). The C# server never simulates
the game. It owns: accounts, the lobby, matchmaking, chat, the authoritative turn clock for a multiplayer
match, the game log (who played what, when, result), and level progress.

All times are UTC ISO-8601 strings. All ids are strings unless noted.

## REST (JSON), prefix `/api`

Auth: `Authorization: Bearer <jwt>` on every endpoint except register/login. Tokens last 30 days.

| Method | Path | Body | Response |
|---|---|---|---|
| POST | `/api/auth/register` | `{ "username": string, "password": string }` | `200 { "token", "username" }`, `400 { "error": "..." }` (taken, too short) |
| POST | `/api/auth/login` | `{ "username", "password" }` | `200 { "token", "username" }`, `401 { "error" }` |
| GET | `/api/me` | | `{ "username", "wins", "losses", "completedLevels": string[] }` |
| POST | `/api/progress` | `{ "levelId": string }` | `204` |
| POST | `/api/games` | `{ "mode": "level"\|"skirmish"\|"multiplayer", "levelId"?: string, "side": 0\|1, "difficulty"?: number }` | `200 { "id": string }` — logs that a solo game started |
| POST | `/api/games/{id}/finish` | `{ "result": "won"\|"lost"\|"abandoned", "durationSeconds": number }` | `204` |
| GET | `/api/games/recent?limit=50` | | `GameLogEntry[]` newest first (all users: the public "who played" log) |
| GET | `/api/games/mine?limit=50` | | `GameLogEntry[]` for the caller |
| GET | `/api/leaderboard` | | `[{ "username", "wins", "losses", "gamesPlayed" }]` top 20 by wins |

Username rules: 3-20 chars, letters, digits, `_`, case-insensitive uniqueness. Password: min 6 chars.

```
GameLogEntry {
  id: string, mode: "level"|"skirmish"|"multiplayer", levelId?: string,
  players: [{ username: string, side: 0|1 }],      // 1 entry for solo, 2 for multiplayer
  startedAt: string, endedAt?: string, durationSeconds?: number,
  result?: string,          // solo: "won"|"lost"|"abandoned"; multiplayer: "<winnerUsername> won" | "draw" | "abandoned"
  winnerUsername?: string
}
```

Side: 0 = Ukraine, 1 = Russia.

## SignalR hub at `/hubs/game`

Authenticated with the JWT via `access_token` query string (standard SignalR JS client `accessTokenFactory`).
One connection per client handles both lobby and match traffic.

### Client → server methods

| Method | Args | Returns | Notes |
|---|---|---|---|
| `SendLobbyChat` | `(text: string)` | | broadcast `LobbyChat` to everyone in the lobby |
| `JoinQueue` | `(sidePref: 0\|1\|-1)` | | The same as `JoinQueueFor("1v1", sidePref, 0.7)`. |
| `JoinQueueFor` | `(mode: "1v1"\|"2v2"\|"coop", sidePref: 0\|1\|-1, difficulty: number)` | | -1 = any side. Each mode has its own queue. `1v1`: the two longest-waiting players who do not insist on the same side. `coop`: the two longest-waiting players who do not insist on different sides; both get the same side and the computer plays the other at the difficulty the longer-waiting player asked for. `2v2`: the four longest-waiting players of whom at most two insist on one side; those who asked for a side get it. Sides nobody asked for are drawn at random. |
| `LeaveQueue` | `()` | | |
| `JoinMatch` | `(matchId: string)` | `MatchInfo` | Adds connection to group `match:{id}`. When every player still in the match has joined, the turn clock starts (or resumes). On reconnect returns the full turn history so the client can re-simulate. |
| `SendCommand` | `(matchId: string, payload: string)` | | payload is an opaque JSON string; the server tags it with the sender's team and seat and queues it for the next turn |
| `SendMatchChat` | `(matchId: string, text: string)` | | broadcast `MatchChat` to the match group |
| `SendTeamChat` | `(matchId: string, text: string)` | | `MatchChat` with `teamOnly: true`, sent only to the players on the sender's side |
| `SendSignal` | `(matchId: string, toUsername: string, payload: string)` | | voice chat: relays one WebRTC handshake message (at most 16,000 characters) to another player of the match as `Signal`. The server does not read it. |
| `ReportHash` | `(matchId: string, turn: number, hash: string)` | | server stores per player; when two players report different hashes for the same turn it broadcasts `Desync` |
| `ReportResult` | `(matchId: string, winnerTeam: 0\|1)` | | first report ends the match; server records win/loss + game log, broadcasts `MatchEnded` |
| `LeaveMatch` | `(matchId: string)` | | With a teammate still in the match, the player leaves and the match goes on (`PlayerLeft`). With none, it is a forfeit: the other side wins. |

### Server → client events

| Event | Payload |
|---|---|
| `LobbyState` | `{ online: string[], queue: number, recentGames: GameLogEntry[], queues: { "1v1": number, "2v2": number, "coop": number } }` sent on connect and whenever online/queue changes |
| `LobbyChat` | `{ from: string, text: string, at: string }` (also `from: "system"` for join/leave notices) |
| `QueueStatus` | `{ inQueue: boolean, position: number, mode: string, waiting: number, needed: number }` position and waiting count within that mode's queue; needed is the players a match of the mode takes |
| `MatchFound` | `MatchInfo` |
| `Turn` | `{ turn: number, commands: [{ team: 0\|1, seat: number, payload: string }] }` one per 100 ms while the match runs |
| `MatchChat` | `{ from: string, team: 0\|1, text: string, at: string, teamOnly: boolean }` |
| `PlayerConnection` | `{ username: string, connected: boolean, graceSeconds: number }` another player dropped (the clock stops) or came back |
| `PlayerLeft` | `{ username: string, team: 0\|1, reason: "forfeit"\|"disconnect" }` a player with a teammate left for good; the match goes on |
| `Signal` | `{ from: string, payload: string }` a voice handshake message from another player |
| `Desync` | `{ turn: number }` |
| `MatchEnded` | `{ winnerTeam: 0\|1\|-1, reason: "hq"\|"forfeit"\|"timeout"\|"disconnect", winnerUsername?: string }` winnerUsername names every winner ("A and B"); it is absent when the computer won |
| `Error` | `{ message: string }` |

```
MatchInfo {
  matchId: string, seed: number (int32), yourTeam: 0|1,
  players: [{ username, team, seat }], // seat: the player's place in the match, 0 to 3
  turn: number,                       // last completed turn (0 before start)
  history: [{ turn, commands }] ,     // all turns so far (empty on a fresh match)
  running: boolean,
  mode: "1v1" | "2v2" | "coop",
  botTeam: 0 | 1 | -1,                // the side the computer plays, -1 for none
  difficulty: number                  // the strength of the computer side
}
```

Players on the same side share one army: its funds, buildings and units. A command carries the side and the seat
of the player who gave it. The simulation uses the seat to keep the two players of a side out of each other's way
(specs/GZ-16): a `claim` command tells it what a player has selected, which it then holds for that seat, and it
ignores another seat's orders for anything held. When a player leaves a match that goes on, the server itself adds
one command for that seat, `{"kind":"release"}`, which frees what they held; it is the only command the server
writes. Points of interest (`poi`, `poiClear`, `poiTake`) are ordinary commands too. The computer side of a `coop` match is not played by the server: every client
runs the same computer opponent inside its simulation, from the match seed, so all screens agree.

### Match lifecycle (server)

1. Matchmaker creates `Match { id, seed = random int32, mode, players (2 or 4) with teams, state = WaitingForPlayers }`, sends `MatchFound` to each.
2. Each client navigates to the match page and calls `JoinMatch`. When all have joined, state = Running and a
   100 ms `PeriodicTimer` loop starts: each tick swaps the pending command list, increments `turn`, appends
   `{turn, commands}` to history, broadcasts `Turn`.
3. If a player disconnects, the loop pauses and the others get `PlayerConnection{connected:false, graceSeconds:60}`.
   If they call `JoinMatch` again within 60 s, they get `MatchInfo` with the full history and the loop resumes once
   everyone is back (`PlayerConnection{connected:true}`). Otherwise the player is dropped: with a teammate still
   in the match it goes on without them (`PlayerLeft`), with none the match ends, `MatchEnded{reason:"disconnect"}`,
   and the other side wins.
4. If not every player has joined within 60 s of `MatchFound`, the match is cancelled (`MatchEnded{winnerTeam:-1, reason:"timeout"}`).
5. `ReportResult`, or `LeaveMatch` by the last player of a side, ends the match and writes the game log entry
   (mode `multiplayer` for 1 v 1, `2v2`, or `coop`). Wins and losses are recorded for every player of a 1 v 1 or
   2 v 2 match: a win for those still in the match on the winning side, a loss for the rest. A `coop` match
   changes no totals. Then `MatchEnded` is broadcast.
6. Finished matches are kept in memory for 10 minutes for late joiners, then dropped.

### Voice chat

Sound goes from browser to browser over WebRTC; the server carries only the handshake. Each pair of players has
one connection with one audio line in both directions. Of a pair, the player whose username sorts first (ordinal)
makes the offer. Handshake messages are JSON strings passed through `SendSignal` and `Signal`:

| Message | Meaning |
|---|---|
| `{ "hello": true }` | sent to every other player on arriving in the match; the offering side starts a fresh connection on receiving it unless one is connected |
| `{ "description": RTCSessionDescriptionInit }` | an offer or an answer |
| `{ "candidate": RTCIceCandidateInit }` | an ICE candidate |

A microphone is put on a connection, or taken off it, with `RTCRtpSender.replaceTrack`, so opening it, closing it
and choosing who hears it (the same side, or everyone) need no new handshake. The client uses public STUN servers
to find a route and no TURN relay: two players who are both behind strict firewalls may fail to connect, and see
"no route" beside the other's name. The page must be served over HTTPS (or from localhost) for the browser to
allow a microphone.

## Storage (SQLite via EF Core)

- `Users`: Id, Username, NormalizedUsername (unique), PasswordHash, CreatedAt, Wins, Losses
- `LevelProgress`: Id, UserId, LevelId, CompletedAt (unique on UserId+LevelId)
- `GameLogs`: Id, Mode, LevelId, StartedAt, EndedAt, DurationSeconds, Result, WinnerUserId
- `GameLogPlayers`: Id, GameLogId, UserId, Side

## Hosting

- Development: server on `http://localhost:5080`, Vite dev server on `http://localhost:5173` proxies `/api` and `/hubs` (ws) to 5080.
- Production: the server serves the built client from `wwwroot` (copied from `client/dist`) with an SPA fallback to `index.html`. WebSockets must be enabled on the host.
- SQLite file: `Data/greyzone.db` relative to content root, overridable with `ConnectionStrings:Default`. On Azure App Service put it under `$HOME/data`.
- JWT signing key from configuration `Jwt:Key` (min 32 chars); if missing, a random key is generated at startup (tokens then die with a restart), and a warning is logged.
