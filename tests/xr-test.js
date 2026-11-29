// Erzeugt Beispiel-E-Rechnungen (XRechnung CII) für die Prüfung mit dem KoSIT-Validator.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
global.D = { firm: {}, kunden: [], docs: [], seq: {}, ausgaben: [] };
global.document = { addEventListener() {}, querySelector() { return { addEventListener() {} }; } };
global.$ = () => ({ addEventListener() {} });
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8').split('/* ================= Navigation')[0]
  .replace("'use strict';", '').replace(/var D=load[\s\S]*?D\.set=Object\.assign\(\{\},DEF,D\.set\|\|\{\}\);/, 'D.set=DEF;');
eval(app);
eval(fs.readFileSync(path.join(root, 'erechnung.js'), 'utf8').replace("'use strict';", '').split('/* ---------- PDF mit eingebetteter')[0]);
const firm = { name: 'Fox Service', inhaber: 'Max Muster', str: 'Hauptstraße 12', plz: '73262', ort: 'Reichenbach an der Fils', tel: '07153 123456', email: 'info@foxservice.de', stnr: '59/123/45678', iban: 'DE89 3704 0044 0532 0130 00', bic: 'COBADEFFXXX' };
const kunde = { id: 'k1', nr: 'K-1001', firma: 'Bäckerei Müller GmbH', name: 'Anna Müller', str: 'Bahnhofstraße 5', plz: '73728', ort: 'Esslingen', email: 'anna@mueller.de' };
D.firm = firm; D.kunden = [kunde];
function doc(o) { return Object.assign({ typ: 'RE', status: 'offen', kundeId: 'k1', k: kunde, f: firm, datum: '2026-11-28', leistung: '2026-11-20', ziel: 14, intro: 'Vielen Dank für Ihren Auftrag.', outro: 'Viele Grüße', pos: [] }, o); }
const out = path.join(root, 'tests', 'out'); fs.mkdirSync(out, { recursive: true });
const cases = {
  'ku-einfach': doc({ nr: 'RE-2026-001', ku: true, pos: [{ t: 'Gartenpflege', d: 'Rasen mähen & Hecke <schneiden>', m: 6.5, e: 'Std.', p: 35, u: 0 }, { t: 'Anfahrt', m: 1, e: 'Pauschal', p: 25, u: 0 }] }),
  'ust-rabatt-skonto': doc({ nr: 'RE-2026-002', ku: false, rabatt: 10, skonto: 2, skontoTage: 7, leistungBis: '2026-11-27', pos: [{ t: 'Arbeit', m: 3, e: 'Std.', p: 58, u: 19 }, { t: 'Material', m: 10, e: 'Stk', p: 4.99, u: 19 }, { t: 'Fachbuch', m: 1, e: 'Stück', p: 29.9, u: 7 }] }),
  'storno': doc({ nr: 'RE-2026-003', typ: 'ST', status: 'storno', ku: false, ziel: 0, ref: 'RE-2026-002', refDatum: '2026-11-28', pos: [{ t: 'Arbeit', m: 3, e: 'Std.', p: -58, u: 19 }] }),
  'schluss': doc({ nr: 'RE-2026-005', ku: false, abz: [{ id: 'x', nr: 'RE-2026-004', datum: '2026-10-01', net: 100000, gross: 119000 }], pos: [{ t: 'Umbau', m: 1, e: 'Pauschal', p: 3000, u: 19 }] }),
  'abschlag-ku': doc({ nr: 'RE-2026-006', ku: true, abschlag: true, pos: [{ t: 'Anzahlung', m: 1, e: 'Pauschal', p: 500, u: 0 }] })
};
for (const [n, d] of Object.entries(cases)) fs.writeFileSync(path.join(out, n + '.xml'), xrechnungXml(d));
console.log('Erzeugt: ' + Object.keys(cases).join(', '));
