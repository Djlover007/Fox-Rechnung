// Wird vom GitHub-Workflow nach "npx cap add android" ausgefuehrt.
// Kopiert die Java-Dateien ins Android-Projekt, traegt Berechtigungen und Dateifreigabe ein,
// setzt Signierschluessel, Version und Fuchs-Icon.
const fs = require('fs');
const path = require('path');

function findFile(dir, name) {
  if (!fs.existsSync(dir)) return null;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { const r = findFile(p, name); if (r) return r; }
    else if (e.name === name) return p;
  }
  return null;
}
function fail(m) { console.error('FEHLER: ' + m); process.exit(1); }

const javaRoot = path.join('android', 'app', 'src', 'main', 'java');
const generated = findFile(javaRoot, 'MainActivity.java');
if (!generated) fail('MainActivity.java im Android-Projekt nicht gefunden');
const dir = path.dirname(generated);
const pkg = (fs.readFileSync(generated, 'utf8').match(/^\s*package\s+([\w.]+)\s*;/m) || [])[1];
if (!pkg) fail('Paketname nicht lesbar');
console.log('Android-Paket: ' + pkg);

for (const f of ['MainActivity.java', 'RechnungPlugin.java', 'ReminderReceiver.java', 'FoxWidget.java', 'UpdatePlugin.java']) {
  const src = fs.readFileSync(f, 'utf8').replace(/^\s*package\s+[\w.]+\s*;/m, 'package ' + pkg + ';');
  fs.writeFileSync(path.join(dir, f), src);
  console.log('kopiert: ' + f);
}

// ---- Manifest ----
const manifest = path.join('android', 'app', 'src', 'main', 'AndroidManifest.xml');
let xml = fs.readFileSync(manifest, 'utf8');
const perms = [
  '<uses-permission android:name="android.permission.INTERNET" />',
  '<uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />',
  '<uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="28" />'
];
const missing = perms.filter(p => !xml.includes(p.match(/android:name="([^"]+)"/)[1]));
if (missing.length) xml = xml.replace('</manifest>', missing.map(p => '    ' + p + '\n').join('') + '</manifest>');
if (!xml.includes('<queries>')) {
  xml = xml.replace('</manifest>',
    '    <queries>\n' +
    '        <intent><action android:name="android.intent.action.VIEW" /><data android:mimeType="application/pdf" /></intent>\n' +
    '        <intent><action android:name="android.intent.action.SEND" /><data android:mimeType="*/*" /></intent>\n' +
    '        <intent><action android:name="android.intent.action.VIEW" /><data android:scheme="https" /></intent>\n' +
    '        <intent><action android:name="android.speech.action.RECOGNIZE_SPEECH" /></intent>\n' +
    '        <package android:name="de.foxpdf.app" />\n' +
    '        <intent><action android:name="android.intent.action.PICK" /><data android:mimeType="vnd.android.cursor.dir/contact" /></intent>\n' +
    '        <intent><action android:name="android.intent.action.INSERT" /><data android:mimeType="vnd.android.cursor.dir/event" /></intent>\n' +
    '    </queries>\n</manifest>');
}
// Fox Rechnung nur einmal offen; geteilte PDFs (z. B. aus Gmail) kommen in dieselbe App
xml = xml.replace(/(<activity[^>]*?android:name="\.MainActivity"[^>]*?)android:launchMode="[^"]*"/, '$1android:launchMode="singleTask"');
if (!/android:launchMode="singleTask"/.test(xml)) xml = xml.replace(/(<activity[^>]*?android:name="\.MainActivity")/, '$1\n            android:launchMode="singleTask"');
for (const perm of ['android.permission.POST_NOTIFICATIONS', 'android.permission.RECEIVE_BOOT_COMPLETED', 'android.permission.READ_CONTACTS']) {
  if (!xml.includes(perm)) xml = xml.replace('<application', '<uses-permission android:name="' + perm + '" />\n    <application');
}
if (!xml.includes('FoxWidget')) {
  xml = xml.replace('</application>',
    '    <receiver android:name=".FoxWidget" android:exported="true" android:label="Fox Rechnung">\n' +
    '            <intent-filter><action android:name="android.appwidget.action.APPWIDGET_UPDATE" /></intent-filter>\n' +
    '            <meta-data android:name="android.appwidget.provider" android:resource="@xml/fox_widget_info" />\n' +
    '        </receiver>\n    </application>');
  const res = path.join('android', 'app', 'src', 'main', 'res');
  fs.mkdirSync(path.join(res, 'layout'), { recursive: true });
  fs.mkdirSync(path.join(res, 'xml'), { recursive: true });
  fs.mkdirSync(path.join(res, 'drawable'), { recursive: true });
  fs.writeFileSync(path.join(res, 'drawable', 'fox_widget_bg.xml'),
    '<?xml version="1.0" encoding="utf-8"?>\n<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">\n' +
    '  <solid android:color="#FFF7F5F2" />\n  <corners android:radius="22dp" />\n  <stroke android:width="1dp" android:color="#22000000" />\n</shape>\n');
  fs.writeFileSync(path.join(res, 'layout', 'fox_widget.xml'),
    '<?xml version="1.0" encoding="utf-8"?>\n<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android" android:id="@+id/fw_root"\n' +
    '  android:layout_width="match_parent" android:layout_height="match_parent" android:orientation="vertical"\n' +
    '  android:padding="14dp" android:background="@drawable/fox_widget_bg">\n' +
    '  <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="Fox Rechnung" android:textColor="#FFE66812" android:textSize="13sp" android:textStyle="bold" />\n' +
    '  <TextView android:id="@+id/fw_offen" android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="0,00 €" android:textColor="#FF17130F" android:textSize="26sp" android:textStyle="bold" />\n' +
    '  <TextView android:id="@+id/fw_offen_l" android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="offen" android:textColor="#FF6E6860" android:textSize="12sp" />\n' +
    '  <TextView android:id="@+id/fw_ueber" android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginTop="6dp" android:text="" android:textColor="#FFBE2630" android:textSize="13sp" />\n' +
    '  <TextView android:id="@+id/fw_ums" android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="" android:textColor="#FF168052" android:textSize="13sp" />\n' +
    '</LinearLayout>\n');
  fs.writeFileSync(path.join(res, 'xml', 'fox_widget_info.xml'),
    '<?xml version="1.0" encoding="utf-8"?>\n<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"\n' +
    '  android:minWidth="180dp" android:minHeight="110dp" android:targetCellWidth="3" android:targetCellHeight="2"\n' +
    '  android:updatePeriodMillis="0" android:initialLayout="@layout/fox_widget" android:resizeMode="horizontal|vertical"\n' +
    '  android:widgetCategory="home_screen" android:description="@string/app_name" />\n');
  console.log('Widget eingetragen');
}
if (!xml.includes('ReminderReceiver')) {
  xml = xml.replace('</application>',
    '    <receiver android:name=".ReminderReceiver" android:exported="true">\n' +
    '            <intent-filter>\n' +
    '                <action android:name="android.intent.action.BOOT_COMPLETED" />\n' +
    '                <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />\n' +
    '            </intent-filter>\n' +
    '        </receiver>\n    </application>');
  console.log('Erinnerungen eingetragen');
}
// Achtung: <queries> enthaelt schon "action.SEND" – deshalb auf SEND_MULTIPLE pruefen
if (!xml.includes('android.intent.action.SEND_MULTIPLE')) {
  const xml2 = xml.replace(/(<activity[^>]*?android:name="\.MainActivity"[\s\S]*?)(<\/activity>)/,
    '$1    <intent-filter>\n' +
    '                <action android:name="android.intent.action.SEND" />\n' +
    '                <action android:name="android.intent.action.SEND_MULTIPLE" />\n' +
    '                <category android:name="android.intent.category.DEFAULT" />\n' +
    '                <data android:mimeType="application/pdf" />\n' +
    '                <data android:mimeType="image/*" />\n' +
    '            </intent-filter>\n' +
    '            <intent-filter>\n' +
    '                <action android:name="android.intent.action.VIEW" />\n' +
    '                <category android:name="android.intent.category.DEFAULT" />\n' +
    '                <data android:scheme="content" />\n' +
    '                <data android:mimeType="application/pdf" />\n' +
    '            </intent-filter>\n        $2');
  if (xml2 === xml) fail('MainActivity im Manifest nicht gefunden');
  xml = xml2;
  console.log('Teilen-Ziel eingetragen');
}
if (!xml.includes('android.intent.action.SEND_MULTIPLE')) fail('Teilen-Ziel fehlt im Manifest');
if (!xml.includes('foxupdate')) {
  xml = xml.replace('</application>',
    '    <provider android:name="androidx.core.content.FileProvider" android:authorities="${applicationId}.foxupdate" android:exported="false" android:grantUriPermissions="true">\n' +
    '        <meta-data android:name="android.support.FILE_PROVIDER_PATHS" android:resource="@xml/fox_paths" />\n' +
    '    </provider>\n    </application>');
  console.log('Dateifreigabe eingetragen');
}
if (!xml.includes('requestLegacyExternalStorage')) xml = xml.replace('<application', '<application\n        android:requestLegacyExternalStorage="true"');
// Rechnungen und Kundendaten nicht in die automatische Google-Sicherung geben
xml = xml.replace(/android:allowBackup="[^"]*"/, 'android:allowBackup="false"');
if (!xml.includes('android:allowBackup="false"')) fail('allowBackup im Manifest nicht gefunden');
fs.writeFileSync(manifest, xml);

const res = path.join('android', 'app', 'src', 'main', 'res');
fs.mkdirSync(path.join(res, 'xml'), { recursive: true });
fs.writeFileSync(path.join(res, 'xml', 'fox_paths.xml'),
  '<?xml version="1.0" encoding="utf-8"?>\n<paths>\n    <cache-path name="update" path="." />\n    <external-path name="ext" path="." />\n</paths>\n');

// ---- Fester Signierschluessel (sonst lehnt Android jedes Update ab) ----
const gradle = path.join('android', 'app', 'build.gradle');
let g = fs.readFileSync(gradle, 'utf8');
fs.writeFileSync(path.join('android', 'app', 'fox-debug.keystore'),
  Buffer.from(fs.readFileSync('fox-debug.keystore.b64', 'utf8').replace(/\s+/g, ''), 'base64'));
if (!g.includes('fox-debug.keystore')) {
  const block =
    'android {\n' +
    '    signingConfigs {\n' +
    '        debug {\n' +
    "            storeFile file('fox-debug.keystore')\n" +
    "            storePassword 'android'\n" +
    "            keyAlias 'androiddebugkey'\n" +
    "            keyPassword 'android'\n" +
    '        }\n' +
    '    }\n';
  const g2 = g.replace(/^android\s*\{\s*\n/m, block);
  if (g2 === g) fail('android { } in build.gradle nicht gefunden');
  g = g2;
  console.log('Signierschluessel fest eingetragen');
}
// Keine Test-Version ausliefern: sonst liest ein PC per USB-Debugging die App-Daten aus.
// Paketname und Schlüssel bleiben gleich, deshalb klappt das Update ohne Neuinstallation.
if (!g.includes('debuggable false')) {
  const g2 = g.replace(/^    buildTypes\s*\{\s*\n/m, '    buildTypes {\n        debug {\n            debuggable false\n        }\n');
  if (g2 === g) fail('buildTypes in build.gradle nicht gefunden');
  g = g2;
}
const bn = process.env.BUILD_NUMBER;
if (bn) {
  const g2 = g.replace(/versionCode\s+\d+/, 'versionCode ' + bn).replace(/versionName\s+"[^"]*"/, 'versionName "1.' + bn + '"');
  if (g2 === g) fail('versionCode in build.gradle nicht gefunden');
  g = g2;
  console.log('Version: ' + bn);
}
if (!g.includes('text-recognition')) {
  const g2 = g.replace(/^dependencies\s*\{\s*\n/m,
    'dependencies {\n' +
    "    implementation 'com.google.mlkit:text-recognition:16.0.1'\n" +
    "    implementation 'androidx.biometric:biometric:1.1.0'\n" +
    "    implementation 'com.google.android.gms:play-services-auth:21.2.0'\n" +
    "    implementation 'com.sun.mail:android-mail:1.6.7'\n" +
    "    implementation 'com.sun.mail:android-activation:1.6.7'\n" +
    "    implementation 'androidx.security:security-crypto:1.1.0-alpha06'\n");
  if (g2 === g) fail('dependencies { } in build.gradle nicht gefunden');
  g = g2;
  console.log('Texterkennung eingetragen');
}
if (!g.includes('META-INF/NOTICE.md')) {
  // E-Mail-Bibliothek bringt doppelte Lizenzdateien mit – beim Packen weglassen
  g = g.replace(/^android\s*\{\s*\n/m, "android {\n    packagingOptions {\n        resources {\n            excludes += ['META-INF/NOTICE.md', 'META-INF/LICENSE.md', 'META-INF/NOTICE.txt', 'META-INF/LICENSE.txt']\n        }\n    }\n");
}
fs.writeFileSync(gradle, g);

// ---- Fuchs-Icon ----
if (!fs.existsSync('icons')) fail('Ordner "icons" fehlt (make-icons.py)');
for (const d of fs.readdirSync('icons', { withFileTypes: true })) {
  if (!d.isDirectory()) continue;
  const to = path.join(res, d.name);
  fs.mkdirSync(to, { recursive: true });
  for (const f of fs.readdirSync(path.join('icons', d.name))) fs.copyFileSync(path.join('icons', d.name, f), path.join(to, f));
}
fs.mkdirSync(path.join(res, 'values'), { recursive: true });
fs.writeFileSync(path.join(res, 'values', 'fox_colors.xml'),
  '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="fox_icon_bg">#111114</color>\n</resources>\n');
const adaptive =
  '<?xml version="1.0" encoding="utf-8"?>\n' +
  '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n' +
  '    <background android:drawable="@color/fox_icon_bg"/>\n' +
  '    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n' +
  '</adaptive-icon>\n';
fs.mkdirSync(path.join(res, 'mipmap-anydpi-v26'), { recursive: true });
fs.writeFileSync(path.join(res, 'mipmap-anydpi-v26', 'ic_launcher.xml'), adaptive);
fs.writeFileSync(path.join(res, 'mipmap-anydpi-v26', 'ic_launcher_round.xml'), adaptive);
console.log('OK: Fox Rechnung eingerichtet');
