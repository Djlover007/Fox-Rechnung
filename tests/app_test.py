# Automatische Tests für Fox Rechnung (laufen in GitHub Actions vor jedem Build).
# Aufruf: python tests/app_test.py [Ordner]   – Ordner = Web-Dateien (Standard: Projektordner)
import asyncio, base64, functools, http.server, json, os, sys, threading, traceback
from playwright.async_api import async_playwright

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..'))
CHROME = os.environ.get('CHROME') or None
results = []

def serve():
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    h = functools.partial(Q, directory=ROOT)
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), h)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return 'http://127.0.0.1:%d/index.html' % srv.server_address[1]

def check(name, cond, info=''):
    results.append((name, bool(cond), info))
    print(('  OK   ' if cond else '  FEHLER ') + name + ('' if cond else '  → ' + str(info)[:300]))

DESK = """window.FoxDesk={build:'0',saveFile:async function(o){return {uri:'file:///x/'+o.name,path:o.name}},share:async function(){},open:async function(){},readUri:async function(){return {data:''}},openExternal:async function(){},openFolder:async function(){}};"""
SETUP = """(function(){D.meta.introDone=true;D.meta.firstUse=Date.now();D.set.autoPdf=false;D.set.autoUpd=false;
  D.firm={name:'Fox Service',inhaber:'Max Muster',str:'Hauptstraße 12',plz:'73262',ort:'Reichenbach',stnr:'59/123/45678',tel:'07153 1',email:'info@fox.de',iban:'DE89 3704 0044 0532 0130 00'};
  D.kunden=[{id:'k1',nr:'K-1001',firma:'Bäckerei Müller GmbH',name:'Anna Müller',str:'Bahnhofstraße 5',plz:'73728',ort:'Esslingen',email:'anna@mueller.de'},
            {id:'k2',nr:'K-1002',name:'John Smith',str:'5 High Street',ort:'London',land:'United Kingdom',sprache:'en'}];store();closeSheet();})()"""
MK = """window.mk=function(id,k,pos,extra){var d=Object.assign({id:id,typ:'RE',status:'entwurf',kundeId:k,datum:today(),leistung:today(),ziel:14,intro:'',outro:'',pos:pos},extra||{});D.docs.unshift(d);cur=id;return finishDoc().then(function(){return getDoc(id);});};
window.pdfText=async function(b64){if(!window.pdfjsLib){await new Promise(function(r){var s=document.createElement('script');s.src='pdfjs.js';s.onload=r;document.head.appendChild(s);});pdfjsLib.GlobalWorkerOptions.workerSrc='pdfjs.worker.js';}
  var bs=atob(b64),u=new Uint8Array(bs.length);for(var i=0;i<bs.length;i++)u[i]=bs.charCodeAt(i);var pdf=await pdfjsLib.getDocument({data:u}).promise,t='';
  for(var n=1;n<=pdf.numPages;n++){var tc=await (await pdf.getPage(n)).getTextContent();t+=tc.items.map(function(x){return x.str;}).join(' ')+'\\n';}return {pages:pdf.numPages,text:t};};1"""

async def newpage(b, url, desk=False, pre=None):
    ctx = await b.new_context(viewport={'width': 400, 'height': 860})
    if desk: await ctx.add_init_script(DESK)
    if pre: await ctx.add_init_script(pre)
    pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto(url)
    await pg.wait_for_function('window.__FR_BOOTED===true && typeof render==="function"', timeout=15000)
    await pg.wait_for_timeout(400)
    await pg.evaluate(MK)
    return ctx, pg, errs

async def run():
    url = serve()
    print('Teste', ROOT, ('(Paket)' if os.path.exists(os.path.join(ROOT, 'fox.bundle.js')) else '(Einzeldateien)'))
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])

        print('Speicher')
        old = json.dumps({'firm': {'name': 'Alt GmbH'}, 'kunden': [{'id': 'a', 'name': 'Alter Kunde'}], 'docs': [], 'set': {}, 'seq': {}})
        ctx, pg, errs = await newpage(b, url, pre="if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.setItem('fr-data',%s);}" % json.dumps(old))
        check('Umzug aus altem Speicher', await pg.evaluate("D.firm.name==='Alt GmbH'&&D.kunden.length===1&&FoxStore.mode==='idb'"), await pg.evaluate("FoxStore.mode+' '+JSON.stringify(D.firm)"))
        check('Alter Speicher geleert', await pg.evaluate("localStorage.getItem('fr-data')===null"))
        await pg.evaluate("D.kunden.push({id:'b',name:'Neu'});store()"); await pg.evaluate("FoxStore.flushed()")
        await pg.reload(); await pg.wait_for_function('window.__FR_BOOTED===true', timeout=15000); await pg.wait_for_timeout(300)
        check('Daten nach Neustart da', await pg.evaluate("D.kunden.length===2"), await pg.evaluate("D.kunden.length"))
        await pg.evaluate("D.ausgaben=D.ausgaben||[];var big='x'.repeat(1000000);for(var i=0;i<12;i++)D.ausgaben.push({id:'big'+i,datum:'2020-01-01',c:1,notiz:big});store()")
        await pg.evaluate("FoxStore.flushed()")
        await pg.reload(); await pg.wait_for_function('window.__FR_BOOTED===true', timeout=20000); await pg.wait_for_timeout(300)
        check('12 MB Daten gespeichert (über alter 5-MB-Grenze)', await pg.evaluate("D.ausgaben.filter(a=>a.id.indexOf('big')===0).length===12"))
        check('Keine Fehler (Speicher)', not errs, errs); await ctx.close()

        print('Rechnungen')
        ctx, pg, errs = await newpage(b, url, desk=True); await pg.evaluate(SETUP)
        y = await pg.evaluate("today().slice(0,4)")
        d1 = await pg.evaluate("mk('a','k1',[{t:'Arbeit',m:2.5,e:'Std.',p:35,u:19}]).then(d=>d.nr)")
        d2 = await pg.evaluate("mk('b','k1',[{t:'Material',m:1,p:10,u:19}]).then(d=>d.nr)")
        check('Fortlaufende Nummern', d1 == 'RE-%s-001' % y and d2 == 'RE-%s-002' % y, [d1, d2])
        check('Fertige Rechnung gesperrt', await pg.evaluate("getDoc('a').status==='offen'&&!!getDoc('a').k&&!!getDoc('a').f"))
        await pg.evaluate("cur='b';lastNrInfo(getDoc('b'))&&(function(){var i=lastNrInfo(getDoc('b'));D.seq[i.key]=i.n-1;D.docs.splice(D.docs.indexOf(getDoc('b')),1);store();})()")
        check('Letzte Nummer wieder frei nach Löschen', await pg.evaluate("peekNr('RE')") == 'RE-%s-002' % y)
        c = await pg.evaluate("D.set.ku=false;var d={id:'c',typ:'RE',status:'entwurf',kundeId:'k1',rabatt:10,skonto:2,skontoTage:7,datum:today(),ziel:14,pos:[{t:'A',m:3,p:58,u:19},{t:'B',m:10,p:4.99,u:19},{t:'Buch',m:1,p:29.9,u:7}]};D.docs.unshift(d);JSON.stringify([calc(d),skontoInfo(d)])")
        c, sk = json.loads(c)
        check('Rabatt und USt. richtig', c['sub'] == 25380 and c['disc'] == 2538 and c['net'] == 22842 and c['tax'] == 4017 and c['gross'] == 26859, c)
        check('Skonto richtig', sk['abzug'] == 537 and sk['zahl'] == 26322, sk)
        ab = await pg.evaluate("mk('ab','k1',[{t:'Anzahlung',m:1,p:1000,u:19}],{abschlag:true}).then(d=>JSON.stringify(calc(d)))")
        sc = await pg.evaluate("var x=getDoc('ab'),cx=calc(x),s={id:'s',typ:'RE',status:'entwurf',kundeId:'k1',datum:today(),ziel:14,pos:[{t:'Umbau',m:1,p:3000,u:19}],abz:[{id:'ab',nr:x.nr,datum:x.datum,net:cx.net,gross:cx.gross}]};D.docs.unshift(s);JSON.stringify(calc(s))")
        sc = json.loads(sc)
        check('Schlussrechnung zieht Abschlag ab', sc['gross'] == 357000 and sc['pay'] == 238000, sc)
        st = await pg.evaluate("D.set.ku=true;var o=getDoc('a');var s=stornoDoc(o);JSON.stringify([o.status,s.typ,calc(s).pay,calc(o).pay,s.nr])")
        st = json.loads(st)
        check('Storno', st[0] == 'storniert' and st[1] == 'ST' and st[2] == -st[3], st)
        await pg.evaluate("D.set.ku=false")
        print('PDF')
        for name, expr, must in [
            ('Rechnung', "makePdf(getDoc('ab'))", ['Abschlagsrechnung', 'Gesamtbetrag', 'GiroCode', 'Steuernr.']),
            ('Lieferschein ohne Preise', "(function(){var d={id:'ls',typ:'LS',status:'entwurf',kundeId:'k1',datum:today(),leistung:today(),pos:[{t:'Rindenmulch',m:12,e:'Sack',p:4.5,u:19}]};D.docs.unshift(d);cur='ls';return makePdf(d);})()", ['Lieferschein', 'Rindenmulch', '12 Sack']),
            ('2. Mahnung', "makePdf(getDoc('ab'),'mahnung2')", ['2. Mahnung', 'Offener Betrag']),
            ('Englisch', "(function(){var d={id:'en',typ:'RE',status:'entwurf',kundeId:'k2',datum:today(),leistung:today(),ziel:14,pos:[{t:'Garden work',m:3,e:'Std.',p:35,u:19}]};D.docs.unshift(d);return makePdf(d);})()", ['Invoice', 'Total amount', 'hrs', 'DRAFT'])]:
            t = await pg.evaluate("(async()=>JSON.stringify(await pdfText(pdfB64(%s))))()" % expr)
            t = json.loads(t)
            miss = [m for m in must if m not in t['text']]
            check('PDF ' + name, not miss, 'fehlt: %s' % miss)
        print('Einlesen')
        r = await pg.evaluate("""(async()=>{var d=getDoc('c');d.nr='RE-%s-099';d.status='offen';d.k=getK('k1');d.f=D.firm;d.ku=false;var b=pdfB64(makePdf(d));var o=await R.ocr({data:b,mime:'application/pdf'});var x=ocParse(o.pages);
          return JSON.stringify({nr:x.nr,datum:x.datum,gross:x.gross,net:x.net,pos:x.pos.length,posOk:x.posOk,rabatt:x.rabatt,k:x.k});})()""" % y)
        r = json.loads(r)
        check('PDF-Rechnung wird wieder erkannt', r['nr'] == 'RE-%s-099' % y and abs(r['gross'] - 268.59) < 0.01 and r['pos'] == 3 and r['posOk'] and r.get('rabatt') == 10 and r['k'].get('plz') == '73728', r)
        print('Sprache')
        v = await pg.evaluate("JSON.stringify(voiceParse('Rechnung an Anna Müller, zweieinhalb Stunden Gartenarbeit zu 35 Euro und Rindenmulch 4,50 Euro'))")
        v = json.loads(v)
        check('Spracheingabe', v['kunde'] and v['kunde']['id'] == 'k1' and len(v['pos']) == 2 and v['pos'][0]['m'] == 2.5 and v['pos'][1]['p'] == 4.5, v)
        print('EÜR')
        e = await pg.evaluate("""(function(){var y=today().slice(0,4);D.set.ku=true;D.docs=[{id:'p',typ:'RE',status:'bezahlt',nr:'X',kundeId:'k1',ku:true,datum:y+'-02-01',bezahltAm:y+'-02-10',ziel:14,pos:[{t:'A',m:1,p:1000,u:0}]}];
          D.ausgaben=[{id:'e',datum:y+'-03-01',c:10000,kat:'Sonstiges'}];D.fahrten=[{id:'f',datum:y+'-03-02',km:10,hin:true}];D.set.kmSatz=0.3;return JSON.stringify(euer(y));})()""")
        e = json.loads(e)
        check('EÜR mit Kilometerpauschale', e['ein'] == 100000 and e['aus'] == 10600 and e['gewinn'] == 89400, e)
        print('Kontoauszug')
        bk = await pg.evaluate("""(function(){D.docs=[{id:'o',typ:'RE',status:'offen',nr:'RE-2026-007',kundeId:'k1',ku:true,datum:'2026-01-05',ziel:14,pos:[{t:'A',m:1,p:150,u:0}]}];
          BK={file:'k.csv',head:['Buchungstag','Verwendungszweck','Beguenstigter/Zahlungspflichtiger','Betrag'],rows:[['10.01.26','Rechnung RE-2026-007','Baeckerei Mueller','150,00'],['11.01.26','Tanken','ARAL','-65,20']]};
          BK.map=bkGuess(BK.head);bkMatch();closeSheet();return JSON.stringify({hits:BK.hits.length,outs:BK.outs.length});})()""")
        check('Zahlung wird zugeordnet', json.loads(bk) == {'hits': 1, 'outs': 1}, bk)
        print('Abgleich')
        m = await pg.evaluate("""(function(){D.kunden=[{id:'k1',name:'A',_t:1}];D.del={};var remote={docs:[],kunden:[{id:'k1',name:'A neu',_t:5},{id:'k9',name:'Neu',_t:5}],artikel:[],ausgaben:[],serien:[],del:{},seq:{K:1009},meta:{}};
          var st=mergeData(remote);return JSON.stringify({st:st,k:D.kunden.map(k=>k.name).sort(),seq:D.seq.K});})()""")
        m = json.loads(m)
        check('Zusammenführen', m['k'] == ['A neu', 'Neu'] and m['seq'] == 1009, m)
        print('E-Rechnung')
        x = await pg.evaluate("""(function(){D.kunden=[{id:'k1',nr:'K-1',name:'A',str:'S 1',plz:'12345',ort:'O',email:'a@b.de'}];var d={id:'x',typ:'RE',status:'offen',nr:'RE-1',kundeId:'k1',k:D.kunden[0],f:D.firm,ku:true,datum:'2026-11-01',leistung:'2026-11-01',ziel:14,pos:[{t:'A & <B>',m:1,e:'Std.',p:10,u:0}]};
          var xml=xrechnungXml(d),doc=new DOMParser().parseFromString(xml,'application/xml');return JSON.stringify({ok:!doc.querySelector('parsererror'),len:xml.length});})()""")
        check('XRechnung ist gültiges XML', json.loads(x)['ok'], x)
        print('Oberfläche')
        for v in ['home', 'docs', 'ausgaben', 'kunden', 'artikel', 'zeiten', 'fahrten', 'statistik', 'kalender']:
            await pg.evaluate("go('%s')" % v); await pg.wait_for_timeout(120)
            ok = await pg.evaluate("document.querySelector('#main').innerText.length>10")
            check('Ansicht ' + v, ok)
        await pg.evaluate("settingsSheet()"); await pg.wait_for_timeout(300)
        check('Einstellungen öffnen', 'Firmendaten' in await pg.inner_text('#sheet'))
        check('Keine Fehler (App)', not errs, errs)
        await ctx.close(); await b.close()

try:
    asyncio.run(run())
except Exception:
    traceback.print_exc(); results.append(('Testlauf', False, 'Absturz'))
bad = [r for r in results if not r[1]]
print('\n%d Tests, %d fehlgeschlagen' % (len(results), len(bad)))
sys.exit(1 if bad else 0)
