// The desktop (Steam) app: the web client, built with `vite build --mode desktop`, in an Electron window.
//
// - The page is served from a local app://greyzone origin, so the router's ordinary paths work and every unknown
//   path falls back to index.html, as the web server does. Nothing outside the built client can be read.
// - Online play talks to the live game server (its address is baked into the desktop build); the server allows the
//   app://greyzone origin. Skirmish and the campaign need no network.
// - Steam: when an App ID is known (steam_appid.txt next to the executable, or STEAM_APP_ID) and Steam is running,
//   the Steam SDK starts and the overlay is enabled. Without Steam the game runs exactly the same.
// - `--smoke=<file.png>` opens a skirmish offline, waits, saves a screenshot and quits: a quick check of a build.
const { app, BrowserWindow, protocol, net, shell, Menu, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const ORIGIN = 'app://greyzone';
const webDir = app.isPackaged
  ? path.join(process.resourcesPath, 'app')
  : path.join(__dirname, '..', 'client', 'dist-desktop');

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

// ---------------------------------------------------------------- Steam
let steam = null;
function steamAppId() {
  if (process.env.STEAM_APP_ID) return Number(process.env.STEAM_APP_ID);
  for (const dir of [path.dirname(process.execPath), __dirname]) {
    const f = path.join(dir, 'steam_appid.txt');
    if (fs.existsSync(f)) return Number(fs.readFileSync(f, 'utf8').trim());
  }
  return 0;
}
(function startSteam() {
  const id = steamAppId();
  if (!id) return;
  try {
    const steamworks = require('steamworks.js');
    steam = steamworks.init(id);
    // the overlay needs these switches before the app is ready
    steamworks.electronEnableSteamOverlay();
  } catch (e) {
    console.log('Steam is not available, running without it: ' + (e && e.message));
    steam = null;
  }
})();
ipcMain.on('steam:running', e => (e.returnValue = !!steam));
// an achievement earned in the game (client/src/game/achievements.ts), by its Steamworks API name
ipcMain.on('steam:activate', (e, name) => {
  try {
    e.returnValue = steam && typeof name === 'string' && /^[A-Z0-9_]{1,64}$/.test(name)
      ? !!steam.achievement.activate(name)
      : false;
  } catch {
    e.returnValue = false;
  }
});
ipcMain.on('steam:name', e => {
  try {
    e.returnValue = steam ? steam.localplayer.getName() : null;
  } catch {
    e.returnValue = null;
  }
});

// ---------------------------------------------------------------- the window
const smokeArg = process.argv.find(a => a.startsWith('--smoke='));
const smokeOut = smokeArg ? smokeArg.slice('--smoke='.length) : null;

function serveApp() {
  protocol.handle('app', req => {
    const url = new URL(req.url);
    let rel = decodeURIComponent(url.pathname);
    let file = path.normalize(path.join(webDir, rel));
    // never outside the built client; unknown paths are routes of the single-page app
    if (!file.startsWith(webDir) || !fs.existsSync(file) || fs.statSync(file).isDirectory())
      file = path.join(webDir, 'index.html');
    return net.fetch(pathToFileURL(file).toString());
  });
}

function createWindow() {
  Menu.setApplicationMenu(null);
  const win = new BrowserWindow({
    width: 1600,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    backgroundColor: '#1e2419',
    autoHideMenuBar: true,
    show: !smokeOut,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true },
  });
  // F11 for full screen, as in a browser
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      win.setFullScreen(!win.isFullScreen());
      e.preventDefault();
    }
  });
  // links to anywhere else open in the player's own browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(ORIGIN)) {
      e.preventDefault();
      if (/^https?:/.test(url)) shell.openExternal(url);
    }
  });
  win.loadURL(ORIGIN + '/');
  if (smokeOut) smoke(win);
  return win;
}

/** open a skirmish offline, wait for it to draw, save a screenshot, quit */
function smoke(win) {
  win.webContents.on('console-message', e => {
    if (e.level === 'error' || e.level === 3) console.log('PAGE ' + (e.message || ''));
  });
  win.webContents.once('did-finish-load', async () => {
    await win.webContents.executeJavaScript(
      "sessionStorage.setItem('greyzone.auth', JSON.stringify({ token: 'offline', username: 'Commander' })); location.href = '/play/skirmish?side=0';"
    );
    setTimeout(async () => {
      const report = await win.webContents.executeJavaScript(
        "(async () => { [...document.querySelectorAll('button')].find(b => b.innerText.trim() === 'Menu')?.click(); await new Promise(r => setTimeout(r, 300)); return { path: location.pathname, canvas: !!document.querySelector('canvas#game'), font: document.fonts.check('16px Barlow'), menuOpen: [...document.querySelectorAll('button')].some(b => b.innerText.startsWith('Graphics:')), mapButton: [...document.querySelectorAll('button')].some(b => b.innerText.startsWith('Map:')) }; })()"
      );
      const img = await win.webContents.capturePage();
      fs.writeFileSync(path.resolve(smokeOut), img.toPNG());
      console.log('SMOKE ' + JSON.stringify(report));
      app.quit();
    }, 9000);
  });
}

// The game draws through WebGL2: ask for the fast graphics card on laptops that have two, and don't let an old
// driver blocklist drop the game back to the slower drawing path.
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('ignore-gpu-blocklist');

app.whenReady().then(() => {
  serveApp();
  createWindow();
});
app.on('window-all-closed', () => app.quit());
