// Gemeinsamer Baustein für Fox Lizenz und alle Fox-Apps.
// Der Hauptschlüssel wird immer gleich aus dem Passwort berechnet (scrypt), deshalb reicht
// das Passwort, um nach einer Neuinstallation wieder Schlüssel zu erstellen.
// In den Apps steckt nur der öffentliche Code. Damit kann man Schlüssel prüfen, aber keine erstellen.
import { p256 } from '@noble/curves/p256';
import { mapHashToField } from '@noble/curves/abstract/modular';
import { sha256 } from '@noble/hashes/sha256';
import { sha512 } from '@noble/hashes/sha512';
import { scryptAsync } from '@noble/hashes/scrypt';
import { utf8ToBytes } from '@noble/hashes/utils';

const ABC = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const b64 = (u) => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const check = (s) => ABC[sha256(utf8ToBytes('fox-geraet|' + s))[0] % ABC.length];
const msg = (app, dev) => utf8ToBytes('FOX1|' + app + '|' + dev);

// Gerätenummer: 11 Zeichen + 1 Prüfzeichen gegen Tippfehler
function device(raw) {
  const h = sha256(utf8ToBytes('fox-geraet-roh|' + raw));
  let s = '';
  for (let i = 0; i < 11; i++) s += ABC[(h[2 * i] * 256 + h[2 * i + 1]) % ABC.length];
  s += check(s);
  return s.replace(/(.{4})(?=.)/g, '$1-');
}
function cleanDevice(t) {
  const s = String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return s.length === 12 && check(s.slice(0, 11)) === s[11] ? s.replace(/(.{4})(?=.)/g, '$1-') : null;
}
async function derive(pw) {
  const seed = await scryptAsync(utf8ToBytes(String(pw).normalize('NFKC')), utf8ToBytes('fox-lizenz-v1'), { N: 2 ** 16, r: 8, p: 1, dkLen: 32, asyncTick: 20 });
  const priv = mapHashToField(sha512(seed), p256.CURVE.n);
  return { priv, pub: 'FOXP' + b64(p256.getPublicKey(priv, true)) };
}
function sign(priv, app, dev) { return 'FOXL' + b64(p256.sign(msg(app, dev), priv, { prehash: true }).toCompactRawBytes()); }
function verify(pub, app, dev, key) {
  try {
    const k = String(key || '').replace(/\s+/g, '');
    if (!/^FOXL/.test(k) || !/^FOXP/.test(pub)) return false;
    return p256.verify(unb64(k.slice(4)), msg(app, dev), unb64(pub.slice(4)), { prehash: true });
  } catch (e) { return false; }
}
window.FoxKey = { device, cleanDevice, derive, sign, verify };
