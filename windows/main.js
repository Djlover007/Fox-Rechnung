// Fox Rechnung für Windows (Electron). Lädt dieselbe Oberfläche wie die Android-App.
const { app, BrowserWindow, ipcMain, shell, Menu, safeStorage } = require('electron');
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

// ---------- Google Drive (Anmeldung im Browser, Schlüssel nur auf diesem PC) ----------
const http = require('http');
const crypto = require('crypto');
const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
function gFile() { return path.join(app.getPath('userData'), 'google-drive.json'); }
// Verschlüsselt über das Windows-Benutzerkonto; eine alte lesbare Datei wird beim ersten Lesen umgestellt
function gLoad() {
  try {
    const b = fs.readFileSync(gFile());
    if (b[0] !== 0x7b) return JSON.parse(safeStorage.decryptString(b)); // beginnt nicht mit "{": verschlüsselt
    const o = JSON.parse(b.toString('utf8'));
    if (safeStorage.isEncryptionAvailable()) gSave(o);
    return o;
  } catch (e) { return {}; }
}
function gSave(o) {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows kann den Google-Zugang gerade nicht sicher speichern.');
  fs.writeFileSync(gFile(), safeStorage.encryptString(JSON.stringify(o)));
}
let gAccess = null, gExp = 0;
function b64url(b) { return b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
ipcMain.handle('fr:gconnect', (e, o) => new Promise((resolve, reject) => {
  const clientId = String(o.clientId || '').trim(), secret = String(o.secret || '').trim();
  if (!clientId || !secret) return reject(new Error('Client-ID und Clientschlüssel fehlen'));
  const verifier = b64url(crypto.randomBytes(48)), challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
  const srv = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1'), code = u.searchParams.get('code'), err = u.searchParams.get('error');
    if (!code && !err) { res.end(); return; }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<html><body style="font-family:sans-serif;text-align:center;padding:60px"><h2>' + (code ? 'Fertig! 🦊' : 'Abgebrochen') + '</h2><p>Du kannst dieses Fenster schließen und zu Fox Rechnung zurückkehren.</p></body></html>');
    srv.close();
    if (!code) return reject(new Error('Anmeldung abgebrochen'));
    try {
      const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ code, client_id: clientId, client_secret: secret, redirect_uri: redirect, grant_type: 'authorization_code', code_verifier: verifier }) });
      const j = await r.json();
      if (!j.refresh_token) throw new Error(j.error_description || j.error || 'Kein Zugriff erhalten');
      gSave({ clientId, secret, refresh: j.refresh_token });
      gAccess = j.access_token; gExp = Date.now() + (j.expires_in - 60) * 1000;
      resolve({ token: gAccess });
    } catch (x) { reject(x); }
  });
  let redirect = '';
  srv.listen(0, '127.0.0.1', () => {
    redirect = 'http://127.0.0.1:' + srv.address().port;
    const url = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: clientId, redirect_uri: redirect, response_type: 'code', scope: SCOPE,
      code_challenge: challenge, code_challenge_method: 'S256', access_type: 'offline', prompt: 'consent' });
    shell.openExternal(url);
  });
  setTimeout(() => { try { srv.close(); } catch (x) { /* schon zu */ } reject(new Error('Zeit abgelaufen')); }, 5 * 60 * 1000);
}));
ipcMain.handle('fr:gtoken', async () => {
  if (gAccess && Date.now() < gExp) return { token: gAccess };
  const c = gLoad();
  if (!c.refresh) return { needLogin: true };
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: c.clientId, client_secret: c.secret, refresh_token: c.refresh, grant_type: 'refresh_token' }) });
  const j = await r.json();
  if (!j.access_token) return { needLogin: true, error: j.error_description || j.error };
  gAccess = j.access_token; gExp = Date.now() + (j.expires_in - 60) * 1000;
  return { token: gAccess };
});
ipcMain.handle('fr:gdisconnect', () => { gAccess = null; try { fs.unlinkSync(gFile()); } catch (e) { /* nichts */ } return true; });
ipcMain.handle('fr:gfetch', async (e, o) => {
  // Drive-Aufrufe aus dem Hauptprozess (keine CORS-Probleme), nur zu googleapis.com
  if (!/^https:\/\/www\.googleapis\.com\//.test(o.url)) throw new Error('nicht erlaubt');
  const r = await fetch(o.url, { method: o.method || 'GET', headers: o.headers || {}, body: o.body });
  return { status: r.status, text: await r.text() };
});

// ---------- E-Mail direkt senden (SMTP); App-Passwort verschlüsselt (Windows-Benutzerkonto) ----------
function mailFile() { return path.join(app.getPath('userData'), 'mail-pass.bin'); }
function mailPass() {
  try {
    const b = fs.readFileSync(mailFile());
    return safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(b) : b.toString('utf8');
  } catch (e) { return ''; }
}
ipcMain.handle('fr:mailpass', (e, p) => {
  const v = String(p || '').replace(/\s+/g, '');
  fs.writeFileSync(mailFile(), safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(v) : Buffer.from(v));
  return true;
});
ipcMain.handle('fr:mailhas', () => ({ has: !!mailPass() }));
ipcMain.handle('fr:mail', async (e, o) => {
  const pass = mailPass();
  if (!pass) throw new Error('Das App-Passwort fehlt (Einstellungen › E-Mail-Versand).');
  const nodemailer = require('nodemailer');
  const t = nodemailer.createTransport({ host: o.host, port: +o.port || 465, secure: o.secure === 'ssl', requireTLS: o.secure !== 'ssl',
    auth: { user: o.user, pass }, connectionTimeout: 20000, socketTimeout: 40000 });
  try {
    await t.sendMail({ from: { name: o.fromName || '', address: o.from || o.user }, to: o.to, cc: o.cc || undefined, bcc: o.bcc || undefined,
      subject: o.subject || '', text: o.text || '',
      attachments: (o.attachments || []).map((a) => ({ filename: a.name, content: Buffer.from(a.data || '', 'base64'), contentType: a.mime })) });
  } catch (x) {
    if (x && (x.code === 'EAUTH' || x.responseCode === 535)) throw new Error('Anmeldung abgelehnt – bitte E-Mail-Adresse und App-Passwort prüfen.');
    throw x;
  }
  return true;
});

// ---------- E-Mails lesen (IMAP), z. B. viagogo; gleiches App-Passwort wie beim Senden ----------
ipcMain.handle('fr:mailfetch', async (e, o) => {
  const pass = mailPass();
  if (!pass) throw new Error('Das App-Passwort fehlt (Einstellungen › E-Mail-Versand).');
  const { ImapFlow } = require('imapflow');
  const { simpleParser } = require('mailparser');
  const c = new ImapFlow({ host: o.host, port: 993, secure: true, auth: { user: o.user, pass }, logger: false });
  try { await c.connect(); } catch (x) {
    if (x && (x.authenticationFailed || /auth/i.test(String(x.responseText || x.message)))) throw new Error('Anmeldung am Postfach abgelehnt – bitte E-Mail-Adresse und App-Passwort prüfen (Einstellungen › E-Mail-Versand).');
    throw x;
  }
  try {
    let box = 'INBOX';
    try { const l = await c.list(); const all = l.find((b) => b.specialUse === '\\All'); if (all) box = all.path; } catch (x) { }
    const lock = await c.getMailboxLock(box);
    const out = []; const skip = new Set(o.skip || []);
    try {
      const uids = (await c.search({ from: o.from || 'viagogo', since: new Date((o.since || '2000-01-01') + 'T00:00:00') }, { uid: true })) || [];
      uids.sort((a, b) => b - a);
      for (const uid of uids) {
        if (out.length >= (o.max || 400)) break;
        const msg = await c.fetchOne(String(uid), { source: true, envelope: true }, { uid: true });
        if (!msg) continue;
        const id = (msg.envelope && msg.envelope.messageId) || String(uid);
        if (skip.has(id)) continue;
        const m = await simpleParser(msg.source);
        out.push({ id, date: (m.date || new Date()).getTime(), from: m.from ? m.from.text : '', subject: m.subject || '',
          text: String(m.text || '').slice(0, 60000), html: typeof m.html === 'string' ? m.html.slice(0, 200000) : '',
          atts: (m.attachments || []).filter((a) => /pdf/i.test(a.contentType || '') || /\.pdf$/i.test(a.filename || '')).filter((a) => a.size < 4e6)
            .map((a) => ({ name: a.filename || 'Anhang.pdf', mime: 'application/pdf', data: a.content.toString('base64') })) });
      }
      return { mails: out, total: uids.length, folder: box };
    } finally { lock.release(); }
  } finally { try { await c.logout(); } catch (x) { } }
});

// ---------- PayPal (REST-API): Secret verschlüsselt, Abfragen nur an api-m.paypal.com ----------
function ppFile() { return path.join(app.getPath('userData'), 'paypal-secret.bin'); }
function ppSecret() {
  try { const b = fs.readFileSync(ppFile()); return safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(b) : b.toString('utf8'); } catch (e) { return ''; }
}
let ppTok = null, ppExp = 0, ppKey = '';
ipcMain.handle('fr:ppsecret', (e, p) => {
  const v = String(p || '').trim();
  fs.writeFileSync(ppFile(), safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(v) : Buffer.from(v));
  ppTok = null; return true;
});
ipcMain.handle('fr:pphas', () => ({ has: !!ppSecret() }));
ipcMain.handle('fr:ppapi', async (e, o) => {
  const clientId = String(o.clientId || '').trim(), secret = ppSecret();
  const base = o.sandbox ? 'https://api-m.sandbox.paypal.com' : 'https://api-m.paypal.com';
  if (!/^\/v\d/.test(o.path || '')) throw new Error('nicht erlaubt');
  if (!clientId || !secret) throw new Error('PayPal ist nicht verbunden (Client-ID oder Secret fehlt).');
  const key = clientId + (o.sandbox ? '|s' : '|l');
  if (!ppTok || Date.now() > ppExp || key !== ppKey) {
    const r = await fetch(base + '/v1/oauth2/token', { method: 'POST',
      headers: { Authorization: 'Basic ' + Buffer.from(clientId + ':' + secret).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=client_credentials' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.access_token) throw new Error('PayPal-Anmeldung abgelehnt (' + r.status + '): ' + (j.error_description || j.error || '') + '. Bitte Client-ID und Secret prüfen (Live, nicht Sandbox).');
    ppTok = j.access_token; ppExp = Date.now() + ((j.expires_in || 3000) - 120) * 1000; ppKey = key;
  }
  const r = await fetch(base + o.path, { method: o.method || 'GET', headers: { Authorization: 'Bearer ' + ppTok, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: o.method && o.method !== 'GET' ? o.body : undefined });
  if (r.status === 401) ppTok = null;
  return { status: r.status, text: await r.text() };
});

// ---------- Schutz: Sicherungs-Passwort, App-Sperre, Gerätenummer ----------
function bakFile() { return path.join(app.getPath('userData'), 'sicherung-pass.bin'); }
ipcMain.handle('fr:bakget', () => { try { return { pw: safeStorage.decryptString(fs.readFileSync(bakFile())) }; } catch (e) { return { pw: '' }; } });
ipcMain.handle('fr:bakset', (e, p) => {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows kann das Passwort gerade nicht sicher speichern.');
  fs.writeFileSync(bakFile(), safeStorage.encryptString(String(p || ''))); return true;
});
ipcMain.handle('fr:oldbackups', (e, o) => {
  const dir = path.join(baseDir(), 'Sicherung');
  let l = [];
  try { l = fs.readdirSync(dir).filter((n) => /^Fox-Rechnung-Sicherung \d{4}-\d\d-\d\d( \(\d+\))?\.json$/.test(n)); } catch (x) { /* kein Ordner */ }
  if (o && o.del) l.forEach((n) => fs.unlinkSync(path.join(dir, n)));
  return { n: l.length };
});
function lockFile() { return path.join(app.getPath('userData'), 'sperre.json'); }
function lockLoad() { try { return JSON.parse(fs.readFileSync(lockFile(), 'utf8')); } catch (e) { return null; } }
ipcMain.handle('fr:lockhas', () => ({ has: !!lockLoad() }));
ipcMain.handle('fr:lockset', (e, p) => {
  if (!p) { fs.rmSync(lockFile(), { force: true }); return true; }
  const salt = crypto.randomBytes(16);
  fs.writeFileSync(lockFile(), JSON.stringify({ salt: salt.toString('hex'), hash: crypto.scryptSync(String(p), salt, 32).toString('hex') }));
  return true;
});
ipcMain.handle('fr:lockcheck', (e, p) => {
  const l = lockLoad();
  if (!l) return { ok: true };
  return { ok: crypto.timingSafeEqual(Buffer.from(l.hash, 'hex'), crypto.scryptSync(String(p || ''), Buffer.from(l.salt, 'hex'), 32)) };
});
ipcMain.handle('fr:deviceid', () => {
  const f = path.join(app.getPath('userData'), 'geraet.txt');
  try { const v = fs.readFileSync(f, 'utf8').trim(); if (v) return { id: v }; } catch (e) { /* erster Start */ }
  let id = '';
  try {
    const out = require('child_process').execFileSync('reg', ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid'], { encoding: 'utf8', windowsHide: true });
    id = 'win-' + (out.match(/MachineGuid\s+REG_SZ\s+(\S+)/) || [])[1];
  } catch (e) { /* unten Ersatz */ }
  if (!id || /undefined/.test(id)) id = 'zufall-' + crypto.randomUUID();
  fs.writeFileSync(f, id);
  return { id };
});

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
