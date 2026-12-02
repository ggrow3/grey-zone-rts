// What the page may ask of the desktop app: whether Steam is running and the player's Steam name. The game does not
// use these yet; they are here for signing in with Steam and for achievements later.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('steam', {
  isRunning: () => ipcRenderer.sendSync('steam:running'),
  name: () => ipcRenderer.sendSync('steam:name'),
});
