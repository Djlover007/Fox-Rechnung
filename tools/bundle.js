// Fasst alle App-Teile (Reihenfolge wie in boot.js) zu fox.bundle.js zusammen.
// Aufruf: node tools/bundle.js <Zielordner>
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const out = process.argv[2] || root;
const boot = fs.readFileSync(path.join(root, 'boot.js'), 'utf8');
const m = boot.match(/var SCRIPTS=\[([^\]]+)\]/);
if (!m) { console.error('Liste in boot.js nicht gefunden'); process.exit(1); }
const list = m[1].split(',').map((s) => s.trim().replace(/^'|'$/g, ''));
let code = "'use strict';\n";
for (const f of list) {
  const fp = fs.existsSync(path.join(out, f)) ? path.join(out, f) : path.join(root, f);
  const src = fs.readFileSync(fp, 'utf8').replace(/^'use strict';\s*/, '');
  code += `\n/* ===== ${f} ===== */\n;${src}\n`;
}
fs.writeFileSync(path.join(out, 'fox.bundle.js'), code);
console.log(`fox.bundle.js: ${list.length} Teile, ${Math.round(code.length / 1024)} KB`);
