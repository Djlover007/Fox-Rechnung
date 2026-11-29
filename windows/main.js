// Fox Rechnung für Windows (Electron). Lädt dieselbe Oberfläche wie die Android-App.
const { app, BrowserWindow, ipcMain, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { fileURLToPath, pathToFileURL } = require('url');

let build = '0';
try { build = String(require('./build.json').build || '0'); } catch (e) { /* lokal */ }

function baseDir() { return path.join(app.getPath('documents'), 'Fox Rechnung'); }
function clean(n) { return String(n || 'datei').replace(/[\\/:*?"<>|]/g, '_').trim() || 'datei'; }
function unique(dir, name) {
  let p = path.join(dir, name);
  if (!fs.existsSync(p)) return p;
  const ext = path.extname(name), stem = name.slice(0, name.length - ext.length);
  for (let i = 2; i < 999; i++) { p = path.join(dir, `${stem} (${i})${ext}`); if (!fs.existsSync(p)) return p; }
  return p;
}
function tmpFile(name, data) {
  const dir = path.join(os.tmpdir(), 'Fox Rechnung');
  fs.mkdirSync(dir, { recursive: true });
  const p = path.join(dir, clean(name));
  fs.writeFileSync(p, Buffer.from(data || '', 'base64'));
  return p;
}

ipcMain.handle('fr:info', () => ({ build }));
ipcMain.handle('fr:save', (e, o) => {
  const dir = path.join(baseDir(), clean(o.folder || ''));
  fs.mkdirSync(dir, { recursive: true });
  const p = unique(dir, clean(o.name));
  fs.writeFileSync(p, Buffer.from(o.data || '', 'base64'));
  if (o.reveal) shell.showItemInFolder(p);
  return { uri: pathToFileURL(p).href, path: p };
});
ipcMain.handle('fr:share', async (e, o) => {
  // Am PC gibt es kein Teilen-Menü: Datei bereitlegen, Ordner zeigen, bei E-Mail das Mailprogramm öffnen.
  const p = tmpFile(o.name, o.data);
  shell.showItemInFolder(p);
  if (o.email !== undefined && (o.email || /mail/i.test(o.title || ''))) {
    const q = `subject=${encodeURIComponent(o.subject || '')}&body=${encodeURIComponent((o.text || '') + '\n\n(Anhang: ' + path.basename(p) + ' – bitte aus dem geöffneten Ordner in die Mail ziehen)')}`;
    await shell.openExternal(`mailto:${encodeURIComponent(o.email || '')}?${q}`);
  }
  return { path: p };
});
ipcMain.handle('fr:open', async (e, o) => {
  const p = tmpFile(o.name, o.data);
  const err = await shell.openPath(p);
  if (err) throw new Error(err);
  return { path: p };
});
ipcMain.handle('fr:read', (e, o) => {
  const u = String(o.uri || '');
  const p = u.startsWith('file:') ? fileURLToPath(u) : u;
  return { data: fs.readFileSync(p).toString('base64') };
});
ipcMain.handle('fr:external', (e, url) => { if (/^https?:\/\//.test(url)) shell.openExternal(url); });
ipcMain.handle('fr:folder', () => { fs.mkdirSync(baseDir(), { recursive: true }); shell.openPath(baseDir()); });

function createWindow() {
  Menu.setApplicationMenu(null);
  const win = new BrowserWindow({
    width: 620, height: 980, minWidth: 380, minHeight: 600,
    title: 'Fox Rechnung', backgroundColor: '#f7f5f2', icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false, plugins: true, spellcheck: false }
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:|^mailto:/.test(url)) { shell.openExternal(url); return { action: 'deny' }; }
    return { action: 'allow' };
  });
  win.webContents.on('will-navigate', (ev, url) => { if (/^https?:/.test(url)) { ev.preventDefault(); shell.openExternal(url); } });
  // Einfache Downloads (Fallback) direkt in Dokumente\Fox Rechnung speichern
  win.webContents.session.on('will-download', (ev, item) => {
    const dir = path.join(baseDir(), 'Downloads'); fs.mkdirSync(dir, { recursive: true });
    item.setSavePath(unique(dir, clean(item.getFilename())));
  });
  win.loadFile(path.join(__dirname, 'app', 'index.html'));
}
app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
