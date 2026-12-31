// Brücke zwischen Oberfläche und Windows (Dateien speichern, öffnen, Mail).
const { contextBridge, ipcRenderer } = require('electron');
let build = '0';
try { build = String(require('./build.json').build || '0'); } catch (e) { /* lokal */ }
contextBridge.exposeInMainWorld('FoxDesk', {
  build,
  saveFile: (o) => ipcRenderer.invoke('fr:save', o),
  share: (o) => ipcRenderer.invoke('fr:share', o),
  open: (o) => ipcRenderer.invoke('fr:open', o),
  readUri: (o) => ipcRenderer.invoke('fr:read', o),
  openExternal: (u) => ipcRenderer.invoke('fr:external', u),
  openFolder: () => ipcRenderer.invoke('fr:folder'),
  gconnect: (o) => ipcRenderer.invoke('fr:gconnect', o),
  gtoken: () => ipcRenderer.invoke('fr:gtoken'),
  gdisconnect: () => ipcRenderer.invoke('fr:gdisconnect'),
  gfetch: (o) => ipcRenderer.invoke('fr:gfetch', o),
  mailSetPass: (o) => ipcRenderer.invoke('fr:mailpass', o && o.pass),
  mailHasPass: () => ipcRenderer.invoke('fr:mailhas'),
  sendMail: (o) => ipcRenderer.invoke('fr:mail', o),
  ppSetSecret: (o) => ipcRenderer.invoke('fr:ppsecret', o && o.secret),
  ppHas: () => ipcRenderer.invoke('fr:pphas'),
  ppApi: (o) => ipcRenderer.invoke('fr:ppapi', o),
  mailFetch: (o) => ipcRenderer.invoke('fr:mailfetch', o),
  bakPwGet: () => ipcRenderer.invoke('fr:bakget'),
  bakPwSet: (o) => ipcRenderer.invoke('fr:bakset', o && o.pw),
  oldBackups: (o) => ipcRenderer.invoke('fr:oldbackups', o),
  deviceId: () => ipcRenderer.invoke('fr:deviceid'),
  lockHas: () => ipcRenderer.invoke('fr:lockhas'),
  lockSet: (p) => ipcRenderer.invoke('fr:lockset', p),
  lockCheck: (p) => ipcRenderer.invoke('fr:lockcheck', p)
});
