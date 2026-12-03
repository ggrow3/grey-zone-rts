# Grey Zone: Drone war in Ukraine

A browser real-time strategy game on the Kharkiv to Belgorod border: drones, jammers, trucks, trenches, and two headquarters.
Play it at https://greyzone-rts.azurewebsites.net: Quick battle starts a short skirmish at once, and a first visit goes to the first teaching level, no account needed.
Play fourteen teaching levels on both sides of the border and on two fronts (Kharkiv and Sumy), fight the computer on either map, or play online: one against one, two against two, or two commanders sharing an army against the computer, talking by microphone or by text while you play.

What makes it feel like the real front: the two armies are not mirrors (drones on both sides are flown by squads until Full autonomy, and North Koreans do not fly; Geran waves, Lancets, North Koreans, defections, civilian support), squads shout "Slava Ukraini!" and "Ura!" (text bubbles, plus spoken voice through the browser's speech synthesis), units earn veteran ranks, squads carry rations that supply trucks and wheat fields keep filled (a squad out of food fights and walks worse), artillery runs on shells that trucks bring up, snow settles and slows everything on the ground while vehicles leave tracks in it that a drone can read, rain turns the low ground by the rivers to mud where trucks slow and may bog, repair crews drive out to mend nets and pylons (and can be hunted), an optional advisor names the most pressing gap every 45 seconds, the levels form a campaign where veteran squads, research, and support carry over and a loss makes the next level harder, every game ends with a report on what hurt most and when it turned, radar spots guns that fire, every kill and capture goes into a battle log, and a squad can take on up to four drone operators, each flying three drones (six after Drone swarm control). Holding every town for three minutes wins outright (90 seconds in a Quick battle).

For players new to the war or to strategy games: short hints come up in context the first few times, field notes give one or two sourced sentences about the real war the first time you meet a unit (FPVs, fibre-optic drones, jamming, Geran waves, F-16s and more), the About the war page lists the sources and what the war has cost civilians, achievements are kept in the browser (and on Steam in the desktop app), the end screen closes with highlights and the battle's cost, and one Settings panel holds per-channel volume, graphics, colourblind-safe side colours, hints, full screen and the keys.

You can also fly a drone yourself: select one and press Y to take the sticks. The camera rides with it, it flies toward your cursor, and a click puts it on a target or dives it onto a treeline; a human on the sticks dodges more and hits harder. Many units have postures (R cycles them): FPVs hunt, hold, or land in ambush with the motors off; interceptors patrol or guard a post; Mavics fly high or drop low to see into woods; guns shoot and scoot; armor goes hull down; infantry creeps across open ground; jammers and air defense go silent to hide from radar.

On the graphics card (WebGL2, in nearly every browser and the desktop app) the battlefield is lit:

- a sun that crosses the sky, with shadows that follow it;
- rain that wets the ground into puddles, snow that settles field by field, and ruts in the mud;
- blasts that light the ground, glow and send a shock wave through the picture;
- the piloted drone's own camera, in daylight, thermal or night vision, breaking up near jammers;
- god rays at dawn and dusk, lightning and thunder in night storms, and water that mirrors fires and lightning.

**The Front mode** (the default start) is simple to begin and deep to master. Each side starts lean (rifles, FPVs, Mavics and IFVs) and drafts four doctrine cards over the battle, one of three offered at 0:00, 4:00, 9:00 and 15:00, without pausing. Cards unlock tanks, guns, air defence, electronic warfare, fiber drones, raiders, engineers, heavy drones, NATO aid or robots (Ukraine), and strike campaigns or storm assaults (Russia), and each is strong against some cards and weak against others. The enemy's cards stay face down until you see what they give. Towns pay only while a road joins them to the headquarters: take the right town or bridge and the enemy's towns behind it are cut off. Hold Tab for the strategy view with the front line.

Battles open like a film: the camera sinks through the clouds to the front, follows the briefing, and settles on the headquarters. In solo battles the big moments (the first town taken, an F-16 arriving, a Geran wave in sight, the headquarters badly hit) get a few seconds of slow-motion cinema; a click or any key hands the battle back, and "Battle cutscenes" in the menu turns them off.

The Graphics button cycles Low, High and Ultra. Without WebGL2 (or with `?gpu=0`) the game draws on the 2D canvas as before.

The 2026 front is in here too: a kill zone where anything in the open under an armed enemy drone bleeds, road net tunnels laid five nets at a time, assault robots that take towns with nobody aboard, relay carriers that project a squad's control range, robot logistics trucks, launch rails that let the drone works build fixed-wing aircraft, AI-guided interceptors, and the jet Geran-5 leading the late waves.

- **Client**: Vue 3 + TypeScript (Vite). The whole game simulation runs in the browser as a deterministic lockstep engine.
- **Server**: C# ASP.NET Core (.NET 10) minimal API + SignalR. Accounts (JWT), lobby, matchmaking, chat, the authoritative match turn clock, level progress, and a log of every game played. SQLite via EF Core.

The game was called Grey Zone in its first version; the original single-file prototype is kept as `docs/prototype/grey-zone-rts.html`, and internal names (`GreyZone.Server`, the Azure app `greyzone-rts`) still use it.

## What the game is about

Since 2022 the war in Ukraine has become the first war decided by small drones. A quadcopter that costs a few hundred dollars finds a tank, a truck, or a squad, and a second one kills it; most of what dies on the front now dies to drones, not to guns. Both sides have rebuilt their armies around that fact: squads of infantry who are really drone crews, jammers that cut a drone's radio, fiber-optic drones that trail a spool of glass so no jammer can touch them, nets over the roads, long-range Shahed and Geran waves against the power grid, Lancets hunting artillery, interceptor drones hunting other drones, and the trucks, wheat, fuel, and electricity that keep all of it flying.

This game is a real-time strategy game about that front, on the Kharkiv and Sumy borders. Its purpose is to teach, by playing, what the conflict has turned into and why the decisions are hard:

- **Seeing is everything.** Guns and kamikaze drones can only hit what your side has spotted, so the first fight is for eyes: Mavics high over the woods, radar that catches a howitzer the moment it fires, jammers that blind the enemy's drones, and a kill zone where anything in the open under an armed drone bleeds.
- **Drones are cheap, pilots and power are not.** A drone works turns out an FPV in a fraction of a second, but every drone needs an operator in a squad, a slot on the grid to charge, and a battery that lasts a minute. Losing your substation, your squads, or your control range grounds a fleet that cost almost nothing.
- **Logistics is the front line.** Squads eat rations that supply trucks bring, guns fire shells that ammunition trucks bring, vehicles run on gas that a pipeline pumps, and every truck is prey. Holding wheat fields, gas wells, towns, and pylons matters more than any single battle.
- **The sides are not mirrors.** Ukraine has people, public support, civilians to protect, and Western aid; Russia has Geran waves, glide bombs, Iskanders, North Korean infantry, and defections to worry about. Each side's strategy is different because its constraints are.

Fourteen teaching levels walk through it one idea at a time: moving in column, capturing towns, flying and recharging drones, postures like ambush and hull-down, artillery and counter-battery fire, jamming, the pipeline, the power grid, night fighting, and the deep strikes that end a game. Skirmishes against the computer and matches against another commander put it all together. The units, their prices, their ranges, and the wider rules are simplified for play, but every mechanic stands for something that is really being used on that front.

## Run it locally

Prerequisites: .NET SDK 10, Node 22.

```bash
# terminal 1: API + SignalR on http://localhost:5080
dotnet run --project server/GreyZone.Server

# terminal 2: Vite dev server on http://localhost:5173 (proxies /api and /hubs to 5080)
cd client && npm install && npm run dev
```

Or start both with one command from the repository root: `.
un-local.ps1` on Windows, `./run-local.sh` on macOS and Linux.

Open http://localhost:5173, create an account, and play. Accounts live in a local SQLite file (`greyzone.db` under your home directory's `data` folder), so any username and password work the first time. For a two-player test open a second browser tab (the login token is per tab, so each tab can be a different player), create a second account, and have both tabs join the queue in the lobby.

No .NET, or only interested in the solo game? Run the client alone (`cd client && npm run dev`) and press **Play offline** on the sign-in page: the levels and skirmishes run entirely in the browser; only the lobby and the game log need the server.

## Requirements

The game's requirements are written in EARS, one ticket per subject, in [specs/](specs/README.md). Three checks run against them:

- `verificationalidate.ps1` runs the EARS tools (a separate repository, found through `EARS_HOME`, a folder named `ears` beside this one, or `C:\DEV\ears`): sentence shapes, then contradictions with the Z3 solver.
- `npm run spec:check` in `client/` runs the game against the requirements: each check builds a situation in the real simulation and names the requirement ids it covers.
- `verification\serve.ps1` opens the EARS page on these tickets, where a person reviews and approves the logic records.

## Where things are, and how to change them

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): the layout of the code and how the simulation, the frame, and the server fit together.
- [docs/MODDING.md](docs/MODDING.md): step by step, how to add a troop, a building, a level, or a map, and how to test it from the terminal.
- [docs/PROTOCOL.md](docs/PROTOCOL.md): the REST and SignalR contract between client and server.

The short version: the tables are in `client/src/game/data/` (units, buildings, research, postures, rules), the maps are `client/src/game/maps/`, the levels are one file each in `client/src/game/levels/`, and the rules are the files in `client/src/game/sim/`.

Developer commands, all in `client/`:

```bash
npm run check                          # type-check, validate the tables and levels, and check determinism
npm run validate                       # just the tables and levels
npm run sim:play -- unit fpv           # drop one unit against a few enemies and see it fight
npm run sim:play -- level jam          # play a level headless for three minutes
npm run sim:play -- skirmish --minutes 5 --map sumy
npm run sim:check                      # the simulation must be deterministic for multiplayer
npm run format                         # prettier
```

## How multiplayer works

Both players run the same simulation from the same seed. The server never simulates: every 100 ms it closes a turn, orders the commands it received from both players, and broadcasts them. Each client applies that turn's commands and advances the simulation six ticks. Clients hash their state every 50 turns and the server flags a desync if they differ. A disconnected player has 60 s to reconnect; the server replays the missed turns on rejoin.

## Production build

The server hosts the built client from `wwwroot`:

```bash
cd client && npm run build
rm -rf server/GreyZone.Server/wwwroot && cp -r client/dist server/GreyZone.Server/wwwroot
dotnet publish server/GreyZone.Server -c Release -o publish
```

Configuration (environment variables or `appsettings.json`):

| Setting | Purpose |
|---|---|
| `Jwt__Key` | signing key for login tokens, at least 32 characters (a random one is generated at startup if missing, which logs everyone out on restart) |
| `ConnectionStrings__Default` | SQLite connection string; defaults to `Data/greyzone.db`, or `$HOME/data/greyzone.db` on Azure |
| `PORT` | listen port (App Service sets it) |

WebSockets must be enabled on the host for SignalR.

## Deploy to Azure App Service

`deploy/github-workflow-deploy.yml` is a GitHub Actions workflow that builds the client, publishes the server with the client inside, and deploys to the App Service named in `AZURE_WEBAPP_NAME` on every push to `main`. To enable it, copy it to `.github/workflows/deploy.yml` (pushing workflow files needs a GitHub token with the `workflow` scope: `gh auth refresh -h github.com -s workflow`) and add one repository secret, `AZURE_WEBAPP_PUBLISH_PROFILE`, containing the app's publish profile (`az webapp deployment list-publishing-profiles --xml`).

Manual deploy from a machine with the Azure CLI:

```bash
cd client && npm run build && cd ..
rm -rf server/GreyZone.Server/wwwroot/* && cp -r client/dist/. server/GreyZone.Server/wwwroot/
dotnet publish server/GreyZone.Server -c Release -o publish
cd publish && zip -r ../deploy.zip . && cd ..
az webapp deploy --resource-group greyzone-rts-rg --name greyzone-rts --src-path deploy.zip --type zip
```

## Controls

Left-drag selects, right-click moves or attacks, `Z X C V B` produce from a selected factory, `F` dives kamikaze drones at the nearest target, `G` forms a swarm, `E` digs in, `O` adds a person to the selected squad as a drone operator (Shift+O removes one), `B` or Ctrl+right-click fires artillery at a map point, `T` opens research, `M` the manual (its "Two armies" tab lists every difference between the sides and what the troops shout), `K` the battle log, `L` the legend, `N` cycles sound (effects and voice, effects only, off), Space jumps to your headquarters, Enter opens chat in multiplayer. `X` then a click sets a patrol, a right-click on one of your own units or buildings makes the selection follow or guard it, Shift+digit stores one of ten groups (the digit twice jumps the camera to it), `` ` `` selects the whole army, and F1 to F4 are saved camera spots. F9 shows the developer overlay: frames a second, where each frame's time goes, and which renderer drew it (`?dev=1` in the address turns it on as well). While flying a drone, `C` cycles its camera: auto, daylight, thermal and night vision. Right-click an IFV with infantry selected to board it (`U` dismounts), `J` and a click lays a howitzer smoke screen, and `H` lays a minefield where a squad stands or where you click next for a heavy bomber drone. In skirmish and online games enemy buildings are unknown until scouted, and bridges can be brought down and rebuilt. With a teammate on your side, what they have selected is ringed in violet and is theirs until they let go, Alt+click leaves them a marker with an order (attack, defend, go here, build here, watch), `/` jumps to their newest marker, and a right-click on a marker sends your selection to carry it out. The full list is in the in-game manual.
