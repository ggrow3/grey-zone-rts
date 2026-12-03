// What the page may ask of the desktop app: whether Steam is running, the player's Steam name, and to pass an
// achievement on to Steam (client/src/game/achievements.ts uses `activate`; the name is for signing in with Steam later).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('steam', {
  isRunning: () => ipcRenderer.sendSync('steam:running'),
  name: () => ipcRenderer.sendSync('steam:name'),
  activate: name => ipcRenderer.sendSync('steam:activate', String(name)),
});
