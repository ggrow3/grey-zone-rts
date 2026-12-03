# Putting the game on Steam

Steam sells desktop apps, so the game ships as a Windows app built with Electron, in `desktop/`. Single player
(skirmish and campaign against the computer) works offline. Online play uses the same accounts and server as the
website.

Fees, image sizes and waiting periods below are as of this writing. Check them on partner.steamgames.com, because
Valve changes them.

## 1. What only the account holder can do

1. **Sign up** at <https://partner.steamgames.com>. Sign the Steam Distribution Agreement, and enter your bank
   details, tax form and identity verification.
2. **Pay the Steam Direct fee** for the game (about US$100, paid back once it earns US$1,000). You get an **App ID**
   and a **depot ID**. Release becomes possible about 30 days after paying.
3. **The name is Grey Zone**, subtitle "Drone war in Ukraine". The website, the desktop app
   (`desktop/package.json`, `productName`) and the code all use it; use the same on the store page. The neutral name
   suits a game where both sides are playable, and is less likely to be region-blocked or review-bombed.
4. **Store page**, in Steamworks under App Admin > Store page:
   - Short and long description, tags, languages and system requirements. A modest Windows 10 PC with a GPU-backed
     browser engine is enough.
   - **Content survey.** The game depicts realistic modern war between real countries. Answer it honestly; some
     countries may restrict the game.
   - **Images.** Check the sizes in Steamworks; at the time of writing they are:

     | Image | Size |
     |---|---|
     | Header capsule | 920×430 |
     | Small capsule | 462×174 |
     | Main capsule | 1232×706 |
     | Vertical capsule | 748×896 |
     | Page background | 1438×810 |
     | Library capsule | 600×900 |
     | Library hero | 3840×1240 |
     | Library logo | up to 1280×720 |

   - **At least 5 screenshots** at 1920×1080. `docs/screenshots/` has smaller ones; capture full-size from the
     desktop app in full screen (F11). Section 5 has the shot list.
   - **A trailer.** Optional, but it sells the game. Section 6 has a 45-second shot list.
   - **Achievements.** Under Stats & Achievements, create the six below with these API names (the game passes them
     to Steam by name, `client/src/game/achievements.ts`), then publish the changes:

     | API name | Title | Earned by |
     |---|---|---|
     | `ACH_FIRST_WIN` | First victory | Winning a battle or finishing a level |
     | `ACH_FIRST_LEVEL` | Boots on the ground | Finishing the first campaign level |
     | `ACH_F16` | Air bridge | Receiving an F-16 from NATO |
     | `ACH_GRENADE_TANK` | Close quarters | Destroying an enemy tank with a hand grenade |
     | `ACH_BUILDING_HELD` | Hold the building | Squads inside buildings destroying five enemy units in one battle |
     | `ACH_BOTH_SIDES` | Both sides of the line | Finishing a battle as Ukraine and one as Russia |

     Each needs an achieved and an unachieved icon, 256×256 JPG.
   - **A privacy policy.** Online accounts store usernames and passwords (hashed), so link a short privacy policy.
5. **"Coming soon".** Publish the store page at least two weeks before release. Valve reviews the page and the
   build, a few business days each.
6. **Launch option** in Steamworks (Installation > General): executable `Grey Zone.exe`, operating system Windows.
7. **Upload the build** (section 3), set it live on the `default` branch, submit for review, set the price and
   release date, and release.

## 2. Build and test the desktop app

In `desktop/`:

| Command | What it does |
|---|---|
| `npm install` | Once, to get Electron, the packager and the Steam SDK binding |
| `npm start` | Builds the client in desktop mode (`client/dist-desktop`) and opens it in a window |
| `npm run build` | Builds the client and packages `desktop/dist/win-unpacked/Grey Zone.exe` |
| `npm run smoke` | Opens a skirmish offline, saves `smoke.png` and quits |

The packaged exe also takes `--smoke=<file.png>`.

To test with Steam:

1. Put a `steam_appid.txt` holding your App ID next to `Grey Zone.exe` (it's ignored by git and left out of the
   upload).
2. Start Steam, then the exe. The Steam overlay (Shift+Tab) should open.
3. Without Steam, the app logs "Steam is not available" and plays normally.

How the desktop build differs from the website:

- **Pages** are served from the app's own `app://greyzone` origin.
- **Online play** calls the live server at `https://greyzone-rts.azurewebsites.net` (`client/.env.desktop`). The
  server allows the `app://greyzone` origin (CORS in `server/GreyZone.Server/Program.cs`).
- **Map tiles:** the street and satellite tiles (CARTO, Esri) are left out, because their free tiles aren't licensed
  for a paid game. The Map button is hidden, and the drawn map is used.
- **Fonts:** Barlow and Barlow Condensed (SIL Open Font License) are bundled, so the game needs no font server.
- **`window.steam`** offers `isRunning()`, `name()` and `activate(apiName)`. The game calls `activate` when an
  achievement is earned, and once at start-up for any earned while Steam was not running. `name()` is ready for Steam
  sign-in.

## 3. Upload with SteamPipe

1. Install SteamCMD from Valve: <https://developer.valvesoftware.com/wiki/SteamCMD>.
2. In `steam/`, run:

   ```powershell
   .\upload.ps1 -AppId <your app id> -DepotId <your depot id> -SteamUser <your steam login> -Build
   ```

3. SteamCMD asks for your password and Steam Guard code; nothing is saved. The build appears in Steamworks under
   App Admin > SteamPipe > Builds; set it live on a branch there.

## 4. Names and licences to check before selling

Done in the code:

- **Map tiles:** the CARTO and Esri tiles are left out of the desktop build.
- **Fonts:** bundled, under the Open Font License.
- **"Mavic"** (a DJI trademark) is renamed to "recon quadcopter" everywhere players see it.

Also done: unit names that were real products or makers' names now use generic names that sound close:

| Was | Now |
|---|---|
| Ratel (assault robot) | Ratler |
| Gnom-DC (relay carrier) | Gnome-D |
| Knyaz Vandal (Russian fiber FPV) | Knyaz Vandor |
| Sting (Ukrainian interceptor) | Stingray |
| Yolka (Russian interceptor) | Yelka |
| Vampire (heavy bomber) | Vampyr |

"Baba Yaga" stays: it is a folk-tale nickname, not a product. Military designations such as Geran-2, Shahed-136,
Lancet and Liutyi are generally treated as descriptive.

For you to judge:

- **Electron and Chromium** licences ship in the build (`LICENSE.electron.txt`, `LICENSES.chromium.html`), as their
  licences require.

## 5. Capsules and screenshots (1920×1080)

Capture everything from the desktop app in full screen (F11), Graphics High, at 1920×1080, with the F9 overlay off.
Hide the Settings panel and menus. For the capsules, take a clean 1920×1080 frame and crop it, then lay the logo
"GREY ZONE" (Barlow Condensed 600, white with the yellow accent used in the game) over the darkest third.

| # | Use | Where and how | What it must show |
|---|---|---|---|
| 1 | Main capsule (1232×706), header (920×430) | Skirmish, Kharkiv, zoomed in on a town under attack at dusk | An FPV diving on a tank on a road, tracers, a burning building; the logo goes in the open sky top-left |
| 2 | Vertical capsule (748×896), library capsule (600×900) | Same battle, camera turned to a north-south road | A column of trucks under a road net, a Geran passing overhead |
| 3 | Library hero (3840×1240) | Render at 3840 wide (browser zoom 50% in a 1920 window) on the Sumy map | The front line from the air: both headquarters' zones, smoke columns, no HUD |
| 4 | Screenshot: the drone war | Level 2 or a skirmish, a recon drone and three FPVs selected | The control leash, the spotted target ring, the kill zone |
| 5 | Screenshot: Geran night | Level 13 (night) | A Geran wave, air defence tracers, lights of the town, the siren moment |
| 6 | Screenshot: logistics | Skirmish, the supply line | Trucks, the warehouse, a wheat field, the pipeline, the top bar's supply numbers |
| 7 | Screenshot: close quarters | Skirmish, a squad in a building | A grenade bursting on an IFV, a sniper's line, the bunker in the woods |
| 8 | Screenshot: the F-16 | Ukraine with NATO credit | The F-16's contrail over a drone swarm, the NATO panel open |
| 9 | Screenshot: playing Russia | A Russian level (12 or 14) | Glide bombs, Lancets on artillery, the defections in the log |
| 10 | Screenshot: the end screen | After a won Quick battle | The highlights, an achievement earned, the cost line |
| 11 | Screenshot: field note | First FPV of a fresh profile (Settings > show hints again) | The field note card over the battle |
| 12 | Page background (1438×810) | Crop of shot 3, darkened 60% | Texture only, no units readable |

Do not stage anything the game does not do, and leave civilians out of the store art.

## 6. A 45-second trailer

Record at 1920×1080, 60 fps, from the desktop app (OBS, game capture). Game sound only, from the Effects and Ambience
channels, Voice off except where noted; no music is needed, but a low drone pad under shots 1 to 3 helps.

| Time | Shot | Notes |
|---|---|---|
| 0:00–0:04 | Black, wind and distant artillery. Text: "The war in Ukraine is fought by drones." | Ambience only |
| 0:04–0:09 | Fade in on the map from high up, slow zoom to a town on the Kharkiv border | Text: "Grey Zone" |
| 0:09–0:14 | A recon drone finds a tank; the camera follows an FPV down to it | First explosion on the cut |
| 0:14–0:18 | Jammer bubble: two FPVs fall out of the sky; a fibre-optic drone flies on through | Text: "Jam them." then "Not that one." |
| 0:18–0:22 | Trucks under a road net; an FPV tangles in it | Text: "Supply is the front line." |
| 0:22–0:27 | Night: a Geran wave, the siren, air defence tracers | Voice on for one radio bark |
| 0:27–0:31 | A squad in a building throws a grenade at an IFV; a sniper fires | Fast cuts |
| 0:31–0:35 | The F-16 arrives from the west and breaks up a swarm | Contrail across the frame |
| 0:35–0:39 | The same front from the Russian side: glide bombs, Lancets on a gun line | Text: "Play either side." |
| 0:39–0:42 | The end screen's cost line, held still | Text: "Every battle counts the cost." |
| 0:42–0:45 | Logo, "Drone war in Ukraine", "Wishlist on Steam" | Silence, then one far-off explosion |

Keep it factual: no slow motion on casualties, and no shot of civilians being hit.

## 7. Next Fest demo

Steam Next Fest runs three times a year (February, June, October); register in Steamworks under Marketing > Upcoming
events several weeks before. A demo is a separate free app attached to the game (Steamworks > "Create demo").

- **Content: the first three campaign levels**, all as Ukraine on the Kharkiv map: 1. Boots on the ground,
  2. Eyes in the sky, 3. Operators: people in the squad. Together they teach selecting and moving, recon and spotting,
  and drone operators, about 30 to 40 minutes. Add the Quick battle on Kharkiv, so a player who finishes the levels has
  something to replay.
- **Build:** the same desktop app with a demo flag. To do: a `VITE_DEMO=1` mode in `client/.env.desktop-demo` that
  keeps `LEVELS` to the first three and Quick battle, hides the Russian levels, the other starts, the Sumy map and
  online play behind a "Wishlist the full game" card (link to the store page), and keeps achievements off (Steam
  demos have their own app ID). Upload it with `steam/upload.ps1` and the demo's App ID and depot.
- **During the festival:** a livestream on the store page (a Quick battle with the field notes on, both sides), and
  watch the demo's reviews and the GitHub issues for crashes.
- **Afterwards:** the demo can stay up; progress is kept in the browser storage of the demo app and does not carry over
  to the full game.

## 8. An optional charity pledge

If you decide to give part of the proceeds, say so plainly on the store page and in the About the war page, and keep
it neutral and checkable:

- Choose an established humanitarian organisation that works with civilians affected by the war, for example the
  International Committee of the Red Cross, the UN Refugee Agency (UNHCR) or Médecins Sans Frontières, rather than a
  military fund, which Steam's rules and some countries' laws treat differently and which would take the game off its
  even-handed footing.
- State it as a fixed share (for example "10% of our net revenue from Steam") and how often it is paid.
- Publish the receipts, once a year at least, and link them from the store page.
- Check the organisation's own rules for naming it in a commercial product before you do; some ask to be asked first.

This is your decision as the seller; nothing in the game depends on it.

## 9. Later

- **Sign in with Steam.** Use a Steam auth ticket from `steamworks.js` in place of the username and password, with
  the server checking it against Steam's Web API.
- **Cloud saves** for the campaign progress and achievements, which are kept in localStorage today.
- **Linux / Steam Deck.** The same Electron setup builds for Linux (`electron-builder --linux --dir`); test on a
  Deck.
- **An application icon** (`build.win.icon` in `desktop/package.json`). The default Electron icon is used now.
