// Läuft nach "npx cap add android": Schutz, Signierschlüssel, Version und Icon eintragen.
const fs = require('fs'), path = require('path');
const app = path.join('android', 'app'), res = path.join(app, 'src', 'main', 'res');
function edit(f, re, put) { const s = fs.readFileSync(f, 'utf8'), t = s.replace(re, put); if (!s.match(re)) { console.error('FEHLER: ' + re + ' fehlt in ' + f); process.exit(1); } fs.writeFileSync(f, t); }
edit(path.join(app, 'src', 'main', 'AndroidManifest.xml'), /android:allowBackup="[^"]*"/, 'android:allowBackup="false"');
fs.writeFileSync(path.join(app, 'fox-debug.keystore'), Buffer.from(fs.readFileSync('../fox-debug.keystore.b64', 'utf8').replace(/\s+/g, ''), 'base64'));
const g = path.join(app, 'build.gradle'), n = process.env.BUILD_NUMBER || '1';
edit(g, /^android\s*\{\s*\n/m, "android {\n    signingConfigs {\n        debug {\n            storeFile file('fox-debug.keystore')\n            storePassword 'android'\n            keyAlias 'androiddebugkey'\n            keyPassword 'android'\n        }\n    }\n");
edit(g, /^    buildTypes\s*\{\s*\n/m, '    buildTypes {\n        debug {\n            debuggable false\n        }\n');
edit(g, /versionCode\s+\d+/, 'versionCode ' + n);
edit(g, /versionName\s+"[^"]*"/, 'versionName "1.' + n + '"');
edit(g, /^dependencies\s*\{\s*\n/m, "dependencies {\n    implementation 'androidx.biometric:biometric:1.1.0'\n");
for (const f of fs.readdirSync('native')) fs.copyFileSync(path.join('native', f), path.join(app, 'src', 'main', 'java', 'de', 'foxlizenz', 'app', f));
for (const d of fs.readdirSync('icons')) for (const f of fs.readdirSync(path.join('icons', d))) { fs.mkdirSync(path.join(res, d), { recursive: true }); fs.copyFileSync(path.join('icons', d, f), path.join(res, d, f)); }
fs.writeFileSync(path.join(res, 'values', 'fox_colors.xml'), '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="fox_icon_bg">#111114</color>\n</resources>\n');
const a = '<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n    <background android:drawable="@color/fox_icon_bg"/>\n    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n</adaptive-icon>\n';
fs.mkdirSync(path.join(res, 'mipmap-anydpi-v26'), { recursive: true });
for (const f of ['ic_launcher.xml', 'ic_launcher_round.xml']) fs.writeFileSync(path.join(res, 'mipmap-anydpi-v26', f), a);
console.log('OK: Fox Lizenz eingerichtet');
