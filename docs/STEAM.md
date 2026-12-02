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
3. **Choose the final name.** The site currently says "Slava Ukraine: Drone Wars"; the code and the desktop app say
   "Grey Zone" (`desktop/package.json`, `productName`).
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
     desktop app in full screen (F11).
   - **A trailer.** Optional, but it sells the game.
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
- **`window.steam`** offers `isRunning()` and `name()`. It's unused for now, and ready for Steam sign-in and
  achievements.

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

## 5. Later

- **Sign in with Steam.** Use a Steam auth ticket from `steamworks.js` in place of the username and password, with
  the server checking it against Steam's Web API.
- **Achievements and cloud saves** for the campaign progress, which is kept in localStorage today.
- **Linux / Steam Deck.** The same Electron setup builds for Linux (`electron-builder --linux --dir`); test on a
  Deck.
- **An application icon** (`build.win.icon` in `desktop/package.json`). The default Electron icon is used now.
